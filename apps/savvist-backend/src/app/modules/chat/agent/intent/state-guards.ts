import type { AgentStateType } from '../graph/agent.state';
import type { IntentResult } from './intent.types';

/**
 * State guards enforce graph-state invariants (e.g., ensuring state preconditions).
 * Semantic judgments (e.g., domain classification, policy boundaries) are handled by Jev.
 */
export function applyStateGuards(
  result: IntentResult,
  state: AgentStateType,
  userMessage?: string,
): IntentResult {
  if (!state.pending_action) {
    const text = (userMessage ?? '').trim().toLowerCase();
    const isConfirmationOrDenial =
      text === 'yes' ||
      text === 'no' ||
      text === 'confirm' ||
      text === 'deny' ||
      text === 'cancel' ||
      result.intent === ('confirm' as any) ||
      result.intent === ('deny' as any) ||
      result.intent === ('cancel' as any);

    if (isConfirmationOrDenial) {
      return {
        ...result,
        intent: 'out-of-scope',
        group: 'non-domain',
        confidence: 1.0,
        capabilityCheck: {
          blocked: true,
          reason: 'There is no pending action to confirm or cancel right now.',
        },
      };
    }
  }
  return result;
}
