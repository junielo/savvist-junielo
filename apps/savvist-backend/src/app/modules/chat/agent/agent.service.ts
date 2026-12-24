/* eslint-disable @typescript-eslint/no-explicit-any */
import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AIMessage, HumanMessage, ToolMessage } from '@langchain/core/messages';
import { Command } from '@langchain/langgraph';
import type { BaseCheckpointSaver } from '@langchain/langgraph';
import type { HITLRequest, HITLResponse } from 'langchain';
import { buildAgent, type SavvistAgent } from './graph/agent.graph';
import { CHECKPOINTER } from './persistence/mongo-checkpointer.provider';
import { AgentModelService } from './llm/agent-model.service';
import { ProductSearchService } from './tools/product-search.service';
import { CapabilityCheckService } from './capabilities/capability-check.service';
import { ObservabilityService, ReasoningEvent } from './observability/observability.service';
import { JevClient } from './intent/classifiers/jev.client';
import { MongooseUserContextProvider } from './persistence/mongoose-user-context.provider';
import {
  formatMemoryNotice,
  MemoryConsolidationService,
} from './memory/memory-consolidation.service';
import { getWrappedServiceTools } from './tools/wrapped-services.tools';
import { cleanAgentResponse } from './utils/response-cleaner.util';
import { textOf } from './utils/message-text.util';
import { generateConfirmationReply } from './llm/confirmation-reply.util';
import { DashboardService } from '../../dashboard/dashboard.service';
import { ExpensesService } from '../../expenses/expenses.service';
import { WishlistService } from '../../wishlist/wishlist.service';
import { RecordLogsService } from '../../record-logs/record-logs.service';
import { UsersService } from '../../users/users.service';
import { AccountEntriesService } from '../../account-entries/account-entries.service';
import { EntryRecordsService } from '../../entry-records/entry-records.service';
import { DailyMetricsService } from '../../daily-metrics/daily-metrics.service';
import { RemindersService } from '../../reminders/reminders.service';
import { AgentMemoriesService } from '../../agent-memories/agent-memories.service';

export interface AgentReply {
  reply: string;
  reasoningSteps?: string[];
}

export type ConfirmationResolution = 'confirm' | 'deny' | 'correction' | 'new_request';

