/* eslint-disable @typescript-eslint/no-explicit-any */
import { AgentStateType } from './agent.state';
import { AIMessage } from '@langchain/core/messages';

export function routeAfterAgentPlan(state: AgentStateType): string {
  if (state.agentStop) {
    return 'respond';
  }
  const lastMessage = state.messages[state.messages.length - 1];
  if (
    lastMessage instanceof AIMessage &&
    Array.isArray(lastMessage.tool_calls) &&
    lastMessage.tool_calls.length > 0
  ) {
    return 'agent-tools';
  }
  return 'respond';
}

export function routeAfterAgentTools(state: AgentStateType): string {
  if (state.agentStop) {
    return 'respond';
  }
  return 'agent-plan';
}
