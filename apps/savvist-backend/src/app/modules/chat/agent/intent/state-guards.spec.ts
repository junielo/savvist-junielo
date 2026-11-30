import { applyStateGuards } from './state-guards';
import type { IntentResult } from './intent.types';
import type { AgentStateType } from '../graph/agent.state';

describe('state-guards', () => {
  const baseResult = (intent: string, group = 'read', confidence = 0.85): IntentResult => ({
    intent: intent as any,
    group: group as any,
    confidence,
    runnerUp: null,
    probabilities: { [intent]: confidence },
    source: 'jev',
    secondary: [],
  });

  const mockState = (pending_action: any = null): AgentStateType =>
    ({
      messages: [],
      intentResult: null,
      slots: null,
      readResult: null,
      writeResult: null,
      pending_action,
      awaiting_clarification: null,
      context: null,
      clarification_turns: 0,
      rewrittenQuery: null,
      queued_queries: [],
    } as any);

  it('preserves intent when state invariants are satisfied', () => {
    const initial = baseResult('read_wishlist', 'read');
    const state = mockState();

    const result = applyStateGuards(initial, state, 'show wishlist');

    expect(result.intent).toBe('read_wishlist');
    expect(result.group).toBe('read');
  });

  it('rejects out-of-order confirmation / denial when no pending_action exists', () => {
    const initial = baseResult('read_balances', 'read');
    const state = mockState(null); // no pending action

    const result = applyStateGuards(initial, state, 'yes');

    expect(result.intent).toBe('out-of-scope');
    expect(result.capabilityCheck?.blocked).toBe(true);
    expect(result.capabilityCheck?.reason).toContain('pending action');
  });

  it('allows confirmation when pending_action exists', () => {
    const initial = baseResult('read_balances', 'read');
    const state = mockState({ description: 'Confirm action' });

    const result = applyStateGuards(initial, state, 'yes');

    expect(result.intent).toBe('read_balances');
    expect(result.capabilityCheck?.blocked).toBeFalsy();
  });
});
