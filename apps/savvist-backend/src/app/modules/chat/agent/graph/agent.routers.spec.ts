import { routeAfterAgentPlan, routeAfterAgentTools } from './agent.routers';
import { AIMessage } from '@langchain/core/messages';

describe('agent.routers', () => {
  describe('routeAfterAgentPlan', () => {
    it('routes to agent-tools when tool calls are present', () => {
      const state = {
        messages: [new AIMessage({ content: '', tool_calls: [{ name: 'get_balances', args: {}, id: '1' }] })],
      } as any;
      expect(routeAfterAgentPlan(state)).toBe('agent-tools');
    });

    it('routes to respond when no tool calls are present', () => {
      const state = {
        messages: [new AIMessage('Hello')],
      } as any;
      expect(routeAfterAgentPlan(state)).toBe('respond');
    });
  });

  describe('routeAfterAgentTools', () => {
    it('routes back to agent-plan', () => {
      const state = {} as any;
      expect(routeAfterAgentTools(state)).toBe('agent-plan');
    });
  });
});
