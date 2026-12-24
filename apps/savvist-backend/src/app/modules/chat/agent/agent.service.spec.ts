import { Test, TestingModule } from '@nestjs/testing';
import { AIMessage } from '@langchain/core/messages';
import { Command } from '@langchain/langgraph';
import { AgentService } from './agent.service';
import { INTENT_CLASSIFIER } from './intent/intent-classifier.token';
import { CHECKPOINTER } from './persistence/mongo-checkpointer.provider';
import { ConfigService } from '@nestjs/config';
import { SlotExtractor } from './llm/slot-extractor';
import { QueryRewriter } from './llm/query-rewriter';

import { ProductSearchService } from './tools/product-search.service';
import { ReplyWriter } from './llm/reply-writer';
import { CapabilityCheckService } from './capabilities/capability-check.service';
import { ObservabilityService } from './observability/observability.service';
import { JevClient } from './intent/classifiers/jev.client';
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
  let mockQueryRewriter: any;

  beforeEach(async () => {
    mockJevClient = {
      resolveConfirmationResponse: jest.fn().mockResolvedValue({
        resolution: 'confirm',
        confidence: 0.98,
        hasSecondaryRequest: true,
      }),
    };
    mockQueryRewriter = {
      rewrite: jest.fn(),
      extractSecondaryQuery: jest.fn().mockResolvedValue('show me all the list of my expense'),
      splitCompoundQueries: jest.fn().mockResolvedValue(['single query']),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgentService,
        { provide: INTENT_CLASSIFIER, useValue: { classify: jest.fn() } },
        { provide: CHECKPOINTER, useValue: {} },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        { provide: QueryRewriter, useValue: mockQueryRewriter },
        { provide: SlotExtractor, useValue: { extract: jest.fn() } },
        { provide: DashboardService, useValue: { getSummary: jest.fn() } },
        { provide: ExpensesService, useValue: { findAll: jest.fn() } },
        { provide: WishlistService, useValue: { query: jest.fn() } },
        { provide: RecordLogsService, useValue: { findAll: jest.fn() } },
        { provide: UsersService, useValue: { findById: jest.fn() } },
        { provide: AccountEntriesService, useValue: { findAll: jest.fn() } },
        { provide: EntryRecordsService, useValue: { findByDate: jest.fn() } },
        { provide: DailyMetricsService, useValue: { getTrend: jest.fn() } },
        { provide: RemindersService, useValue: { findAll: jest.fn() } },
        { provide: AgentMemoriesService, useValue: { findAll: jest.fn() } },

        { provide: ReplyWriter, useValue: { writeReply: jest.fn() } },
        { provide: CapabilityCheckService, useValue: { check: jest.fn().mockResolvedValue({ blocked: false, invalid: false }) } },
        { provide: JevClient, useValue: mockJevClient },
        { provide: ProductSearchService, useValue: { findProducts: jest.fn() } },
        ObservabilityService,
      ],
    }).compile();

    service = module.get<AgentService>(AgentService);
  });

  describe('run when graph is paused for confirmation', () => {
    it('resumes graph with Command resume when thread is paused', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockResolvedValue({
        next: ['confirm-first'],
        tasks: [{ interrupts: [{ pending_action: {} }] }],
      });

      const invokeSpy = jest.spyOn(graph, 'invoke').mockResolvedValueOnce({
        messages: [new AIMessage('Action confirmed and executed successfully.')],
        intentResult: { intent: 'manage_expense' },
      });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-123',
        text: 'yes please',
      });

      expect(invokeSpy).toHaveBeenCalledTimes(1);
      expect(invokeSpy).toHaveBeenCalledWith(
        expect.any(Command),
        { configurable: { thread_id: 'conv-123', userId: '6adf58efb1a87dfd54b8d3a3' } },
      );
      expect(res.reply).toBe('Action confirmed and executed successfully.');
      expect(res.intent).toBe('manage_expense');
    });
  });

  describe('run with fresh compound queries', () => {
    it('decomposes multiple read queries in a fresh turn and runs them in parallel', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockResolvedValue({
        next: [],
        tasks: [],
      });

      mockQueryRewriter.splitCompoundQueries = jest
        .fn()
        .mockResolvedValue([
          'show me all my expenses',
          'show all my wishlist items that I haven’t bought yet',
        ]);

      const invokeSpy = jest.spyOn(graph, 'invoke');
      // Query 1
      invokeSpy.mockResolvedValueOnce({
        messages: [new AIMessage('Here are all your expenses.')],
        intentResult: { intent: 'read_expenses' },
      });
      // Query 2
      invokeSpy.mockResolvedValueOnce({
        messages: [new AIMessage('Here are your active wishlist items.')],
        intentResult: { intent: 'read_wishlist' },
      });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-123',
        text: 'show me all my expenses and all my wishlist items that I haven’t bought yet',
      });

      expect(invokeSpy).toHaveBeenCalledTimes(2);
      expect(res.reply).toBe(
        'Here are all your expenses.\n\nHere are your active wishlist items.',
      );
    });

    it('pauses at confirmation when the first query in a compound prompt prepares a write action and stashes remaining queries', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockResolvedValue({
        next: [],
        tasks: [],
      });

      mockQueryRewriter.splitCompoundQueries = jest
        .fn()
        .mockResolvedValue(['Update Meralco bill amount to 4500', 'display all expenses']);

      const invokeSpy = jest.spyOn(graph, 'invoke');
      // Query 1 prepares an action
      invokeSpy.mockResolvedValueOnce({
        messages: [new AIMessage('Would you like to update Meralco to 4500? Reply yes or no.')],
        pending_action: { tool: 'update_expense' },
        intentResult: { intent: 'manage_expense' },
      });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-123',
        text: 'Update Meralco bill amount to 4500 then display all expenses',
      });

      expect(invokeSpy).toHaveBeenCalledTimes(1);
      expect(invokeSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          queued_queries: ['display all expenses'],
        }),
        expect.anything(),
      );
      expect(res.reply).toContain('Would you like to update Meralco to 4500?');
    });

    it('treats pending action as expired and runs fresh when expiresAt is in the past', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockResolvedValue({
        next: ['confirm-first'],
        tasks: [{ interrupts: [{ pending_action: {} }] }],
        values: {
          pending_action: {
            tool: 'update_expense',
            expiresAt: new Date(Date.now() - 10000).toISOString(), // in the past
          },
        },
      });

      const invokeSpy = jest.spyOn(graph, 'invoke');
      invokeSpy.mockResolvedValueOnce({
        messages: [new AIMessage('Starting fresh...')],
        intentResult: { intent: 'greeting' },
      });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-123',
        text: 'hello',
      });

      expect(invokeSpy).toHaveBeenCalledTimes(1);
      expect(invokeSpy).not.toHaveBeenCalledWith(expect.any(Command), expect.any(Object));
      expect(res.reply).toBe('Starting fresh...');
    });

    it('does not duplicate reply content if split queries produce identical replies', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockResolvedValue({
        next: [],
        tasks: [],
      });

      mockQueryRewriter.splitCompoundQueries = jest
        .fn()
        .mockResolvedValue(['What are my pending bills?', 'Show me my pending bills']);

      const invokeSpy = jest.spyOn(graph, 'invoke');
      invokeSpy.mockResolvedValueOnce({
        messages: [new AIMessage('Here are your pending bills: Meralco ₱4,000')],
        intentResult: { intent: 'read_bills' },
      });
      invokeSpy.mockResolvedValueOnce({
        messages: [new AIMessage('Here are your pending bills: Meralco ₱4,000')],
        intentResult: { intent: 'read_bills' },
      });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-123',
        text: 'What are my pending bills and show me my pending bills',
      });

      expect(res.reply).toBe('Here are your pending bills: Meralco ₱4,000');
    });

    it('deduplicates response text passed to observability setResponse when graph output contains repeated sentences', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockResolvedValue({
        next: [],
        tasks: [],
      });

      const observeService = (service as any).observeService;
      const setResponseSpy = jest.spyOn(observeService, 'setResponse');

      const invokeSpy = jest.spyOn(graph, 'invoke').mockResolvedValueOnce({
        messages: [new AIMessage('You have 1 upcoming expense. You have 1 upcoming expense.')],
        intentResult: { intent: 'read_expenses' },
      });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-123',
        text: 'Do I have any expenses?',
      });

      expect(res.reply).toBe('You have 1 upcoming expense.');
      expect(setResponseSpy).toHaveBeenCalledWith('You have 1 upcoming expense.');
    });

    it('cleans multi-paragraph duplicate responses (Entry 0 case) before returning and setting observability response', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockResolvedValue({
        next: [],
        tasks: [],
      });

      const observeService = (service as any).observeService;
      const setResponseSpy = jest.spyOn(observeService, 'setResponse');

      const entry0Text = 'You have a strong cash position for Christmas?You have a strong cash position for Christmas';
      const invokeSpy = jest.spyOn(graph, 'invoke').mockResolvedValueOnce({
        messages: [new AIMessage(entry0Text)],
        intentResult: { intent: 'read_expenses' },
      });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-123',
        text: 'How is my cash position?',
      });

      expect(res.reply).toBe('You have a strong cash position for Christmas');
      expect(setResponseSpy).toHaveBeenCalledWith('You have a strong cash position for Christmas');
    });

    it('cleans glued draft responses (Entry 1 case) before returning and setting observability response', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockResolvedValue({
        next: [],
        tasks: [],
      });

      const observeService = (service as any).observeService;
      const setResponseSpy = jest.spyOn(observeService, 'setResponse');

      const entry1Text = 'Here is your summary.\n\nTotal: $500\n\n(Requires further savings)By December 31, review.\n\n(Requires further savings)By December 31, review.';
      const invokeSpy = jest.spyOn(graph, 'invoke').mockResolvedValueOnce({
        messages: [new AIMessage(entry1Text)],
        intentResult: { intent: 'read_expenses' },
      });

      const res = await service.run({
        userId: '6adf58efb1a87dfd54b8d3a3',
        conversationId: 'conv-123',
        text: 'Summarize my finances',
      });

      expect(res.reply).toContain('Here is your summary.');
      expect(res.reply).not.toMatch(/\(Requires further savings\).*\(Requires further savings\)/);
      expect(setResponseSpy).toHaveBeenCalledWith(res.reply);
    });
  });

  describe('runStream', () => {
    it('forwards observability thoughts to onEvent and returns accumulated reasoningSteps', async () => {
      const graph = (service as any).graph;
      const observeService = (service as any).observeService as ObservabilityService;
      jest.spyOn(graph, 'getState').mockResolvedValue({ next: [], tasks: [] });
      jest.spyOn(graph, 'invoke').mockImplementationOnce(async () => {
        observeService.setExecutedNode('agent-plan');
        observeService.setThought('Thinking ...');
        observeService.setExecutedNode('agent-tools');
        observeService.setThought('Checking account balances');
        return {
          messages: [new AIMessage('Your balance is 1000.')],
          intentResult: { intent: 'read_balances' },
        };
      });

      const events: any[] = [];
      const res = await service.runStream({
        userId: 'user-1',
        conversationId: 'conv-stream-1',
        text: 'What is my balance?',
        onEvent: (ev) => events.push(ev),
      });

      expect(events).toEqual([
        { type: 'thought', label: 'Thinking ...', timestamp: expect.any(String) },
        { type: 'tool', label: 'Checking account balances', timestamp: expect.any(String) },
      ]);
      expect(res.reasoningSteps).toEqual(['Checking account balances']);
      expect(res.reply).toBe('Your balance is 1000.');
    });

    it('executes compound sub-queries sequentially on the shared thread without parallel races and combines output', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockResolvedValue({ next: [], tasks: [] });
      mockQueryRewriter.splitCompoundQueries = jest
        .fn()
        .mockResolvedValue(['query one', 'query two', 'query three']);

      const invokeSpy = jest.spyOn(graph, 'invoke');
      invokeSpy.mockResolvedValueOnce({
        messages: [new AIMessage('Result one')],
        intentResult: { intent: 'read_1' },
      });
      invokeSpy.mockResolvedValueOnce({
        messages: [new AIMessage('Result two')],
        intentResult: { intent: 'read_2' },
      });
      invokeSpy.mockResolvedValueOnce({
        messages: [new AIMessage('Result three')],
        intentResult: { intent: 'read_3' },
      });

      const res = await service.runStream({
        userId: 'user-1',
        conversationId: 'conv-seq-1',
        text: 'query one and query two and query three',
      });

      expect(invokeSpy).toHaveBeenCalledTimes(3);
      expect(res.reply).toBe('Result one\n\nResult two\n\nResult three');
    });

    it('surfaces genuine non-checkpoint errors from getState instead of silently swallowing them', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockRejectedValue(new Error('Database connection exploded'));

      await expect(
        service.runStream({
          userId: 'user-1',
          conversationId: 'conv-err-1',
          text: 'hello',
        }),
      ).rejects.toThrow('Database connection exploded');
    });

    it('halts execution immediately and throws when isAborted is true', async () => {
      const graph = (service as any).graph;
      jest.spyOn(graph, 'getState').mockResolvedValue({ next: [], tasks: [] });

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
});