const CONFIRM_RE = /^\s*(y|yes|yeah|yep|yup|sure|ok|okay|proceed|go ahead|confirm(ed)?|do it|approved?|sounds good|please do)\b/i;
const DENY_RE = /^\s*(n|no|nope|cancel|stop|abort|nevermind|never mind|don'?t|do not)\b/i;

@Injectable()
export class AgentService {
  private readonly agent: SavvistAgent;
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    private readonly observeService: ObservabilityService,
    @Inject(CHECKPOINTER) checkpointer: BaseCheckpointSaver,
    capabilityCheck: CapabilityCheckService,
    config: ConfigService,
    private readonly dashboardService: DashboardService,
    private readonly expensesService: ExpensesService,
    private readonly wishlistService: WishlistService,
    private readonly recordLogsService: RecordLogsService,
    private readonly usersService: UsersService,
    private readonly accountEntriesService: AccountEntriesService,
    private readonly entryRecordsService: EntryRecordsService,
    private readonly dailyMetricsService: DailyMetricsService,
    private readonly remindersService: RemindersService,
    private readonly agentMemoriesService: AgentMemoriesService,
    private readonly agentModelService: AgentModelService,
    private readonly jevClient?: JevClient,
    @Optional() productSearchService?: ProductSearchService,
    @Optional() private readonly userContextProvider?: MongooseUserContextProvider,
    @Optional() private readonly memoryConsolidationService?: MemoryConsolidationService,
  ) {
    const tools = getWrappedServiceTools({
      dashboardService: this.dashboardService,
      expensesService: this.expensesService,
      wishlistService: this.wishlistService,
      recordLogsService: this.recordLogsService,
      usersService: this.usersService,
      accountEntriesService: this.accountEntriesService,
      entryRecordsService: this.entryRecordsService,
      dailyMetricsService: this.dailyMetricsService,
      remindersService: this.remindersService,
      agentMemoriesService: this.agentMemoriesService,
      jevClient: this.jevClient,
      observability: this.observeService,
      productSearchService,
    });

    this.agent = buildAgent(
      {
        agentModelService: this.agentModelService,
        tools,
        observability: this.observeService,
        capabilityService: capabilityCheck,
        config,
        userContext: this.userContextProvider,
        agentMemoriesService: this.agentMemoriesService,
        jevClient: this.jevClient,
      },
      checkpointer,
    );
  }

  async run(p: { userId: string; conversationId: string; text: string }): Promise<AgentReply> {
    return this.runStream(p);
  }

  async runStream(p: {
    userId: string;
    conversationId: string;
    text: string;
    onEvent?: (event: ReasoningEvent) => void;
    isAborted?: () => boolean;
  }): Promise<AgentReply> {
    this.throwIfAborted(p.isAborted);
    const context = {
      userMessage: p.text,
      nodes: {},
      lastNodeKey: null,
      orderedThoughts: [] as string[],
      listener: p.onEvent,
    };
    return this.observeService.runWithContext(context, async () => {
      this.observeService.reset();
      this.observeService.setUserMessage(p.text);
      return this.serialize(p.conversationId, async () => {
        this.throwIfAborted(p.isAborted);
        const config = {
          configurable: { thread_id: p.conversationId, userId: p.userId },
          context: { userId: p.userId },
        };

        const pending = await this.pendingApproval(config);
        let reply: string;
        let memoryNotice = '';

        if (pending) {
          // The thread is waiting for the user to approve a write: this message is their answer.
          const resumeConfig = {
            configurable: { thread_id: p.conversationId, userId: p.userId, skipToolFiltering: true },
            context: { userId: p.userId, skipToolFiltering: true },
          };
          const { decisions, resolution, hasSecondaryRequest } = await this.decide(pending, p.text);
          const resumed = await this.agent.invoke(
            new Command({ resume: { decisions } satisfies HITLResponse }),
            resumeConfig as any,
          );
          reply = await this.replyFrom(resumed, p.text, p.isAborted);

          const stillPaused = this.interruptOf(resumed) !== null;
          if (!stillPaused && hasSecondaryRequest && (resolution === 'confirm' || resolution === 'deny')) {
            // "yes, and also show my expenses": the approval is handled, now answer the rest.
            this.throwIfAborted(p.isAborted);
            const followUp = await this.agent.invoke(
              { messages: [new HumanMessage(p.text)] },
              resumeConfig as any,
            );
            reply = this.joinReplies([reply, await this.replyFrom(followUp, p.text, p.isAborted)]);
          }
        } else {
          // Run Stage 1 Jev consolidation gate in parallel with the agent turn on non-HITL turns.
          const gatePromise =
            this.memoryConsolidationService
              ?.startGate(p.userId, p.text)
              .catch(() => null) ?? Promise.resolve(null);

          const result = await this.agent.invoke({ messages: [new HumanMessage(p.text)] }, config as any);
          reply = await this.replyFrom(result, p.text, p.isAborted);

          const pausedForApproval = this.interruptOf(result) !== null;
          const usedManageMemory = this.didRunManageMemoryInTurn(result?.messages ?? []);

          if (!pausedForApproval && !usedManageMemory && this.memoryConsolidationService) {
            this.throwIfAborted(p.isAborted);
            const gate = await gatePromise;
            if (gate?.shouldConsolidate) {
              const today =
                (result as any)?.turnContext?.today ?? new Date().toISOString().slice(0, 10);
              const applied = await this.memoryConsolidationService.consolidate({
                userId: p.userId,
                userMessage: p.text,
                assistantReply: cleanAgentResponse(reply),
                today,
                gate,
              });
              memoryNotice = formatMemoryNotice(applied);
            }
          }
        }

        this.throwIfAborted(p.isAborted);
        let cleaned = cleanAgentResponse(reply);
        if (memoryNotice) {
          cleaned = `${cleaned}\n\n${memoryNotice}`;
        }
        this.observeService.setResponse(cleaned);
        return { reply: cleaned, reasoningSteps: this.observeService.getReasoningSteps() };
      });
    });
  }

  /** The approval request the thread is paused on, if any. */
  private async pendingApproval(config: unknown): Promise<HITLRequest | null> {
    let snapshot: any;
    try {
      snapshot = await this.agent.getState(config as any);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      // Only "no prior state / thread not found" is expected here.
      if (!msg.includes('not found') && !msg.includes('No checkpoint') && !msg.includes('missing')) {
        throw err;
      }
      return null;
    }
    for (const task of snapshot?.tasks ?? []) {
      for (const interrupt of task.interrupts ?? []) {
        const value = interrupt?.value;
        if (value && Array.isArray(value.actionRequests)) return value as HITLRequest;
      }
    }
    return null;
  }

  private interruptOf(result: any): HITLRequest | null {
    for (const interrupt of result?.__interrupt__ ?? []) {
      const value = interrupt?.value;
      if (value && Array.isArray(value.actionRequests)) return value as HITLRequest;
    }
    return null;
  }

  /** Turns the user's free-text answer into one approve/reject decision per pending action. */
  private async decide(pending: HITLRequest, text: string) {
    const summary = pending.actionRequests.map((a) => a.description ?? a.name).join('; ');
    const { resolution, hasSecondaryRequest } = await this.classifyAnswer(text, summary);

    const decisions: HITLResponse['decisions'] = pending.actionRequests.map(() =>
      resolution === 'confirm'
        ? { type: 'approve' as const }
        : {
            type: 'reject' as const,
            message:
              resolution === 'deny'
                ? 'The user declined this change. Nothing was changed.'
                : `The user did not approve this change. Their reply was: "${text}". ` +
                  'If it corrects the action, propose the corrected action. If it is a new request, handle that instead. Nothing was changed yet.',
          },
    );
    return { decisions, resolution, hasSecondaryRequest };
  }

  private async classifyAnswer(
    text: string,
    actionSummary: string,
  ): Promise<{ resolution: ConfirmationResolution; hasSecondaryRequest: boolean }> {
    if (this.jevClient) {
      try {
        const res = await this.jevClient.resolveConfirmationResponse(text, actionSummary);
        return { resolution: res.resolution, hasSecondaryRequest: res.hasSecondaryRequest };
      } catch {
        // fall through to the keyword check
      }
    }
    if (DENY_RE.test(text)) return { resolution: 'deny', hasSecondaryRequest: false };
    if (CONFIRM_RE.test(text)) return { resolution: 'confirm', hasSecondaryRequest: false };
    return { resolution: 'new_request', hasSecondaryRequest: false };
  }

  /** The text to show the user: a friendly approval prompt if the run paused, otherwise the model's last answer. */
  private async replyFrom(
    result: any,
    userMessage = '',
    isAborted?: () => boolean,
  ): Promise<string> {
    const interrupt = this.interruptOf(result);
    if (interrupt) {
      this.throwIfAborted(isAborted);
      const fastModel =
        typeof this.agentModelService.getFastModel === 'function'
          ? this.agentModelService.getFastModel()
          : undefined;
      return generateConfirmationReply({
        model: fastModel,
        interrupt,
        messages: result?.messages ?? [],
        userMessage,
        observability: this.observeService,
      });
    }
    const messages: unknown[] = result?.messages ?? [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (AIMessage.isInstance(m)) {
        const text = textOf(m);
        if (text) return cleanAgentResponse(text);
      }
    }
    throw new Error('Agent produced no assistant reply');
  }

  /** True if `manage_memory` was invoked or executed during the current turn's messages. */
  private didRunManageMemoryInTurn(messages: unknown[]): boolean {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (HumanMessage.isInstance(m)) break;
      if (ToolMessage.isInstance(m) && m.name === 'manage_memory') {
        return true;
      }
      if (
        AIMessage.isInstance(m) &&
        Array.isArray(m.tool_calls) &&
        m.tool_calls.some((tc) => tc.name === 'manage_memory')
      ) {
        return true;
      }
    }
    return false;
  }

  private joinReplies(replies: string[]): string {
    return [...new Set(replies.filter(Boolean))].join('\n\n');
  }

  private throwIfAborted(isAborted?: () => boolean): void {
    if (isAborted && isAborted()) {
      throw new Error('Request cancelled');
    }
  }

  private serialize<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(key) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    this.queues.set(key, next);
    void next
      .finally(() => {
        if (this.queues.get(key) === next) this.queues.delete(key);
      })
      .catch(() => undefined);
    return next;
  }
}
