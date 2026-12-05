/* eslint-disable @typescript-eslint/no-explicit-any */
import { AgentStateType } from '../agent.state';
import { AgentModelService } from '../../llm/agent-model.service';
import { buildAgentSystemPrompt } from '../../llm/prompts/agent.prompt';
import { SystemMessage, AIMessage } from '@langchain/core/messages';
import { Logger } from '@nestjs/common';

const logger = new Logger('AgentPlanNode');
const MAX_AGENT_STEPS = 8;

export interface AgentPlanDeps {
  agentModelService: AgentModelService;
  tools: any[];
}

export function agentPlanNodeFactory(deps: AgentPlanDeps) {
  const { agentModelService, tools } = deps;
  const modelWithTools = agentModelService?.bindTools
    ? agentModelService.bindTools(tools)
    : (agentModelService as any);

  return async function agentPlanNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
    const currentSteps = state.agentSteps ?? 0;
    if (currentSteps >= MAX_AGENT_STEPS) {
      logger.warn(`Max agent steps (${MAX_AGENT_STEPS}) reached. Stopping agent loop.`);
      return { agentStop: 'max_steps' };
    }

    if (state.agentStop) {
      return {};
    }

    const messages = [...state.messages];
    const hasSystem = messages.some((m) => m instanceof SystemMessage);
    if (!hasSystem) {
      messages.unshift(new SystemMessage(buildAgentSystemPrompt()));
    }

    try {
      const response = await modelWithTools.invoke(messages);
      return {
        messages: [response],
        agentSteps: currentSteps + 1,
      };
    } catch (err: any) {
      logger.error('Error invoking agent model', err?.stack ?? String(err));
      return {
        messages: [new AIMessage('I encountered an error while processing your request. Let me know how else I can help.')],
        agentStop: 'model_error',
      };
    }
  };
}
