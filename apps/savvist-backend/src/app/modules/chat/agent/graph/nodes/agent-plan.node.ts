/* eslint-disable @typescript-eslint/no-explicit-any */
import { AgentStateType } from '../agent.state';
import { AgentModelService } from '../../llm/agent-model.service';
import { buildAgentSystemPrompt } from '../../llm/prompts/agent.prompt';
import { SystemMessage, AIMessage } from '@langchain/core/messages';
import { Logger } from '@nestjs/common';
import { ObservabilityService } from '../../observability/observability.service';
import { cleanAgentResponse } from '../../utils/response-cleaner.util';
import { windowConversationHistory } from '../../utils/history-window.util';

const logger = new Logger('AgentPlanNode');
const MAX_AGENT_STEPS = 8;

export interface AgentPlanDeps {
  agentModelService: AgentModelService;
  tools: any[];
  observability?: ObservabilityService;
}

export function agentPlanNodeFactory(deps: AgentPlanDeps) {
  const { agentModelService, tools, observability } = deps;
  const modelWithTools = agentModelService?.bindTools
    ? agentModelService.bindTools(tools)
    : (agentModelService as any);

  return async function agentPlanNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
    observability?.setExecutedNode('agent-plan');
    const currentSteps = state.agentSteps ?? 0;
    if (currentSteps >= MAX_AGENT_STEPS) {
      logger.warn(`Max agent steps (${MAX_AGENT_STEPS}) reached. Stopping agent loop.`);
      observability?.setThought(`Max agent steps (${MAX_AGENT_STEPS}) reached. Stopping agent loop.`);
      return { agentStop: 'max_steps' };
    }

    if (state.agentStop) {
      return {};
    }

    const filteredMessages = state.messages.filter((m) => !SystemMessage.isInstance(m));
    const windowedMessages = windowConversationHistory(filteredMessages, { maxTurns: 10 });
    const messages = [new SystemMessage(buildAgentSystemPrompt()), ...windowedMessages];

    try {
      observability?.setThought('Thinking ...');
      const response = await modelWithTools.invoke(messages);
      
      let content = typeof response.content === 'string' ? response.content : '';
      if (!response.tool_calls?.length && content) {
        content = cleanAgentResponse(content);
        response.content = content;
      }

      if (response.tool_calls?.length && content.trim()) {
        observability?.setThought(content.trim());
      }
      observability?.setLLMCall('agent-plan', {
        step: currentSteps + 1,
        responseContent: content,
        toolCalls: response.tool_calls ?? [],
      });

      return {
        messages: [response],
        agentSteps: currentSteps + 1,
      };
    } catch (err: any) {
      logger.error('Error invoking agent model', err?.stack ?? String(err));
      observability?.setThought('Encountered a model error, recovering');
      return {
        messages: [new AIMessage('I encountered an error while processing your request. Let me know how else I can help.')],
        agentStop: 'model_error',
      };
    }
  };
}
