/* eslint-disable @typescript-eslint/no-explicit-any */
import { Test, TestingModule } from '@nestjs/testing';
import { AIMessage, HumanMessage, ToolMessage } from '@langchain/core/messages';
import { Command, MemorySaver } from '@langchain/langgraph';
import { fakeModel } from '@langchain/core/testing';
import { ConfigService } from '@nestjs/config';
import { AgentService } from './agent.service';
import { CHECKPOINTER } from './persistence/mongo-checkpointer.provider';
import { AgentModelService } from './llm/agent-model.service';
import { ProductSearchService } from './tools/product-search.service';
import { CapabilityCheckService } from './capabilities/capability-check.service';
import { ObservabilityService } from './observability/observability.service';
import { JevClient } from './intent/classifiers/jev.client';
import { MemoryConsolidationService } from './memory/memory-consolidation.service';
import { DashboardService } from '../../dashboard/dashboard.service';
import { ExpensesService } from '../../expenses/expenses.service';
import { WishlistService } from '../../wishlist/wishlist.service';
import { RecordLogsService } from '../../record-logs/record-logs.service';
import { UsersService } from '../../users/users.service';
import { AccountEntriesService } from '../../account-entries/account-entries.service';
import { EntryRecordsService } from '../../entry-records/entry-records.service';
import { DailyMetricsService } from '../../daily-metrics/daily-metrics.service';
import { RemindersService } from '../../reminders/reminders.service';
import { AgentMemoriesService } from '../../agent-memories/agent-memories.service';

