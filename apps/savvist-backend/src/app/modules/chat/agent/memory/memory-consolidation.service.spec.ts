/* eslint-disable @typescript-eslint/no-explicit-any */
import { Types } from 'mongoose';
import {
  evaluateConsolidationTruthTable,
  type ConsolidationGateScores,
} from '../intent/classifiers/jev.memory-and-tools.questions';
import {
  formatMemoryNotice,
  isTransientMemoryValue,
  MemoryConsolidationService,
  parseExpiresAt,
} from './memory-consolidation.service';

describe('MemoryConsolidationService', () => {
  const userId = new Types.ObjectId('665f1c2a9b1e8a0012a1b001').toHexString();
  const now = new Date('2026-12-25T00:00:00.000Z');

  describe('evaluateConsolidationTruthTable', () => {
    const cases: Array<{
      label: string;
      scores: ConsolidationGateScores;
      expected: boolean;
      reason: string;
    }> = [
      {
        label: 'skips when hasDurableFact < 0.7',
        scores: { hasDurableFact: 0.4, alreadyCovered: 0.1, updatesOrContradicts: 0.1, isPurelyTransient: 0.2 },
        expected: false,
        reason: 'no_durable_fact',
      },
      {
        label: 'skips when isPurelyTransient >= 0.7',
        scores: { hasDurableFact: 0.8, alreadyCovered: 0.1, updatesOrContradicts: 0.1, isPurelyTransient: 0.75 },
        expected: false,
        reason: 'purely_transient',
      },
      {
        label: 'skips duplicate when alreadyCovered >= 0.7 and updatesOrContradicts < 0.7',
        scores: { hasDurableFact: 0.9, alreadyCovered: 0.85, updatesOrContradicts: 0.2, isPurelyTransient: 0.1 },
        expected: false,
        reason: 'already_covered',
      },
      {
        label: 'allows new durable fact when not already covered',
        scores: { hasDurableFact: 0.88, alreadyCovered: 0.2, updatesOrContradicts: 0.1, isPurelyTransient: 0.05 },
        expected: true,
        reason: 'ok_new_or_update',
      },
      {
        label: 'allows update/contradiction even when alreadyCovered >= 0.7',
        scores: { hasDurableFact: 0.92, alreadyCovered: 0.8, updatesOrContradicts: 0.85, isPurelyTransient: 0.05 },
        expected: true,
        reason: 'ok_new_or_update',
      },
    ];

    it.each(cases)('$label', ({ scores, expected, reason }) => {
      const decision = evaluateConsolidationTruthTable(scores);
      expect(decision.shouldConsolidate).toBe(expected);
      expect(decision.reason).toBe(reason);
    });
  });

  describe('validators & formatting', () => {
    it('rejects transient balance snapshots while allowing durable balance rules', () => {
      expect(isTransientMemoryValue('Current BDO balance is PHP 85,000')).toBe(true);
      expect(isTransientMemoryValue('Actual cash is 42,500')).toBe(true);
      expect(isTransientMemoryValue('Paid my Meralco bill today')).toBe(true);
      expect(isTransientMemoryValue('Always keep at least 20,000 balance buffer in BDO')).toBe(false);
      expect(isTransientMemoryValue('Always show unbought wishlist items by default')).toBe(false);
    });

    it('parses valid future expiresAt, null, and rejects past dates', () => {
      expect(parseExpiresAt(null, now)).toBeNull();
      expect(parseExpiresAt(undefined, now)).toBeNull();
      expect(parseExpiresAt('2027-06-30', now)).toEqual(new Date('2027-06-30T23:59:59.999Z'));
      expect(parseExpiresAt('2025-01-01', now)).toBeUndefined();
    });

    it('formats Option B inline notices cleanly', () => {
      expect(formatMemoryNotice([])).toBe('');
      expect(
        formatMemoryNotice([
          { action: 'created', key: 'wishlist_default', value: 'Always show unbought wishlist items' },
          { action: 'updated', key: 'japan_goal', value: 'Saving 120k for Japan' },
          { action: 'deleted', key: 'old_pref', value: 'Old rule' },
        ]),
      ).toBe(
        [
          '📝 Remembered: Always show unbought wishlist items',
          '📝 Updated memory: Saving 120k for Japan',
          '📝 Removed memory: Old rule',
        ].join('\n'),
      );
    });
  });

  describe('two-stage pipeline', () => {
    let mockMemoriesService: any;
    let mockStructuredInvoke: jest.Mock;
    let mockModelService: any;
    let mockJevClient: any;
    let service: MemoryConsolidationService;

    beforeEach(() => {
      mockMemoriesService = {
        listMemories: jest.fn().mockResolvedValue({ count: 0, memories: [] }),
        upsertInferredMemory: jest.fn().mockImplementation(async (_u: any, dto: any) => ({
          status: 'created',
          memory: { key: dto.key, value: dto.value, source: 'inferred' },
        })),
        deleteInferredMemory: jest.fn().mockResolvedValue({
          status: 'deleted',
          deleted: { key: 'old_goal', value: 'Old goal' },
        }),
      };
      mockStructuredInvoke = jest.fn();
      mockModelService = {
        getFastModel: () => ({
          withStructuredOutput: jest.fn().mockReturnValue({ invoke: mockStructuredInvoke }),
        }),
      };
      mockJevClient = {
        evaluateMemoryConsolidationGate: jest.fn(),
      };

      service = new MemoryConsolidationService(
        mockMemoriesService,
        mockModelService,
        mockJevClient,
      );
    });

    it('fails closed when Jev throws or times out', async () => {
      mockJevClient.evaluateMemoryConsolidationGate.mockRejectedValueOnce(new Error('Jev timeout'));

      const gate = await service.startGate(userId, 'Always show unbought wishlist items');
      expect(gate.shouldConsolidate).toBe(false);
      expect(gate.reason).toBe('jev_error');

      const applied = await service.consolidate({
        userId,
        userMessage: 'Always show unbought wishlist items',
        assistantReply: 'Got it!',
        today: '2026-12-25',
        gate,
        now,
      });
      expect(applied).toEqual([]);
      expect(mockStructuredInvoke).not.toHaveBeenCalled();
      expect(mockMemoriesService.upsertInferredMemory).not.toHaveBeenCalled();
    });

    it('runs Stage 2 when gate passes, filters transient & explicit-protected ops, and persists valid ops', async () => {
      mockMemoriesService.listMemories.mockResolvedValueOnce({
        count: 2,
        memories: [
          { key: 'explicit_rule', value: 'Do not touch', source: 'explicit', category: 'rule' },
          { key: 'old_goal', value: 'Saving 50k', source: 'inferred', category: 'goal' },
        ],
      });
      mockJevClient.evaluateMemoryConsolidationGate.mockResolvedValueOnce({
        hasDurableFact: 0.95,
        alreadyCovered: 0.2,
        updatesOrContradicts: 0.8,
        isPurelyTransient: 0.05,
      });

      const gate = await service.startGate(
        userId,
        'Always show unbought wishlist items by default, and cancel my 50k goal',
      );
      expect(gate.shouldConsolidate).toBe(true);

      mockStructuredInvoke.mockResolvedValueOnce({
        ops: [
          // Valid durable preference
          {
            op: 'upsert',
            key: 'wishlist_default_filter',
            value: 'Always show unbought wishlist items by default',
            category: 'preference',
            expiresAt: null,
          },
          // Transient balance snapshot -> must be rejected by code validator
          {
            op: 'upsert',
            key: 'bdo_balance',
            value: 'Current balance is PHP 85,000',
            category: 'context',
            expiresAt: null,
          },
          // Attempt to overwrite explicit memory -> must be blocked
          {
            op: 'upsert',
            key: 'explicit_rule',
            value: 'Overwritten by consolidation',
            category: 'rule',
            expiresAt: null,
          },
          // Valid delete of inferred memory
          {
            op: 'delete',
            key: 'old_goal',
          },
        ],
      });

      const applied = await service.consolidate({
        userId,
        userMessage: 'Always show unbought wishlist items by default, and cancel my 50k goal',
        assistantReply: 'Here are your unbought wishlist items.',
        today: '2026-12-25',
        gate,
        now,
      });

      expect(mockMemoriesService.upsertInferredMemory).toHaveBeenCalledTimes(1);
      expect(mockMemoriesService.upsertInferredMemory).toHaveBeenCalledWith(
        expect.any(Types.ObjectId),
        expect.objectContaining({
          key: 'wishlist_default_filter',
          value: 'Always show unbought wishlist items by default',
          category: 'preference',
          expiresAt: null,
        }),
      );
      expect(mockMemoriesService.deleteInferredMemory).toHaveBeenCalledWith(
        expect.any(Types.ObjectId),
        'old_goal',
      );
      expect(applied).toEqual([
        {
          action: 'created',
          key: 'wishlist_default_filter',
          value: 'Always show unbought wishlist items by default',
        },
        {
          action: 'deleted',
          key: 'old_goal',
          value: 'Old goal',
        },
      ]);
    });
  });
});
