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
import { ReadTool } from './tools/read.tool';
import { ProductSearchService } from './tools/product-search.service';
import { WriteTool } from './tools/write.tool';
import { ReplyWriter } from './llm/reply-writer';
import { CapabilityCheckService } from './capabilities/capability-check.service';
import { ObservabilityService } from './observability/observability.service';
import { JevClient } from './intent/classifiers/jev.client';
import { MongooseUserContextProvider } from './persistence/mongoose-user-context.provider';
import { getWrappedServiceTools } from './tools/wrapped-services.tools';

export interface AgentReply {
  reply: string;
  intent: string | null;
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
    readTool: ReadTool,
    writeTool: WriteTool,
    replyWriter: ReplyWriter,
    capabilityCheck: CapabilityCheckService,
    config: ConfigService,
    private readonly jevClient?: JevClient,
    @Optional() productSearchService?: ProductSearchService,
    @Optional() private readonly userContextProvider?: MongooseUserContextProvider,
    @Optional() private readonly agentModelService?: AgentModelService,
  ) {
    this.queryRewriter = queryRewriter;
    const agentTools = getWrappedServiceTools({ readTool, writeTool, productSearchService });
    this.graph = buildGraph(
      {
        classifier,
        queryRewriter,
        slotExtractor,
        readTool,
        productSearchService,
        writeTool,
        replyWriter,
        capabilityService: capabilityCheck,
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
    this.observeService.reset();
    this.observeService.setUserMessage(p.text);
    return this.serialize(p.conversationId, async () => {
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
              const cleanedReply = this.cleanResponse(reply);
              this.observeService.setResponse(cleanedReply);
              return {
                reply: cleanedReply,
                intent: firstResult.intentResult?.intent ?? null,
              };
            }

            // If first query was read/non-write, execute remaining queries in parallel
            const remainingReplies = await Promise.all(
              remainingQueries.map(async (q) => {
                const res = await this.graph.invoke(
                  { messages: [new HumanMessage(q)], queued_queries: [] },
                  config,
                );
                return this.replyFrom(res.messages);
              }),
            );

            const allReplies = [this.replyFrom(firstResult.messages), ...remainingReplies];
            const cleanedReplies = allReplies.filter(Boolean).map((r) => this.cleanResponse(r));
            const combinedReply = [...new Set(cleanedReplies)].join('\n\n');
            const finalCombinedReply = this.cleanResponse(combinedReply);
            this.observeService.setResponse(finalCombinedReply);

            return {
              reply: finalCombinedReply,
              intent: firstResult.intentResult?.intent ?? null,
            };
          }
        }
      } catch {
        // If getState fails (e.g. no prior checkpoints or in-memory runner), proceed with fresh HumanMessage
      }

      const result = await this.graph.invoke(input as any, config);
      const reply = this.replyFrom(result.messages);
      const cleanedReply = this.cleanResponse(reply);
      this.observeService.setResponse(cleanedReply);
      return {
        reply: cleanedReply,
        intent: result.intentResult?.intent ?? null,
      };
    });
  }

  private replyFrom(messages: unknown[]): string {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (AIMessage.isInstance(m) && typeof m.content === 'string' && m.content) {
        return this.cleanResponse(m.content);
      }
    }
    throw new Error('Graph produced no assistant reply');
  }

  private cleanResponse(text: string): string {
    if (!text) return '';
    const paragraphs = text.split(/\n\s*\n/);
    const cleanedParagraphs = paragraphs.map(p => {
      const trimmed = p.trim();
      const sentences = trimmed.split(/(?<=[.!?])\s+/);
      const uniqueSentences: string[] = [];
      for (const s of sentences) {
        if (uniqueSentences.length === 0 || uniqueSentences[uniqueSentences.length - 1] !== s) {
          uniqueSentences.push(s);
        }
      }
      let cleaned = uniqueSentences.join(' ');
      const half = Math.floor(cleaned.length / 2);
      const firstHalf = cleaned.slice(0, half).trim();
      const secondHalf = cleaned.slice(half).trim();
      if (firstHalf && firstHalf === secondHalf) {
        cleaned = firstHalf;
      }
      return cleaned;
    }).filter(Boolean);

    return cleanedParagraphs.join('\n\n');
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
