import { AgentStateType } from './agent.state';
import { AIMessage } from '@langchain/core/messages';

export function routeAfterGuard(state: AgentStateType): string {
  if (state.awaiting_clarification) {
    return 'extract-slots';
  }
  if (state.agentLane || state.shoppingDraft) {
    return 'agent-plan';
  }
  return 'classify-intent';
}

export function routeAfterClassify(state: AgentStateType): string {
  const intent = state.intentResult;
  const intentName = intent?.intent;
  const isAgentIntent =
    intentName?.includes('goal') ||
    intentName?.includes('basket') ||
    intentName?.includes('shopping') ||
    intentName?.includes('wishlist_batch') ||
    intent?.group === 'analysis';

  if (isAgentIntent && process.env['AGENT_LANE_ENABLED'] !== 'false') {
    return 'agent-plan';
  }

  if (!intent || intent.group === 'unknown') {
    return 'clarify';
  }
  if (intent.group === 'non-domain') {
    return 'respond';
  }
  if (intent.isFollowUp) {
    return 'rewrite-query';
  }
  return 'extract-slots';
}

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
  if (state.pendingProposal) {
    return 'capability-check';
  }
  return 'agent-plan';
}

export function routeAfterSlots(state: AgentStateType): string {
  if (state.slots?.incomplete) {
    return 'clarify';
  }
  return 'capability-check';
}

export function routeAfterCapability(state: AgentStateType): string {
  const cap = state.intentResult?.capabilityCheck;
  if (cap?.blocked || cap?.invalid) {
    return 'blocked';
  }
  const group = state.intentResult?.group;
  if (group === 'read') {
    return 'read-data';
  }
  if (group === 'analysis') {
    return 'read-data';
  }
  if (group === 'write') {
    return 'prepare-action';
  }
  return 'respond';
}

export function routeAfterResolve(state: AgentStateType): string {
  const action = state.pending_action?.resolution;
  if (action === 'confirm') {
    return 'execute-write';
  }
  if (action === 'deny' || action === 'cancel') {
    return 'respond';
  }
  if (action === 'correction') {
    return 'extract-slots';
  }
  if (action === 'new_request') {
    return 'classify-intent';
  }
  return 'respond';
}

export function routeAfterExec(state: AgentStateType): string {
  if (state.pending_action?.conflict) {
    return 'prepare-action';
  }
  return 'respond';
}
