import { ObservabilityService } from '../../observability/observability.service';
import { AgentStateType } from '../agent.state';

export interface StateGuardOptions {
  maxClarificationTurns?: number; // default 2
  observability?: ObservabilityService;
}

export function stateGuardNode(opts: StateGuardOptions = {}) {
  const max = opts.maxClarificationTurns ?? 2;

  return async (state: AgentStateType): Promise<Partial<AgentStateType>> => {
    opts.observability?.SetExecutedNode('stateGuardNode');
    if (state.awaiting_clarification) {
      // Bounded loop: if we've already asked too many times, drop the
      // half-finished request and treat this message as brand new.
      if ((state.clarification_turns ?? 0) > max) {
        return {
          awaiting_clarification: null,
          clarification_turns: 0,
          intentResult: null,
          slots: null,
          readResult: null,
          rewrittenQuery: null,
          agentSteps: 0,
          agentStop: null,
          agentWebCalls: 0,
          recentToolCallKeys: [],
          pendingProposal: null,
        };
      }
      // Normal case: the user is answering our question.
      // Keep intentResult and slots; routeAfterGuard sends this to extract-slots.
      return {};
    }

    const expiresAt = state.pending_action?.expiresAt;
    const isExpired = expiresAt && new Date() > new Date(expiresAt);

    // New request: wipe last turn's leftovers so they can't leak in.
    return {
      intentResult: null,
      slots: null,
      readResult: null,
      rewrittenQuery: null,
      clarification_turns: 0,
      agentSteps: 0,
      agentStop: null,
      agentWebCalls: 0,
      recentToolCallKeys: [],
      pendingProposal: null,
      ...(isExpired ? { pending_action: null } : {}),
    };
  };
}