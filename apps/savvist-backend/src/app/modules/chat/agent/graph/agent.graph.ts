/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  ClearToolUsesEdit,
  contextEditingMiddleware,
  createAgent,
  modelCallLimitMiddleware,
  summarizationMiddleware,
  toolCallLimitMiddleware,
} from 'langchain';
import type { BaseCheckpointSaver } from '@langchain/langgraph';
import { ConfigService } from '@nestjs/config';
import type { AgentMemoriesService } from '../../../agent-memories/agent-memories.service';
import { CapabilityCheckService } from '../capabilities/capability-check.service';
import type { JevClient } from '../intent/classifiers/jev.client';
import { AgentModelService } from '../llm/agent-model.service';
import { buildAgentSystemPrompt } from '../llm/prompts/agent.prompt';
import { observabilityMiddleware } from '../middleware/observability.middleware';
import { repeatGuardMiddleware } from '../middleware/repeat-guard.middleware';
import { responseCleanerMiddleware } from '../middleware/response-cleaner.middleware';
import { turnContextMiddleware } from '../middleware/turn-context.middleware';
import { writeApprovalMiddleware } from '../middleware/write-approval.middleware';
import { writePolicyMiddleware } from '../middleware/write-policy.middleware';
import { ObservabilityService } from '../observability/observability.service';
import type { UserContextProvider } from './turn-context';

export const MAX_MODEL_CALLS_PER_RUN = 8;
export const MAX_RESEARCH_CALLS_PER_RUN = 4;

export interface AgentDeps {
  agentModelService: AgentModelService;
  tools: any[];
  observability?: ObservabilityService;
  capabilityService?: CapabilityCheckService;
  config?: ConfigService;
  userContext?: UserContextProvider;
  agentMemoriesService?: AgentMemoriesService;
  jevClient?: JevClient;
}

/**
 * The Savvist agent: a standard `createAgent` model <-> tools loop. Everything
 * app-specific lives in middleware (see ../middleware).
 *
 * Note on ordering: `afterModel` hooks run in REVERSE list order, so the last
 * three entries run as: repeat guard -> write policy -> write approval.
 */
export function buildAgent(deps: AgentDeps, checkpointer?: BaseCheckpointSaver) {
  const model = deps.agentModelService.getModel();
  const { config, observability } = deps;

  return createAgent({
    model,
    tools: deps.tools,
    systemPrompt: buildAgentSystemPrompt(),
    checkpointer,
    middleware: [
      observabilityMiddleware(observability),
      responseCleanerMiddleware(),
      turnContextMiddleware({
        userContext: deps.userContext,
        agentMemoriesService: deps.agentMemoriesService,
        jevClient: deps.jevClient,
        defaultTimeZone: config?.get<string>('AGENT_DEFAULT_TIMEZONE', 'Asia/Manila'),
        defaultLocale: config?.get<string>('AGENT_DEFAULT_LOCALE', 'en'),
        observability,
      }),
      summarizationMiddleware({ model, trigger: { messages: 40 }, keep: { messages: 16 } }),
      contextEditingMiddleware({
        edits: [new ClearToolUsesEdit({ trigger: { tokens: 8000 }, keep: { messages: 4 } })],
      }),
      modelCallLimitMiddleware({ runLimit: MAX_MODEL_CALLS_PER_RUN, exitBehavior: 'end' }),
      toolCallLimitMiddleware({
        toolName: 'research_product',
        runLimit: MAX_RESEARCH_CALLS_PER_RUN,
        exitBehavior: 'continue',
      }),
      writeApprovalMiddleware({
        largeAmountMultiple: config?.get<number>('LARGE_AMOUNT_MULTIPLE', 6),
      }),
      writePolicyMiddleware(deps.capabilityService, observability),
      repeatGuardMiddleware(observability),
    ],
  });
}

export type SavvistAgent = ReturnType<typeof buildAgent>;
