import { getWrappedServiceTools } from './wrapped-services.tools';
import { ProductSearchService } from './product-search.service';
import { translateToolName } from '../observability/tool-name-translator';
import { Types } from 'mongoose';

describe('WrappedServiceTools', () => {
  it('should return wrapped tool definitions for all functions', () => {
    const mockProductSearch = {} as ProductSearchService;

    const tools = getWrappedServiceTools({
      productSearchService: mockProductSearch,
    } as any);

    expect(tools.length).toBeGreaterThan(20);
    expect(tools.some(t => t.name === 'get_balances')).toBe(true);
    expect(tools.some(t => t.name === 'get_daily_entry_status')).toBe(false);
    expect(tools.some(t => t.name === 'estimate_burn_rate')).toBe(false);
    expect(tools.some(t => t.name === 'spending_pattern')).toBe(false);
    expect(tools.some(t => t.name === 'find_products')).toBe(false);
    expect(tools.some(t => t.name === 'price_lookup')).toBe(false);
    expect(tools.some(t => t.name === 'web_search')).toBe(false);
    expect(tools.some(t => t.name === 'web_fetch')).toBe(false);
    expect(tools.some(t => t.name === 'check_build_completeness')).toBe(false);

    expect(tools.some(t => t.name === 'analyze_spending')).toBe(true);
    expect(tools.some(t => t.name === 'research_product')).toBe(true);
    expect(tools.some(t => t.name === 'aggregate_wishlist')).toBe(true);
    expect(tools.some(t => t.name === 'get_safe_spending_range')).toBe(true);
    expect(tools.some(t => t.name === 'create_wishlist')).toBe(true);
    expect(tools.some(t => t.name === 'manage_wishlist')).toBe(true);
    expect(tools.some(t => t.name === 'list_wishlist_contexts')).toBe(true);
    expect(tools.some(t => t.name === 'resolve_date_phrase')).toBe(true);
    expect(tools.some(t => t.name === 'evaluate_basket_affordability')).toBe(true);
    expect(tools.some(t => t.name === 'create_reminder')).toBe(true);
    expect(tools.some(t => t.name === 'manage_reminder')).toBe(true);
    expect(tools.some(t => t.name === 'manage_memory')).toBe(true);
    expect(tools.some(t => t.name === 'manage_expense')).toBe(true);
  });

  it('should invoke analyze_spending and research_product tools successfully', async () => {
    const mockDailyMetricsService = {
      findAll: jest.fn().mockResolvedValue([{ day: '2026-12-01', spentAmount: 500 }]),
    } as any;
    const mockExpensesService = {
      findAll: jest.fn().mockResolvedValue([{ name: 'Rent', amount: 10000, dayOfMonth: 1 }]),
    } as any;
    const mockRecordLogsService = {
      findAll: jest.fn().mockResolvedValue([]),
    } as any;
    const mockProductSearchService = {
      findProducts: jest.fn().mockResolvedValue([{ name: 'Keyboard', price: 2500 }]),
    } as any;

    const tools = getWrappedServiceTools({
      dailyMetricsService: mockDailyMetricsService,
      expensesService: mockExpensesService,
      recordLogsService: mockRecordLogsService,
      productSearchService: mockProductSearchService,
    } as any);

    const analyzeSpending = tools.find((t) => t.name === 'analyze_spending')!;
    const researchProduct = tools.find((t) => t.name === 'research_product')!;
    const config = { configurable: { userId: '507f1f77bcf86cd799439011' } };

    const burnRateRes = await analyzeSpending.invoke({ mode: 'burn_rate', days: 30 }, config);
    expect(burnRateRes).toBeDefined();

    const patternRes = await analyzeSpending.invoke({ mode: 'pattern', days: 30 }, config);
    expect(patternRes).toBeDefined();

    const searchRes = await researchProduct.invoke({ mode: 'search', query: 'Mechanical Keyboard' }, config);
    expect(searchRes).toBeDefined();
  });

  it('should invoke manage_wishlist tool successfully for purchase, delete, and swap actions', async () => {
    const mockWishlistService = {
      findAll: jest.fn().mockResolvedValue([
        { _id: new Types.ObjectId(), name: 'Sony Headphones', amount: 5000, priority: 'normal', status: 'pending' },
        { _id: new Types.ObjectId(), name: 'Keyboard', amount: 3000, priority: 'priority', status: 'pending' },
      ]),
      findOne: jest.fn().mockImplementation((userId, id) => Promise.resolve({ _id: id, name: 'Sony Headphones', amount: 5000, priority: 'normal', status: 'pending' })),
      purchase: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Sony Headphones', amount: 5000, status: 'purchased' }),
      remove: jest.fn().mockResolvedValue({ deleted: true }),
      updateType: jest.fn().mockResolvedValue({}),
    } as any;

    const mockRecordLogsService = {
      create: jest.fn().mockResolvedValue({}),
    } as any;

    const tools = getWrappedServiceTools({
      wishlistService: mockWishlistService,
      recordLogsService: mockRecordLogsService,
    } as any);

    const manageWishlistTool = tools.find((t) => t.name === 'manage_wishlist')!;
    const config = { configurable: { userId: '507f1f77bcf86cd799439011' } };

    const purchaseRes = await manageWishlistTool.invoke({ action: 'purchase', targetName: 'Sony Headphones' }, config);
    expect(purchaseRes).toBeDefined();

    const deleteRes = await manageWishlistTool.invoke({ action: 'delete', targetName: 'Sony Headphones' }, config);
    expect(deleteRes).toBeDefined();

    const swapRes = await manageWishlistTool.invoke({ action: 'swap', item1Name: 'Sony Headphones', item2Name: 'Keyboard' }, config);
    expect(swapRes).toBeDefined();
  });

  it('should invoke create_reminder, manage_reminder, and manage_memory tools successfully', async () => {
    const mockRemindersService = {
      create: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), description: 'Pay Rent', amount: 10000, type: 'payable' }),
      findOne: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), description: 'Pay Rent', amount: 10000, type: 'payable', status: 'pending', partialPayments: [] }),
      findAll: jest.fn().mockResolvedValue([{ _id: new Types.ObjectId(), description: 'Pay Rent', amount: 10000, type: 'payable', status: 'pending' }]),
      update: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), description: 'Pay Rent Updated', amount: 10500, type: 'payable' }),
      remove: jest.fn().mockResolvedValue({ deleted: true }),
    } as any;

    const mockAgentMemoriesService = {
      createMemory: jest.fn().mockResolvedValue({ key: 'pref', value: 'Saved preference' }),
      deleteMemory: jest.fn().mockResolvedValue({ deleted: { key: 'pref' } }),
    } as any;

    const tools = getWrappedServiceTools({
      remindersService: mockRemindersService,
      agentMemoriesService: mockAgentMemoriesService,
    } as any);

    const createReminder = tools.find((t) => t.name === 'create_reminder')!;
    const manageReminder = tools.find((t) => t.name === 'manage_reminder')!;
    const manageMemory = tools.find((t) => t.name === 'manage_memory')!;

    const config = { configurable: { userId: '507f1f77bcf86cd799439011' } };

    expect(await createReminder.invoke({ message: 'Pay Rent', dueAt: '2026-12-31', amount: 10000 }, config)).toBeDefined();
    expect(await manageReminder.invoke({ action: 'update', targetTitle: 'Pay Rent', amount: 10500 }, config)).toBeDefined();
    expect(await manageMemory.invoke({ action: 'save', content: 'Saved preference' }, config)).toBeDefined();
    expect(await manageMemory.invoke({ action: 'forget', key: 'pref' }, config)).toBeDefined();
  });

  it('should invoke list_reminders tool successfully with mocked remindersService', async () => {
    const mockRemindersService = {
      findAll: jest.fn().mockResolvedValue([
        {
          _id: new Types.ObjectId(),
          description: 'Lend money',
          amount: 1000,
          type: 'receivable',
          status: 'pending',
          remainingAmount: 1000,
          partialPayments: [],
          scheduledDates: [new Date('2026-12-31')],
          scheduledDate: new Date('2026-12-31'),
          notes: [],
        },
      ]),
    } as any;

    const tools = getWrappedServiceTools({ remindersService: mockRemindersService } as any);
    const listRemindersTool = tools.find((t) => t.name === 'list_reminders')!;
    const res = await listRemindersTool.invoke(
      { status: 'pending' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(res).toBeDefined();
    expect(res.count).toBe(1);
    expect(res.totalReceivableRemaining).toBe(1000);
  });

  it('should invoke manage_expense tool successfully for delete and mark_paid actions', async () => {
    const mockExpensesService = {
      findAll: jest.fn().mockResolvedValue([{ _id: new Types.ObjectId(), name: 'Rent' }]),
      findOne: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Rent', amount: 10000, dayOfMonth: 5 }),
      remove: jest.fn().mockResolvedValue({ deleted: true }),
      markAsPaid: jest.fn().mockResolvedValue({ paid: true }),
    } as any;
    const tools = getWrappedServiceTools({ expensesService: mockExpensesService } as any);
    const manageExpenseTool = tools.find((t) => t.name === 'manage_expense')!;
    const config = { configurable: { userId: '507f1f77bcf86cd799439011' } };

    const deleteRes = await manageExpenseTool.invoke(
      { action: 'delete', targetName: 'Rent' },
      config
    );
    expect(deleteRes).toBeDefined();

    const markPaidRes = await manageExpenseTool.invoke(
      { action: 'mark_paid', targetName: 'Rent', date: '2026-12-24' },
      config
    );
    expect(markPaidRes).toBeDefined();
  });

  it('should invoke update_account_balance tool successfully', async () => {
    const mockAccountEntriesService = {
      findAll: jest.fn().mockResolvedValue([{ _id: new Types.ObjectId(), name: 'BDO', type: 'cash' }]),
    } as any;
    const mockEntryRecordsService = {
      updateBalance: jest.fn().mockResolvedValue({ balance: 45000 }),
    } as any;
    const tools = getWrappedServiceTools({
      accountEntriesService: mockAccountEntriesService,
      entryRecordsService: mockEntryRecordsService,
    } as any);
    const updateBalanceTool = tools.find((t) => t.name === 'update_account_balance')!;
    const res = await updateBalanceTool.invoke(
      { accountName: 'BDO', amount: 45000 },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(res).toBeDefined();
  });

  it('should invoke create_account_entry tool successfully (single and batch)', async () => {
    const mockAccountEntriesService = {
      findAll: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Maya Wallet', type: 'cash' }),
    } as any;
    const tools = getWrappedServiceTools({ accountEntriesService: mockAccountEntriesService } as any);
    const createAccountEntryTool = tools.find((t) => t.name === 'create_account_entry')!;
    
    const resSingle = await createAccountEntryTool.invoke(
      { name: 'Maya Wallet', type: 'cash' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(resSingle).toBeDefined();

    const resBatch = await createAccountEntryTool.invoke(
      { entries: [{ name: 'Maya', type: 'cash' }] },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(resBatch).toBeDefined();
  });

  it('should invoke update_base_salary tool successfully and update base salary', async () => {
    const mockUsersService = {
      updateUser: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), baseSalary: 50000, isUnemployed: false }),
    } as any;
    const tools = getWrappedServiceTools({ usersService: mockUsersService } as any);
    const updateBaseSalaryTool = tools.find((t) => t.name === 'update_base_salary')!;
    const res = await updateBaseSalaryTool.invoke(
      { baseSalary: 50000, isUnemployed: false },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(res).toBeDefined();
  });

  it('should invoke create_wishlist (standalone and batch) and manage_wishlist tools successfully', async () => {
    const mockWishlistService = {
      create: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Headset', amount: 3000, priority: 'normal' }),
      createBatch: jest.fn().mockResolvedValue({ context: { name: 'PC Build' }, items: [{ name: 'CPU', amount: 15000 }] }),
      findAll: jest.fn().mockResolvedValue([{ _id: new Types.ObjectId(), name: 'Headset', amount: 3000, priority: 'normal' }]),
      findOne: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Headset', amount: 3000, priority: 'normal' }),
      update: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Headset Updated', amount: 3500, priority: 'normal' }),
    } as any;

    const tools = getWrappedServiceTools({
      wishlistService: mockWishlistService,
    } as any);

    const createWishlist = tools.find((t) => t.name === 'create_wishlist')!;
    const manageWishlist = tools.find((t) => t.name === 'manage_wishlist')!;

    const config = { configurable: { userId: '507f1f77bcf86cd799439011' } };

    expect(await createWishlist.invoke({ items: [{ name: 'Headset', amount: 3000 }] }, config)).toBeDefined();
    expect(await createWishlist.invoke({ contextName: 'PC Build', items: [{ name: 'CPU', amount: 15000 }] }, config)).toBeDefined();
    expect(await manageWishlist.invoke({ action: 'update', targetName: 'Headset', amount: 3500 }, config)).toBeDefined();
  });

  it('Task 5 Regression: tool-budget <= 35, unique names, translator coverage, and write guardrail registration', () => {
    const tools = getWrappedServiceTools({} as any);
    expect(tools.length).toBeLessThanOrEqual(35);

    const names = tools.map((t) => t.name);
    const uniqueNames = new Set(names);
    expect(uniqueNames.size).toBe(names.length);

    // Verify 100% tool-name-translator coverage (non-fallback)
    for (const name of names) {
      const translated = translateToolName(name);
      expect(translated).toBeDefined();
      expect(translated).not.toBe('');
      expect(translated.startsWith('Running ')).toBe(false);
    }

    // Verify all mutation/write tools are registered in WRITE_TOOLS allowlist
    const writeToolsSet = new Set([
      'update_account_balance',
      'create_account_entry',
      'create_expense',
      'manage_expense',
      'create_wishlist',
      'manage_wishlist',
      'create_reminder',
      'manage_reminder',
      'manage_memory',
      'update_base_salary',
    ]);

    const mutationTools = tools.filter(
      (t) =>
        t.name.startsWith('create_') ||
        t.name.startsWith('update_') ||
        t.name.startsWith('manage_')
    );

    for (const t of mutationTools) {
      expect(writeToolsSet.has(t.name)).toBe(true);
    }
  });
});
