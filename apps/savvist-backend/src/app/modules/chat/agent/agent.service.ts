/* eslint-disable @typescript-eslint/no-explicit-any */
import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AIMessage, HumanMessage } from '@langchain/core/messages';
import { Command } from '@langchain/langgraph';
import type { BaseCheckpointSaver } from '@langchain/langgraph';
import { buildGraph } from './graph/agent.graph';
import type { IntentClassifierPort } from './intent/intent-classifier.port';
import { INTENT_CLASSIFIER } from './intent/intent-classifier.token';
import { CHECKPOINTER } from './persistence/mongo-checkpointer.provider';
import { QueryRewriter } from './llm/query-rewriter';
import { SlotExtractor } from './llm/slot-extractor';
import { AgentModelService } from './llm/agent-model.service';
import { ProductSearchService } from './tools/product-search.service';

import { ReplyWriter } from './llm/reply-writer';
import { CapabilityCheckService } from './capabilities/capability-check.service';
import { ObservabilityService, ReasoningEvent } from './observability/observability.service';
import { JevClient } from './intent/classifiers/jev.client';
import { MongooseUserContextProvider } from './persistence/mongoose-user-context.provider';
import { getWrappedServiceTools } from './tools/wrapped-services.tools';
import { cleanAgentResponse } from './utils/response-cleaner.util';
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
  intent: string | null;
  reasoningSteps?: string[];
}

@Injectable()
export class AgentService {
  private readonly graph: ReturnType<typeof buildGraph>;
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly queryRewriter: QueryRewriter;

