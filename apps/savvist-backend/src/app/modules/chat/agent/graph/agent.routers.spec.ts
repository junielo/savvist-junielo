import { routeAfterClassify, routeAfterGuard } from './agent.routers';
import { HumanMessage } from '@langchain/core/messages';

describe('agent.routers', () => {
  describe('routeAfterGuard', () => {
    it('routes simple queries to classify-intent', () => {
      const state = {
        messages: [new HumanMessage('what is my balance')],
      } as any;
      expect(routeAfterGuard(state)).toBe('classify-intent');
    });

    it('routes complex queries directly to agent-plan', () => {
      const state = {
        messages: [new HumanMessage('Can I buy a new GPU for 45,000 PHP right now and still afford my Qatar budget by the end of this year?')],
      } as any;
      expect(routeAfterGuard(state)).toBe('agent-plan');
    });
  });
  describe('routeAfterClassify', () => {
    it('routes to rewrite-query when isFollowUp is true for read/write/analysis intents', () => {
      const state = {
        intentResult: {
          intent: 'read_expenses',
          group: 'read',
          isFollowUp: true,
        },
      } as any;

      expect(routeAfterClassify(state)).toBe('rewrite-query');
    });

    it('routes directly to extract-slots when isFollowUp is false', () => {
      const state = {
        intentResult: {
          intent: 'read_expenses',
          group: 'read',
          isFollowUp: false,
        },
      } as any;

      expect(routeAfterClassify(state)).toBe('extract-slots');
    });

    it('routes out-of-scope intents to agent-plan', () => {
      const state = {
        intentResult: {
          intent: 'out-of-scope',
          group: 'non-domain',
          isFollowUp: false,
        },
      } as any;

      expect(routeAfterClassify(state)).toBe('agent-plan');
    });

    it('routes non-domain intents other than out-of-scope (like thanks) directly to respond', () => {
      const state = {
        intentResult: {
          intent: 'thanks',
          group: 'non-domain',
          isFollowUp: true,
        },
      } as any;

      expect(routeAfterClassify(state)).toBe('respond');
    });
  });
});