describe('AgentService', () => {
  let service: AgentService;
  let mockJevClient: any;
  let mockModel: ReturnType<typeof fakeModel>;
  let mockExpensesService: any;
  let mockAccountEntriesService: any;
  let mockEntryRecordsService: any;
  let mockMemoryConsolidationService: any;

  beforeEach(async () => {
    mockModel = fakeModel();
    mockMemoryConsolidationService = {
      startGate: jest.fn().mockResolvedValue({
        shouldConsolidate: false,
        reason: 'no_durable_fact',
        existingMemories: [],
      }),
      consolidate: jest.fn().mockResolvedValue([]),
    };
    mockJevClient = {
      resolveConfirmationResponse: jest.fn().mockResolvedValue({
        resolution: 'confirm',
        confidence: 0.98,
        hasSecondaryRequest: false,
      }),
    };
    mockExpensesService = {
      findAll: jest.fn().mockResolvedValue([]),
      createMany: jest.fn().mockImplementation(async (_userId: any, dtos: any[]) =>
        dtos.map((d, idx) => ({ _id: `exp-${idx + 1}`, ...d })),
      ),
      findPendingPayables: jest.fn().mockResolvedValue([]),
    };
    mockAccountEntriesService = {
      findAll: jest.fn().mockResolvedValue([
        { _id: '6b22938cd99d511b0238d8e0', name: 'BDO', type: 'cash' },
      ]),
    };
    mockEntryRecordsService = {
      findByDate: jest.fn().mockResolvedValue([]),
      findLatestByAccount: jest.fn().mockResolvedValue(null),
      upsertByAccountAndDate: jest.fn().mockResolvedValue({ _id: 'rec-1', balance: 87123 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgentService,
        { provide: CHECKPOINTER, useValue: new MemorySaver() },
        { provide: ConfigService, useValue: { get: jest.fn((_k: string, d?: unknown) => d) } },
        { provide: AgentModelService, useValue: { getModel: () => mockModel } },
        { provide: DashboardService, useValue: { getSummary: jest.fn() } },
        { provide: ExpensesService, useValue: mockExpensesService },
        { provide: WishlistService, useValue: { query: jest.fn() } },
        { provide: RecordLogsService, useValue: { findAll: jest.fn() } },
        { provide: UsersService, useValue: { findById: jest.fn() } },
        { provide: AccountEntriesService, useValue: mockAccountEntriesService },
        { provide: EntryRecordsService, useValue: mockEntryRecordsService },
        { provide: DailyMetricsService, useValue: { getTrend: jest.fn() } },
        { provide: RemindersService, useValue: { findAll: jest.fn() } },
        { provide: AgentMemoriesService, useValue: { findAll: jest.fn() } },
        {
          provide: CapabilityCheckService,
          useValue: { check: jest.fn().mockResolvedValue({ blocked: false, invalid: false }) },
        },
        { provide: JevClient, useValue: mockJevClient },
        { provide: ProductSearchService, useValue: { findProducts: jest.fn() } },
        { provide: MemoryConsolidationService, useValue: mockMemoryConsolidationService },
        ObservabilityService,
      ],
    }).compile();

    service = module.get<AgentService>(AgentService);
    jest.spyOn((service as any).observeService, 'setResponse').mockResolvedValue(undefined);
  });

  describe('human-in-the-loop confirmation flow', () => {
    it('pauses on write without mutating DB, then executes write on confirm', async () => {
      mockModel
        .respondWithTools([
          { name: 'create_expense', args: { name: 'Meralco', amount: 4500, dayOfMonth: 15 }, id: 'call_1' },
        ])
        .respond(new AIMessage('I created the Meralco expense for 4,500 due on the 15th.'));

      const userId = '6adf58efb1a87dfd54b8d3a3';
      const conversationId = 'conv-hitl-confirm';

      // Turn 1: agent proposes write -> interrupted before execution
      const turn1 = await service.run({
        userId,
        conversationId,
        text: 'Add Meralco bill 4500 every 15th',
      });

      expect(turn1.reply).toContain('Please confirm before I make this change');
      expect(turn1.reply).toContain('Meralco');
      expect(mockExpensesService.createMany).not.toHaveBeenCalled();

      // Turn 2: user confirms -> tool actually runs and mutates DB
      const turn2 = await service.run({
        userId,
        conversationId,
        text: 'yes proceed',
      });

      expect(mockJevClient.resolveConfirmationResponse).toHaveBeenCalledWith(
        'yes proceed',
        expect.stringContaining('Meralco'),
      );
      expect(mockExpensesService.createMany).toHaveBeenCalledTimes(1);
      expect(turn2.reply).toContain('Meralco');
    });

    it('rejects write without mutating DB when user denies', async () => {
      mockJevClient.resolveConfirmationResponse.mockResolvedValueOnce({
        resolution: 'deny',
        confidence: 0.99,
        hasSecondaryRequest: false,
      });

      mockModel
        .respondWithTools([
          { name: 'create_expense', args: { name: 'Meralco', amount: 4500, dayOfMonth: 15 }, id: 'call_deny' },
        ])
        .respond(new AIMessage('Okay, I cancelled adding Meralco. Nothing was changed.'));

      const userId = '6adf58efb1a87dfd54b8d3a3';
      const conversationId = 'conv-hitl-deny';

      await service.run({ userId, conversationId, text: 'Add Meralco 4500 on 15th' });
      expect(mockExpensesService.createMany).not.toHaveBeenCalled();

      const turn2 = await service.run({ userId, conversationId, text: 'no cancel' });
      expect(mockExpensesService.createMany).not.toHaveBeenCalled();
      expect(turn2.reply).toContain('cancelled');
    });

    it('re-proposes corrected write when user responds with a correction', async () => {
      mockJevClient.resolveConfirmationResponse
        .mockResolvedValueOnce({ resolution: 'correction', confidence: 0.95, hasSecondaryRequest: false })
        .mockResolvedValueOnce({ resolution: 'confirm', confidence: 0.99, hasSecondaryRequest: false });

      mockModel
        .respondWithTools([
          { name: 'create_expense', args: { name: 'Meralco', amount: 4500, dayOfMonth: 15 }, id: 'call_c1' },
        ])
        .respondWithTools([
          { name: 'create_expense', args: { name: 'Meralco', amount: 3500, dayOfMonth: 15 }, id: 'call_c2' },
        ])
        .respond(new AIMessage('Created Meralco for 3,500.'));

      const userId = '6adf58efb1a87dfd54b8d3a3';
      const conversationId = 'conv-hitl-correct';

      const turn1 = await service.run({ userId, conversationId, text: 'Add Meralco 4500 on 15th' });
      expect(turn1.reply).toContain('4500');
      expect(mockExpensesService.createMany).not.toHaveBeenCalled();

      const turn2 = await service.run({ userId, conversationId, text: 'make it 3500 instead' });
      expect(turn2.reply).toContain('Please confirm');
      expect(turn2.reply).toContain('3500');
      expect(mockExpensesService.createMany).not.toHaveBeenCalled();

      const turn3 = await service.run({ userId, conversationId, text: 'proceed' });
      expect(mockExpensesService.createMany).toHaveBeenCalledTimes(1);
      expect(mockExpensesService.createMany).toHaveBeenCalledWith(
        expect.anything(),
        [expect.objectContaining({ name: 'Meralco', amount: 3500 })],
      );
      expect(turn3.reply).toContain('3,500');
    });

    it('resumes with Command and handles a secondary request appended to confirmation', async () => {
      const agent = (service as any).agent;
      jest.spyOn(agent, 'getState').mockResolvedValue({
        tasks: [
          {
            interrupts: [
              {
                value: {
                  actionRequests: [{ name: 'create_expense', args: { name: 'Rent' }, description: 'Create Rent' }],
                  reviewConfigs: [{ actionName: 'create_expense', allowedDecisions: ['approve', 'reject'] }],
                },
              },
            ],
          },
        ],
      });

      mockJevClient.resolveConfirmationResponse.mockResolvedValueOnce({
        resolution: 'confirm',
        confidence: 0.96,
        hasSecondaryRequest: true,
      });

      const invokeSpy = jest
        .spyOn(agent, 'invoke')
        .mockResolvedValueOnce({ messages: [new AIMessage('Expense saved.')] })
        .mockResolvedValueOnce({ messages: [new AIMessage('Here are your balances.')] });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-secondary',
        text: 'yes, and also show my balances',
      });

      expect(invokeSpy).toHaveBeenCalledTimes(2);
      expect(invokeSpy.mock.calls[0][0]).toBeInstanceOf(Command);
      expect(invokeSpy.mock.calls[0][0].resume).toEqual({ decisions: [{ type: 'approve' }] });
      expect(res.reply).toBe('Expense saved.\n\nHere are your balances.');
    });

    it('falls back to keyword matching when JevClient throws', async () => {
      mockJevClient.resolveConfirmationResponse.mockRejectedValueOnce(new Error('Jev timeout'));
      mockModel
        .respondWithTools([
          { name: 'create_expense', args: { name: 'Internet', amount: 1500, dayOfMonth: 5 }, id: 'call_fb' },
        ])
        .respond(new AIMessage('Internet expense created.'));

      const userId = '6adf58efb1a87dfd54b8d3a3';
      const conversationId = 'conv-fallback';

      await service.run({ userId, conversationId, text: 'Add internet 1500 on 5th' });
      const turn2 = await service.run({ userId, conversationId, text: 'yes' });

      expect(mockExpensesService.createMany).toHaveBeenCalledTimes(1);
      expect(turn2.reply).toContain('Internet expense created.');
    });

    it('uses fast LLM to combine current-turn read results with a human-friendly confirmation prompt on compound requests', async () => {
      const fastModelMock = {
        invoke: jest.fn().mockResolvedValue(
          new AIMessage(
            'Here are your unbought PC build items:\n- 🖥️ **RTX 5070** — PHP 35,000\n\nPlease confirm if you want me to add the new **GCash** (cash) account. Reply **yes** to proceed or **no** to cancel.',
          ),
        ),
      };
      (service as any).agentModelService.getFastModel = () => fastModelMock;
      const mockWishlistService = (service as any).wishlistService;
      mockWishlistService.query = jest.fn().mockResolvedValue({
        items: [{ name: 'RTX 5070', amount: 35000, status: 'pending' }],
      });

      const agent = (service as any).agent;
      jest.spyOn(agent, 'getState').mockResolvedValueOnce({
        tasks: [
          {
            interrupts: [
              {
                value: {
                  actionRequests: [
                    {
                      name: 'update_account_balance',
                      args: { date: '2026-12-24', entries: [{ accountName: 'BDO', amount: 86500 }] },
                      description: '**Updating account balance**\n  - Date: 2026-12-24\n  - Entries:\n    - BDO: 86,500',
                    },
                  ],
                  reviewConfigs: [{ actionName: 'update_account_balance', allowedDecisions: ['approve', 'reject'] }],
                },
              },
            ],
          },
        ],
      });

      mockJevClient.resolveConfirmationResponse.mockResolvedValueOnce({
        resolution: 'confirm',
        confidence: 0.98,
        hasSecondaryRequest: true,
      });

      const { ToolMessage } = await import('@langchain/core/messages');
      const { HumanMessage } = await import('@langchain/core/messages');
      jest
        .spyOn(agent, 'invoke')
        .mockResolvedValueOnce({ messages: [new AIMessage('Updated BDO balance to PHP 86,500.')] })
        .mockResolvedValueOnce({
          messages: [
            new HumanMessage('yes please also add a new account called GCash. Then show me my PC build wishlist items that I haven\'t bought yet'),
            new ToolMessage({
              tool_call_id: 'call_wish_1',
              name: 'list_wishlist',
              content: JSON.stringify({ items: [{ name: 'RTX 5070', amount: 35000, status: 'pending' }] }),
            }),
          ],
          __interrupt__: [
            {
              value: {
                actionRequests: [
                  {
                    name: 'create_account_entry',
                    args: { name: 'GCash', type: 'cash' },
                    description: '**Recording account entry**\n  - Name: GCash\n  - Type: cash',
                  },
                ],
                reviewConfigs: [{ actionName: 'create_account_entry', allowedDecisions: ['approve', 'reject'] }],
              },
            },
          ],
        });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-compound-mixed',
        text: 'yes please also add a new account called GCash. Then show me my PC build wishlist items that I haven\'t bought yet',
      });

      expect(fastModelMock.invoke).toHaveBeenCalledTimes(1);
      expect(res.reply).toContain('Updated BDO balance to PHP 86,500.');
      expect(res.reply).toContain('RTX 5070');
      expect(res.reply).toContain('GCash');
      expect(res.reply).not.toContain('[{"');
    });
  });

  describe('response cleaning and observability', () => {
    it('deduplicates repeated sentences before returning and saving to observability', async () => {
      const agent = (service as any).agent;
      jest.spyOn(agent, 'getState').mockResolvedValue({ tasks: [] });
      const observeService = (service as any).observeService as ObservabilityService;
      const setResponseSpy = jest.spyOn(observeService, 'setResponse');

      jest.spyOn(agent, 'invoke').mockResolvedValueOnce({
        messages: [new AIMessage('You have 1 upcoming expense. You have 1 upcoming expense.')],
      });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-clean-1',
        text: 'Do I have any expenses?',
      });

      expect(res.reply).toBe('You have 1 upcoming expense.');
      expect(setResponseSpy).toHaveBeenCalledWith('You have 1 upcoming expense.');
    });

    it('forwards observability thoughts to onEvent and returns accumulated reasoningSteps', async () => {
      mockModel
        .respondWithTools([{ name: 'list_expenses', args: {}, id: 'call_read' }])
        .respond(new AIMessage('You have no upcoming expenses.'));

      const events: any[] = [];
      const res = await service.runStream({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-stream-1',
        text: 'Show my expenses',
        onEvent: (ev) => events.push(ev),
      });

      expect(events.some((e) => e.type === 'thought' && e.label === 'Thinking ...')).toBe(true);
      expect(events.some((e) => e.type === 'tool' && e.label === 'Listing expenses')).toBe(true);
      expect(res.reasoningSteps).toContain('Listing expenses');
      expect(res.reply).toBe('You have no upcoming expenses.');
    });

    it('surfaces genuine non-checkpoint errors from getState instead of silently swallowing them', async () => {
      const agent = (service as any).agent;
      jest.spyOn(agent, 'getState').mockRejectedValue(new Error('Database connection exploded'));

      await expect(
        service.runStream({
          userId: 'user-1',
          conversationId: 'conv-err-1',
          text: 'hello',
        }),
      ).rejects.toThrow('Database connection exploded');
    });

    it('halts execution immediately and throws when isAborted is true', async () => {
      await expect(
        service.runStream({
          userId: 'user-1',
          conversationId: 'conv-abort-1',
          text: 'hello',
          isAborted: () => true,
        }),
      ).rejects.toThrow('Request cancelled');
    });
  });

  describe('memory consolidation & Option B inline notice', () => {
    const userId = '6adf58efb1a87dfd54b8d3a3';

    it('appends Option B inline notice when consolidation saves an inferred memory', async () => {
      const agent = (service as any).agent;
      jest.spyOn(agent, 'getState').mockResolvedValue({ tasks: [] });
      jest.spyOn(agent, 'invoke').mockResolvedValueOnce({
        messages: [
          new HumanMessage('Always show unbought wishlist items by default'),
          new AIMessage('Sure, here are your unbought wishlist items.'),
        ],
        turnContext: { today: '2026-12-25' },
      });

      mockMemoryConsolidationService.startGate.mockResolvedValueOnce({
        shouldConsolidate: true,
        reason: 'ok_new_or_update',
        existingMemories: [],
      });
      mockMemoryConsolidationService.consolidate.mockResolvedValueOnce([
        {
          action: 'created',
          key: 'wishlist_default_unbought',
          value: 'Always show unbought wishlist items by default',
        },
      ]);

      const res = await service.run({
        userId,
        conversationId: 'conv-mem-1',
        text: 'Always show unbought wishlist items by default',
      });

      expect(mockMemoryConsolidationService.consolidate).toHaveBeenCalledTimes(1);
      expect(res.reply).toBe(
        'Sure, here are your unbought wishlist items.\n\n📝 Remembered: Always show unbought wishlist items by default',
      );
    });

    it('does not append any notice when nothing is saved', async () => {
      const agent = (service as any).agent;
      jest.spyOn(agent, 'getState').mockResolvedValue({ tasks: [] });
      jest.spyOn(agent, 'invoke').mockResolvedValueOnce({
        messages: [new HumanMessage('What is my balance?'), new AIMessage('Your balance is PHP 50,000.')],
      });

      const res = await service.run({
        userId,
        conversationId: 'conv-mem-2',
        text: 'What is my balance?',
      });

      expect(mockMemoryConsolidationService.consolidate).not.toHaveBeenCalled();
      expect(res.reply).toBe('Your balance is PHP 50,000.');
    });

    it('skips consolidation when the turn pauses for HITL approval', async () => {
      mockMemoryConsolidationService.startGate.mockResolvedValueOnce({
        shouldConsolidate: true,
        reason: 'ok_new_or_update',
        existingMemories: [],
      });
      mockModel.respondWithTools([
        { name: 'create_expense', args: { name: 'Rent', amount: 15000, dayOfMonth: 1 }, id: 'call_p' },
      ]);

      const res = await service.run({
        userId,
        conversationId: 'conv-mem-hitl',
        text: 'Add Rent 15000 on 1st and always show unbought wishlist',
      });

      expect(res.reply).toContain('Please confirm');
      expect(mockMemoryConsolidationService.consolidate).not.toHaveBeenCalled();
    });

    it('skips consolidation when manage_memory was already called in that turn', async () => {
      const agent = (service as any).agent;
      jest.spyOn(agent, 'getState').mockResolvedValue({ tasks: [] });
      jest.spyOn(agent, 'invoke').mockResolvedValueOnce({
        messages: [
          new HumanMessage('Remember that I prefer PHP rounded'),
          new AIMessage({
            content: '',
            tool_calls: [{ id: 'tc_mem', name: 'manage_memory', args: { action: 'save', content: 'Prefer PHP rounded' } }],
          }),
          new ToolMessage({
            tool_call_id: 'tc_mem',
            name: 'manage_memory',
            content: JSON.stringify({ success: true }),
          }),
          new AIMessage('Got it, I saved that memory.'),
        ],
      });

      mockMemoryConsolidationService.startGate.mockResolvedValueOnce({
        shouldConsolidate: true,
        reason: 'ok_new_or_update',
        existingMemories: [],
      });

      const res = await service.run({
        userId,
        conversationId: 'conv-mem-explicit',
        text: 'Remember that I prefer PHP rounded',
      });

      expect(mockMemoryConsolidationService.consolidate).not.toHaveBeenCalled();
      expect(res.reply).toBe('Got it, I saved that memory.');
    });
  });
});
