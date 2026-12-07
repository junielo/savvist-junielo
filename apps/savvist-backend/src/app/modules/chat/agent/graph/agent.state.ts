/* eslint-disable @typescript-eslint/no-explicit-any */
import { Annotation, messagesStateReducer } from '@langchain/langgraph';
import type { BaseMessage } from '@langchain/core/messages';
import { TurnContext } from './turn-context';

const lastWrite = <T>(initial: T) =>
  Annotation<T>({ reducer: (_prev, next) => next, default: () => initial });

export const AgentState = Annotation.Root({
  messages: Annotation<BaseMessage[]>({ reducer: messagesStateReducer, default: () => [] }),
  intentResult: lastWrite<any | null>(null),
  slots: lastWrite<any | null>(null),
  readResult: lastWrite<any | null>(null),
  writeResult: lastWrite<any | null>(null),
  pending_action: lastWrite<any | null>(null),
  awaiting_clarification: lastWrite<string | null>(null),
  context: lastWrite<TurnContext | null>(null),
  clarification_turns: lastWrite<number>(0),
  rewrittenQuery: lastWrite<string | null>(null),
  queued_queries: Annotation<string[]>({
    reducer: (_prev, next) => next ?? [],
    default: () => [],
  }),
  shoppingDraft: lastWrite<any | null>(null),
  agentSteps: Annotation<number>({
    reducer: (_prev, next) => next ?? 0,
    default: () => 0,
  }),
  agentStop: lastWrite<string | null>(null),
  agentWebCalls: Annotation<number>({
    reducer: (_prev, next) => next ?? 0,
    default: () => 0,
  }),
  recentToolCallKeys: Annotation<string[]>({
    reducer: (_prev, next) => next ?? [],
    default: () => [],
  }),
  pendingProposal: lastWrite<{ intent: string; slots: Record<string, unknown> } | null>(null),
  agentLane: Annotation<boolean>({
    reducer: (_prev, next) => next ?? false,
    default: () => false,
  }),
});

export type AgentStateType = typeof AgentState.State;