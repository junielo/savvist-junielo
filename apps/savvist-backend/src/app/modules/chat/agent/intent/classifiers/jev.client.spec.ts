import { JevClient } from './jev.client';
import { TypeSafeClassifier } from '@langchain/typesafe';

jest.mock('@langchain/typesafe');

describe('JevClient', () => {
  let jevClient: JevClient;
  let mockInvoke: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockInvoke = jest.fn();
    (TypeSafeClassifier as unknown as jest.Mock).mockImplementation(() => ({
      invoke: mockInvoke,
    }));
    jevClient = new JevClient();
  });

  describe('resolveEntityMatch', () => {
    it('returns null if query or candidates are empty', async () => {
      const res1 = await jevClient.resolveEntityMatch('', [{ name: 'water' }]);
      expect(res1.matched).toBeNull();

      const res2 = await jevClient.resolveEntityMatch('water', []);
      expect(res2.matched).toBeNull();
    });

    it('returns exact match immediately with 1.0 confidence without calling model', async () => {
      const candidates = [
        { id: '1', name: 'water' },
        { id: '2', name: 'meralco' },
      ];
      const res = await jevClient.resolveEntityMatch('water', candidates);
      expect(res.matched).toEqual(candidates[0]);
      expect(res.confidence).toBe(1.0);
      expect(mockInvoke).not.toHaveBeenCalled();
    });

    it('uses Jev to semantically match when not an exact match', async () => {
      const candidates = [
        { id: '1', name: 'water' },
        { id: '2', name: 'meralco' },
      ];
      mockInvoke.mockResolvedValueOnce({
        choices: {
          matched_item: { choice: 'water', confidence: 0.95 },
        },
        nouls: {
          matches_any: { noul: 0.92 },
        },
      });

      const res = await jevClient.resolveEntityMatch('water bill', candidates);
      expect(res.matched).toEqual(candidates[0]);
      expect(res.confidence).toBe(0.92);
      expect(mockInvoke).toHaveBeenCalled();
    });

    it('returns null if companion noul indicates no match (< 0.4)', async () => {
      const candidates = [
        { id: '1', name: 'rent' },
        { id: '2', name: 'wifi' },
      ];
      mockInvoke.mockResolvedValueOnce({
        choices: {
          matched_item: { choice: 'rent', confidence: 0.5 },
        },
        nouls: {
          matches_any: { noul: 0.1 },
        },
      });

      const res = await jevClient.resolveEntityMatch('car insurance', candidates);
      expect(res.matched).toBeNull();
      expect(res.confidence).toBe(0.1);
    });

    it('falls back to substring matching if Jev throws an error', async () => {
      const candidates = [
        { id: '1', name: 'water' },
        { id: '2', name: 'meralco' },
      ];
      mockInvoke.mockRejectedValueOnce(new Error('Network error'));

      const res = await jevClient.resolveEntityMatch('water bill', candidates);
      expect(res.matched).toEqual(candidates[0]);
      expect(res.confidence).toBe(0.6);
    });
  });

  describe('checkSemanticPolicy', () => {
    it('returns isProhibited: true when noul >= 0.7', async () => {
      mockInvoke.mockResolvedValueOnce({
        nouls: {
          prohibited_advice_or_topic: { noul: 0.85 },
        },
      });

      const res = await jevClient.checkSemanticPolicy('Should I invest in crypto?');
      expect(res.isProhibited).toBe(true);
      expect(res.probability).toBe(0.85);
    });
  });

  describe('resolveConfirmationResponse', () => {
    it('detects compound confirmation with secondary request', async () => {
      mockInvoke.mockResolvedValueOnce({
        choices: {
          confirmation_intent: { choice: 'confirm', confidence: 0.98 },
        },
        nouls: {
          has_secondary_request: { noul: 0.95 },
        },
      });

      const res = await jevClient.resolveConfirmationResponse(
        'yes please and also, show me all the list of my expense',
        'Record 35000 for BDO?',
      );
      expect(res.resolution).toBe('confirm');
      expect(res.hasSecondaryRequest).toBe(true);
      expect(res.confidence).toBe(0.98);
    });

    it('returns hasSecondaryRequest: false for simple confirmation', async () => {
      mockInvoke.mockResolvedValueOnce({
        choices: {
          confirmation_intent: { choice: 'confirm', confidence: 0.99 },
        },
        nouls: {
          has_secondary_request: { noul: 0.05 },
        },
      });

      const res = await jevClient.resolveConfirmationResponse('yes please');
      expect(res.resolution).toBe('confirm');
      expect(res.hasSecondaryRequest).toBe(false);
    });

    it('identifies corrections and denials', async () => {
      mockInvoke.mockResolvedValueOnce({
        choices: {
          confirmation_intent: { choice: 'correction', confidence: 0.92 },
        },
        nouls: {
          has_secondary_request: { noul: 0.1 },
        },
      });

      const res = await jevClient.resolveConfirmationResponse('no wait, make it 4000');
      expect(res.resolution).toBe('correction');
      expect(res.hasSecondaryRequest).toBe(false);
    });

    it('corrects new_request to confirm when user opened with an affirmation and hasSecondaryRequest is true', async () => {
      mockInvoke.mockResolvedValueOnce({
        choices: {
          confirmation_intent: { choice: 'new_request', confidence: 0.87 },
        },
        nouls: {
          has_secondary_request: { noul: 0.98 },
          is_confirming: { noul: 0.95 },
        },
      });

      const res = await jevClient.resolveConfirmationResponse(
        'yes please and also show me my wishlist including I already purchased items',
        'Would you like to update water to Maynilad?',
      );
      expect(res.resolution).toBe('confirm');
      expect(res.hasSecondaryRequest).toBe(true);
    });
  });

  describe('checkCompoundConfirmation', () => {
    it('delegates to resolveConfirmationResponse correctly', async () => {
      mockInvoke.mockResolvedValueOnce({
        choices: {
          confirmation_intent: { choice: 'confirm', confidence: 0.98 },
        },
        nouls: {
          has_secondary_request: { noul: 0.95 },
        },
      });

      const res = await jevClient.checkCompoundConfirmation(
        'yes please and also, show me all the list of my expense',
      );
      expect(res.isConfirmationOrDenial).toBe(true);
      expect(res.hasSecondaryRequest).toBe(true);
    });
  });

  describe('selectTurnContext', () => {
    it('bundles candidate memory Nouls and tool-group Nouls into a single Jev call and applies thresholds & cap', async () => {
      const memories = Array.from({ length: 10 }, (_, idx) => ({
        key: `k${idx}`,
        value: `Memory ${idx}`,
        category: 'preference',
      }));

      const memoryNouls: Record<string, { noul: number }> = {};
      for (let i = 0; i < 10; i++) {
        // 9 memories >= 0.55 so cap of 8 is exercised; mem_0 is below threshold
        memoryNouls[`mem_${i}`] = { noul: i === 0 ? 0.3 : 0.55 + i * 0.04 };
      }

      mockInvoke.mockResolvedValueOnce({
        nouls: {
          ...memoryNouls,
          tg_balances_accounts: { noul: 0.85 },
          tg_expenses: { noul: 0.12 },
          tg_wishlist: { noul: 0.61 },
          tg_reminders: { noul: 0.05 },
          tg_analytics_projections: { noul: 0.2 },
          tg_product_research: { noul: 0.05 },
          tg_memories: { noul: 0.02 },
          tg_profile_metrics_logs: { noul: 0.1 },
          turn_is_follow_up: { noul: 0.15 },
        },
      });

      const res = await jevClient.selectTurnContext({
        userMessage: 'Show my BDO balance and wishlist',
        previousAssistantMessage: 'Anything else?',
        candidateMemories: memories,
        includeToolGroups: true,
      });

      expect(mockInvoke).toHaveBeenCalledTimes(1);
      expect(res.selectedMemories).toHaveLength(8);
      expect(res.selectedMemories[0].key).toBe('k9');
      expect(res.selectedMemories.some((m) => m.key === 'k0')).toBe(false);
      expect(res.selectedToolGroups).toEqual(['balances_accounts', 'wishlist']);
      expect(res.isFollowUp).toBe(false);
    });
  });

  describe('evaluateMemoryConsolidationGate', () => {
    it('evaluates all 4 Nouls when existingMemories are present', async () => {
      mockInvoke.mockResolvedValueOnce({
        nouls: {
          has_durable_fact: { noul: 0.91 },
          already_covered: { noul: 0.12 },
          updates_or_contradicts: { noul: 0.08 },
          is_purely_transient: { noul: 0.05 },
        },
      });

      const scores = await jevClient.evaluateMemoryConsolidationGate(
        'Always show unbought wishlist items',
        [{ key: 'currency_fmt', value: 'Round PHP amounts', category: 'preference' }],
      );

      expect(mockInvoke).toHaveBeenCalledTimes(1);
      expect(scores).toEqual({
        hasDurableFact: 0.91,
        alreadyCovered: 0.12,
        updatesOrContradicts: 0.08,
        isPurelyTransient: 0.05,
      });
    });

    it('sets alreadyCovered and updatesOrContradicts to 0 when existingMemories is empty', async () => {
      mockInvoke.mockResolvedValueOnce({
        nouls: {
          has_durable_fact: { noul: 0.88 },
          is_purely_transient: { noul: 0.1 },
        },
      });

      const scores = await jevClient.evaluateMemoryConsolidationGate(
        'I am saving 100k for Japan',
        [],
      );

      expect(scores).toEqual({
        hasDurableFact: 0.88,
        alreadyCovered: 0,
        updatesOrContradicts: 0,
        isPurelyTransient: 0.1,
      });
    });
  });
});
