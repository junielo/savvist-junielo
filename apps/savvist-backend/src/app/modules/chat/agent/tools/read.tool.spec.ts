import { ReadTool } from './read.tool';
import { Types } from 'mongoose';

describe('ReadTool - Expenses with Due Dates', () => {
  let readTool: ReadTool;
  let mockDashboardService: any;
  let mockExpensesService: any;
  let mockWishlistService: any;
  let mockRecordLogsService: any;
  let mockUsersService: any;
  let mockAccountEntriesService: any;
  let mockEntryRecordsService: any;

  const userId = new Types.ObjectId('6adf58efb1a87dfd54b8d3a3');

  beforeEach(() => {
    mockDashboardService = {
      getSummary: jest.fn().mockResolvedValue({}),
      getTrend: jest.fn().mockResolvedValue([]),
    };
    mockExpensesService = {
      findAll: jest.fn(),
      findOne: jest.fn(),
    };
    mockWishlistService = {
      findAll: jest.fn().mockResolvedValue([]),
      findAllContexts: jest.fn().mockResolvedValue([]),
    };
    mockRecordLogsService = {
      search: jest.fn().mockResolvedValue([]),
    };
    mockUsersService = {
      findById: jest.fn().mockResolvedValue({
        timeZone: 'Asia/Manila',
        displayName: 'Test User',
      }),
    };
    mockAccountEntriesService = {
      findAll: jest.fn().mockResolvedValue([]),
    };
    mockEntryRecordsService = {
      findByDate: jest.fn().mockResolvedValue([]),
      findLatestByAccount: jest.fn().mockResolvedValue(null),
    };
    const mockDailyMetricsService = {};
    const mockJevClient = {
      resolveEntityMatch: jest.fn().mockResolvedValue({
        matched: { id: '6adf58efb1a87dfd54b8d3b2', name: 'Meralco' },
        confidence: 0.95,
      }),
    };

    readTool = new ReadTool(
      mockDashboardService,
      mockExpensesService,
      mockWishlistService,
      mockRecordLogsService,
      mockUsersService,
      mockAccountEntriesService,
      mockEntryRecordsService,
      mockDailyMetricsService as any,
      mockJevClient as any,
    );
  });

  describe('getExpenses', () => {
    it('uses Jev to semantically match expense when query does not substring match', async () => {
      mockExpensesService.findAll.mockResolvedValue([
        {
          _id: new Types.ObjectId('6adf58efb1a87dfd54b8d3b2'),
          name: 'Meralco',
          amount: 4000,
          dayOfMonth: 5,
          months: [],
        },
      ]);

      const result = await readTool.getExpenses(userId, 'electric bill');
      expect(result.found).toBe(true);
      expect(result.matchedCount).toBe(1);
      expect(result.matched[0].name).toBe('Meralco');
    });
    it('enriches matched expenses with nextDueDate and daysUntilDue', async () => {
      mockExpensesService.findAll.mockResolvedValue([
        {
          _id: new Types.ObjectId('6adf58efb1a87dfd54b8d3b1'),
          name: 'Condo Rent',
          amount: 14000,
          dayOfMonth: 1,
          months: [],
        },
        {
          _id: new Types.ObjectId('6adf58efb1a87dfd54b8d3b2'),
          name: 'Internet',
          amount: 2000,
          dayOfMonth: 15,
          months: [],
        },
      ]);

      const result = await readTool.getExpenses(userId, 'Condo Rent');

      expect(result.found).toBe(true);
      expect(result.matchedCount).toBe(1);
      expect(result.matched[0].name).toBe('Condo Rent');
      expect(result.matched[0].amount).toBe(14000);
      expect(result.matched[0].dayOfMonth).toBe(1);
      expect(typeof result.matched[0].nextDueDate).toBe('string');
      expect(typeof result.matched[0].daysUntilDue).toBe('number');
      expect(result.matched[0].daysUntilDue).toBeGreaterThanOrEqual(0);
    });
  });

  describe('listExpensesByDueDate', () => {
    it('returns expenses sorted by nextDueDate', async () => {
      mockExpensesService.findAll.mockResolvedValue([
        {
          _id: new Types.ObjectId('6adf58efb1a87dfd54b8d3b1'),
          name: 'Condo Rent',
          amount: 14000,
          dayOfMonth: 1,
          months: [],
        },
        {
          _id: new Types.ObjectId('6adf58efb1a87dfd54b8d3b2'),
          name: 'Internet',
          amount: 2000,
          dayOfMonth: 15,
          months: [],
        },
      ]);

      const rows = await readTool.listExpensesByDueDate({
        userId: String(userId),
        order: 'asc',
        limit: 5,
      });

      expect(rows).toHaveLength(2);
      expect(rows[0].dueDate).toBeDefined();
      expect(rows[1].dueDate).toBeDefined();
      expect(rows[0].dueDate! <= rows[1].dueDate!).toBe(true);
    });
  });

  describe('getExpenseById', () => {
    it('returns single expense row with dueDate', async () => {
      const expId = new Types.ObjectId('6adf58efb1a87dfd54b8d3b1');
      mockExpensesService.findOne.mockResolvedValue({
        _id: expId,
        name: 'Condo Rent',
        amount: 14000,
        dayOfMonth: 1,
        months: [],
      });

      const row = await readTool.getExpenseById(String(userId), String(expId));

      expect(row).not.toBeNull();
      expect(row?.name).toBe('Condo Rent');
      expect(row?.dueDate).toBeDefined();
    });

    it('returns null if expense is not found or error thrown', async () => {
      mockExpensesService.findOne.mockRejectedValue(new Error('Not found'));
      const row = await readTool.getExpenseById(String(userId), 'invalid-id');
      expect(row).toBeNull();
    });
  });

  describe('queryWishlist', () => {
    it('executes dynamic aggregation and returns aggregate in result payload', async () => {
      mockWishlistService.findAll.mockResolvedValue([
        {
          _id: new Types.ObjectId('6adf58efb1a87dfd54b8d3c1'),
          name: 'Noise Cancelling Headphones',
          amount: 8000,
          priority: 'asap',
          status: 'purchased',
          createdAt: new Date('2026-09-01'),
          purchasedAt: new Date('2026-09-15'),
        },
        {
          _id: new Types.ObjectId('6adf58efb1a87dfd54b8d3c2'),
          name: 'Mechanical Keyboard',
          amount: 4500,
          priority: 'priority',
          status: 'purchased',
          createdAt: new Date('2026-10-01'),
          purchasedAt: new Date('2026-10-12'),
        },
      ]);

      const result = await readTool.queryWishlist(userId, {
        filters: [{ field: 'status', op: 'eq', value: 'purchased' }],
        aggregate: {
          groupBy: 'month',
          dateField: 'purchasedAt',
          metric: 'sum',
        },
      });

      expect(result.found).toBe(true);
      expect(result.aggregate).toBeDefined();
      expect(result.aggregate.groupBy).toBe('month');
      expect(result.aggregate.overallTotal).toBe(12500);
      expect(result.aggregate.groups).toHaveLength(2);
      expect(result.aggregate.groups[0].key).toBe('2026-09');
      expect(result.aggregate.groups[0].value).toBe(8000);
      expect(result.aggregate.groups[1].key).toBe('2026-10');
      expect(result.aggregate.groups[1].value).toBe(4500);
    });
  });

  describe('getBalances', () => {
    it('partitions accounts into enteredAccounts and missingAccounts for target day', async () => {
      const bdoId = new Types.ObjectId('6adf58efb1a87dfd54b8d3d1');
      const gcashId = new Types.ObjectId('6adf58efb1a87dfd54b8d3d2');
      const bpiId = new Types.ObjectId('6adf58efb1a87dfd54b8d3d3');

      mockAccountEntriesService.findAll.mockResolvedValue([
        { _id: bdoId, name: 'BDO Debit', type: 'cash' },
        { _id: gcashId, name: 'GCash', type: 'cash' },
        { _id: bpiId, name: 'BPI Savings', type: 'savings' },
      ]);

      mockEntryRecordsService.findByDate.mockResolvedValue([
        { accountEntryId: bdoId, day: '2026-10-31', balance: 35000 },
      ]);

      const result = await readTool.getBalances(userId, undefined, '2026-10-31');

      expect(result.dailyStatus).toBeDefined();
      expect(result.dailyStatus.day).toBe('2026-10-31');
      expect(result.dailyStatus.totalAccounts).toBe(3);
      expect(result.dailyStatus.enteredCount).toBe(1);
      expect(result.dailyStatus.missingCount).toBe(2);
      expect(result.dailyStatus.allEntered).toBe(false);
      expect(result.dailyStatus.noneEntered).toBe(false);

      expect(result.dailyStatus.enteredAccounts).toEqual([
        { id: String(bdoId), name: 'BDO Debit', type: 'cash', balance: 35000 },
      ]);
      expect(result.dailyStatus.missingAccounts).toEqual([
        { id: String(gcashId), name: 'GCash', type: 'cash' },
        { id: String(bpiId), name: 'BPI Savings', type: 'savings' },
      ]);
    });

    it('flags allEntered as true when all active accounts have records', async () => {
      const bdoId = new Types.ObjectId('6adf58efb1a87dfd54b8d3d1');

      mockAccountEntriesService.findAll.mockResolvedValue([
        { _id: bdoId, name: 'BDO Debit', type: 'cash' },
      ]);

      mockEntryRecordsService.findByDate.mockResolvedValue([
        { accountEntryId: bdoId, day: '2026-10-31', balance: 35000 },
      ]);

      const result = await readTool.getBalances(userId, undefined, '2026-10-31');

      expect(result.dailyStatus.allEntered).toBe(true);
      expect(result.dailyStatus.noneEntered).toBe(false);
      expect(result.dailyStatus.enteredCount).toBe(1);
      expect(result.dailyStatus.missingCount).toBe(0);
    });

    it('flags noneEntered as true when no accounts have records for the day', async () => {
      const bdoId = new Types.ObjectId('6adf58efb1a87dfd54b8d3d1');

      mockAccountEntriesService.findAll.mockResolvedValue([
        { _id: bdoId, name: 'BDO Debit', type: 'cash' },
      ]);

      mockEntryRecordsService.findByDate.mockResolvedValue([]);

      const result = await readTool.getBalances(userId, undefined, '2026-10-31');

      expect(result.dailyStatus.allEntered).toBe(false);
      expect(result.dailyStatus.noneEntered).toBe(true);
      expect(result.dailyStatus.enteredCount).toBe(0);
      expect(result.dailyStatus.missingCount).toBe(1);
    });

    it('fetches matchingAccountLatestRecord when accountName is queried', async () => {
      const gcreditId = new Types.ObjectId('6adf58efb1a87dfd54b8d3d9');

      mockAccountEntriesService.findAll.mockResolvedValue([
        { _id: gcreditId, name: 'GCredit', type: 'credit' },
      ]);

      mockEntryRecordsService.findByDate.mockResolvedValue([]);
      mockEntryRecordsService.findLatestByAccount = jest.fn().mockResolvedValue({
        accountEntryId: gcreditId,
        day: '2026-11-15',
        balance: 5000,
      });

      const result = await readTool.getBalances(userId, 'GCredit', '2026-11-22');

      expect(result.matchingAccount).toBeDefined();
      expect(result.matchingAccount.name).toBe('GCredit');
      expect(result.matchingAccountLatestRecord).toEqual({
        accountEntryId: String(gcreditId),
        day: '2026-11-15',
        balance: 5000,
      });
      expect(mockEntryRecordsService.findLatestByAccount).toHaveBeenCalledWith(userId, gcreditId);
    });

    it('groups latest entries by date across different accounts when dates differ', async () => {
      const bdoId = new Types.ObjectId('6adf58efb1a87dfd54b8d3d1');
      const gcreditId = new Types.ObjectId('6adf58efb1a87dfd54b8d3d9');

      mockAccountEntriesService.findAll.mockResolvedValue([
        { _id: bdoId, name: 'BDO', type: 'cash' },
        { _id: gcreditId, name: 'GCredit', type: 'credit' },
      ]);

      mockEntryRecordsService.findByDate.mockResolvedValue([]);
      mockEntryRecordsService.findLatestByAccount = jest.fn().mockImplementation((_, accId) => {
        if (String(accId) === String(bdoId)) {
          return Promise.resolve({ accountEntryId: bdoId, day: '2026-11-18', balance: 40000 });
        }
        if (String(accId) === String(gcreditId)) {
          return Promise.resolve({ accountEntryId: gcreditId, day: '2026-11-15', balance: 5000 });
        }
        return Promise.resolve(null);
      });

      const result = await readTool.getBalances(userId, undefined, '2026-11-22');

      expect(result.latestEntriesByDate).toBeDefined();
      expect(result.latestEntriesByDate['2026-11-18']).toEqual([
        { id: String(bdoId), name: 'BDO', type: 'cash', balance: 40000, day: '2026-11-18' },
      ]);
      expect(result.latestEntriesByDate['2026-11-15']).toEqual([
        { id: String(gcreditId), name: 'GCredit', type: 'credit', balance: 5000, day: '2026-11-15' },
      ]);
      expect(result.latestAccountBalances).toEqual([
        { id: String(bdoId), name: 'BDO', type: 'cash', lastAmount: 40000, day: '2026-11-18' },
        { id: String(gcreditId), name: 'GCredit', type: 'credit', lastAmount: 5000, day: '2026-11-15' },
      ]);
    });
  });

  describe('listWishlistContexts', () => {
    it('returns all wishlist contexts and count', async () => {
      mockWishlistService.findAllContexts.mockResolvedValue([
        { _id: new Types.ObjectId(), name: 'Local LLM Workspace', description: 'AI PC build' },
        { _id: new Types.ObjectId(), name: 'Qatar Trip', description: 'Vacation budget' },
      ]);

      const result = await readTool.listWishlistContexts(userId);
      expect(result.count).toBe(2);
      expect(result.contexts).toHaveLength(2);
      expect(result.contexts[0].name).toBe('Local LLM Workspace');
    });

    it('filters wishlist contexts by searchName and respects limit', async () => {
      mockWishlistService.findAllContexts.mockResolvedValue([
        { _id: new Types.ObjectId(), name: 'Local LLM Workspace', description: 'AI PC build' },
        { _id: new Types.ObjectId(), name: 'Qatar Trip', description: 'Vacation budget' },
      ]);

      const result = await readTool.listWishlistContexts(userId, { searchName: 'Qatar', limit: 1 });
      expect(result.count).toBe(1);
      expect(result.contexts[0].name).toBe('Qatar Trip');
    });
  });

  describe('getDailyEntryStatus', () => {
    it('returns entered and missing accounts for target date', async () => {
      const bdoId = new Types.ObjectId('6adf58efb1a87dfd54b8d3d1');
      const gcreditId = new Types.ObjectId('6adf58efb1a87dfd54b8d3d9');

      mockAccountEntriesService.findAll.mockResolvedValue([
        { _id: bdoId, name: 'BDO', type: 'cash' },
        { _id: gcreditId, name: 'GCredit', type: 'credit' },
      ]);
      mockEntryRecordsService.findByDate.mockResolvedValue([
        { accountEntryId: bdoId, day: '2026-10-31', balance: 40000 },
      ]);

      const result = await readTool.getDailyEntryStatus(userId, '2026-10-31');

      expect(result.day).toBe('2026-10-31');
      expect(result.totalAccounts).toBe(2);
      expect(result.enteredCount).toBe(1);
      expect(result.missingCount).toBe(1);
      expect(result.enteredAccounts).toEqual([
        { id: String(bdoId), name: 'BDO', type: 'cash', balance: 40000 },
      ]);
      expect(result.missingAccounts).toEqual([
        { id: String(gcreditId), name: 'GCredit', type: 'credit' },
      ]);
    });
  });
});