  constructor(
    private readonly observeService: ObservabilityService,
    @Inject(INTENT_CLASSIFIER) classifier: IntentClassifierPort,
    @Inject(CHECKPOINTER) checkpointer: BaseCheckpointSaver,
    queryRewriter: QueryRewriter,
    slotExtractor: SlotExtractor,
    replyWriter: ReplyWriter,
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
    private readonly jevClient?: JevClient,
    @Optional() productSearchService?: ProductSearchService,
    @Optional() private readonly userContextProvider?: MongooseUserContextProvider,
    @Optional() private readonly agentModelService?: AgentModelService,
  ) {
    this.queryRewriter = queryRewriter;
    const agentTools = getWrappedServiceTools({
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
    this.graph = buildGraph(
      {
        classifier,
        queryRewriter,
        slotExtractor,
        dashboardService: this.dashboardService,
        expensesService: this.expensesService,
        usersService: this.usersService,
        accountEntriesService: this.accountEntriesService,
        entryRecordsService: this.entryRecordsService,
        productSearchService,
        replyWriter,
        capabilityService: capabilityCheck,
        config,
        observability: this.observeService,
        jevClient: this.jevClient,
        agentModelService: this.agentModelService,
        agentTools,
        loadContext: {
          userContext: this.userContextProvider,
          defaultTimeZone: config.get<string>('AGENT_DEFAULT_TIMEZONE', 'Asia/Manila'),
          defaultLocale: config.get<string>('AGENT_DEFAULT_LOCALE', 'en'),
          observability: this.observeService,
        },
        stateGuard: {
          maxClarificationTurns: config.get<number>('AGENT_MAX_CLARIFY_TURNS', 2),
          observability: this.observeService,
        },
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
    if (p.isAborted && p.isAborted()) {
      throw new Error('Request cancelled');
    }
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
        if (p.isAborted && p.isAborted()) {
          throw new Error('Request cancelled');
        }
        const config = { configurable: { thread_id: p.conversationId, userId: p.userId } };
        let input: unknown = { messages: [new HumanMessage(p.text)] };

        try {
          const snapshot = await this.graph.getState(config);
          const tasks = (snapshot as any)?.tasks ?? [];
          const next = (snapshot as any)?.next ?? [];
          const pendingAction = (snapshot as any)?.values?.pending_action;
          const expiresAt = pendingAction?.expiresAt;
          const isExpired = expiresAt && new Date() > new Date(expiresAt);

          const isPaused =
            !isExpired &&
            (tasks.some((t: any) => t.interrupts && t.interrupts.length > 0) ||
              next.includes('confirm-first'));

          if (isPaused) {
            input = new Command({ resume: p.text });
          } else {
            // Thread is not paused: check for compound multi-intent prompt
            const splitQueries = await this.queryRewriter.splitCompoundQueries(p.text);

            if (p.isAborted && p.isAborted()) {
              throw new Error('Request cancelled');
            }

            if (splitQueries.length > 1) {
              const firstQuery = splitQueries[0];
              const remainingQueries = splitQueries.slice(1);

              // Run first query with remaining queries queued in state
              const firstResult = await this.graph.invoke(
                { messages: [new HumanMessage(firstQuery)], queued_queries: remainingQueries },
                config,
              );

              // Check if first query paused at confirmation (e.g. prepared an action)
              const tasksAfter =
                ((await this.graph.getState(config).catch(() => null)) as any)?.tasks ?? [];
              const isPausedNow =
                tasksAfter.some((t: any) => t.interrupts && t.interrupts.length > 0) ||
                Boolean(firstResult.pending_action);

              if (isPausedNow) {
                const reply = this.replyFrom(firstResult.messages);
                const cleanedReply = cleanAgentResponse(reply);
                this.observeService.setResponse(cleanedReply);
                return {
                  reply: cleanedReply,
                  intent: firstResult.intentResult?.intent ?? null,
                  reasoningSteps: this.observeService.getReasoningSteps(),
                };
              }

              // If first query was read/non-write, execute remaining queries sequentially on the shared thread
              const remainingReplies: string[] = [];
              for (const q of remainingQueries) {
                if (p.isAborted && p.isAborted()) {
                  throw new Error('Request cancelled');
                }
                const res = await this.observeService.runWithContext(
                  {
                    userMessage: q,
                    nodes: {},
                    lastNodeKey: null,
                    orderedThoughts: context.orderedThoughts,
                    listener: p.onEvent,
                  },
                  async () => {
                    if (p.isAborted && p.isAborted()) {
                      throw new Error('Request cancelled');
                    }
                    const result = await this.graph.invoke(
                      { messages: [new HumanMessage(q)], queued_queries: [] },
                      config,
                    );
                    return result;
                  },
                );

                const tasksAfterSub =
                  ((await this.graph.getState(config).catch(() => null)) as any)?.tasks ?? [];
                const isPausedAfterSub =
                  tasksAfterSub.some((t: any) => t.interrupts && t.interrupts.length > 0) ||
                  Boolean(res.pending_action);

                remainingReplies.push(this.replyFrom(res.messages));

                if (isPausedAfterSub) {
                  break;
                }
              }

              const allReplies = [this.replyFrom(firstResult.messages), ...remainingReplies];
              const cleanedReplies = allReplies.filter(Boolean).map((r) => cleanAgentResponse(r));
              const combinedReply = [...new Set(cleanedReplies)].join('\n\n');
              const finalCombinedReply = cleanAgentResponse(combinedReply);
              this.observeService.setResponse(finalCombinedReply);

              return {
                reply: finalCombinedReply,
                intent: firstResult.intentResult?.intent ?? null,
                reasoningSteps: this.observeService.getReasoningSteps(),
              };
            }
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          // Only catch expected "no prior state / thread not found" errors
          if (
            msg.includes('Request cancelled') ||
            (!msg.includes('not found') && !msg.includes('No checkpoint') && !msg.includes('missing'))
          ) {
            throw err;
          }
          // Otherwise ignore missing thread state / no prior checkpoints
        }

        const result = await this.graph.invoke(input as any, config);
        const reply = this.replyFrom(result.messages);
        const cleanedReply = cleanAgentResponse(reply);
        this.observeService.setResponse(cleanedReply);
        return {
          reply: cleanedReply,
          intent: result.intentResult?.intent ?? null,
          reasoningSteps: this.observeService.getReasoningSteps(),
        };
      });
    });
  }

  private replyFrom(messages: unknown[]): string {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (AIMessage.isInstance(m) && typeof m.content === 'string' && m.content) {
        return cleanAgentResponse(m.content);
      }
    }
    throw new Error('Graph produced no assistant reply');
  }

  private serialize<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(key) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    this.queues.set(key, next);
    void next.finally(() => {
      if (this.queues.get(key) === next) this.queues.delete(key);
    }).catch(() => undefined);
    return next;
  }
}
