import { getWrappedServiceTools } from './wrapped-services.tools';
import { ReadTool } from './read.tool';
import { ProductSearchService } from './product-search.service';

describe('WrappedServiceTools', () => {
  it('should return wrapped tool definitions for all functions', () => {
    const mockReadTool = {} as ReadTool;
    const mockProductSearch = {} as ProductSearchService;

    const tools = getWrappedServiceTools({
      readTool: mockReadTool,
      productSearchService: mockProductSearch,
    });

    expect(tools.length).toBeGreaterThan(30);
    expect(tools.some(t => t.name === 'get_balances')).toBe(true);
    expect(tools.some(t => t.name === 'get_daily_entry_status')).toBe(true);
    expect(tools.some(t => t.name === 'search_products')).toBe(false);
    expect(tools.some(t => t.name === 'get_balance_series')).toBe(false);
    expect(tools.some(t => t.name === 'find_products')).toBe(true);
    expect(tools.some(t => t.name === 'aggregate_wishlist')).toBe(true);
    expect(tools.some(t => t.name === 'get_safe_spending_range')).toBe(true);
    expect(tools.some(t => t.name === 'propose_wishlist_purchase')).toBe(true);
    expect(tools.some(t => t.name === 'propose_wishlist_delete')).toBe(true);
    expect(tools.some(t => t.name === 'price_lookup')).toBe(true);
    expect(tools.some(t => t.name === 'resolve_date_phrase')).toBe(true);
    expect(tools.some(t => t.name === 'evaluate_basket_affordability')).toBe(true);
    expect(tools.some(t => t.name === 'propose_reminder')).toBe(true);
  });

  it('should invoke get_balances tool successfully with valid userId in config and pass accountName and date', async () => {
    const mockReadTool = {
      getBalances: jest.fn().mockResolvedValue({
        summary: { total: 1000 },
        matchingAccount: { name: 'Checking' },
        matchingAccountLatestRecord: { balance: 1000 },
        latestAccountBalances: [],
        unrecordedAccounts: [],
        accountCount: 1,
      }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const getBalancesTool = tools.find((t) => t.name === 'get_balances')!;

    const res = await getBalancesTool.invoke(
      { accountName: 'Checking', date: '2026-10-31' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getBalances).toHaveBeenCalled();
    expect(res).toEqual({
      summary: { total: 1000 },
      matchingAccount: { name: 'Checking' },
      matchingAccountLatestRecord: { balance: 1000 },
      latestAccountBalances: [],
      unrecordedAccounts: [],
      accountCount: 1,
    });
  });



  it('should invoke list_expenses tool successfully and pass filtering parameters to readTool.getExpenses', async () => {
    const mockReadTool = {
      getExpenses: jest.fn().mockResolvedValue({ found: true, matched: [] }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const listExpensesTool = tools.find((t) => t.name === 'list_expenses')!;

    const res = await listExpensesTool.invoke(
      {
        searchName: 'rent',
        month: 12,
        dueFrom: '2026-12-01',
        dueTo: '2026-12-31',
        order: 'asc',
        limit: 5,
      },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getExpenses).toHaveBeenCalledWith(
      expect.any(Object),
      'rent',
      { month: 12, dueFrom: '2026-12-01', dueTo: '2026-12-31', order: 'asc', limit: 5 }
    );
    expect(res).toEqual({ found: true, matched: [] });
  });

  it('should invoke get_record_logs tool successfully and pass query parameters to readTool.getRecordLogs', async () => {
    const mockReadTool = {
      getRecordLogs: jest.fn().mockResolvedValue({ count: 1, logs: [{ name: 'Test Log' }] }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const getRecordLogsTool = tools.find((t) => t.name === 'get_record_logs')!;

    const res = await getRecordLogsTool.invoke(
      {
        search: 'expense',
        limit: 10,
      },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getRecordLogs).toHaveBeenCalledWith(
      expect.any(Object),
      { search: 'expense', limit: 10 }
    );
    expect(res).toEqual({ count: 1, logs: [{ name: 'Test Log' }] });
  });

  it('should invoke get_profile tool successfully and pass userId to readTool.getProfile', async () => {
    const mockReadTool = {
      getProfile: jest.fn().mockResolvedValue({ displayName: 'Test User', baseSalary: 50000 }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const getProfileTool = tools.find((t) => t.name === 'get_profile')!;

    const res = await getProfileTool.invoke(
      {},
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getProfile).toHaveBeenCalledWith(expect.any(Object));
    expect(res).toEqual({ displayName: 'Test User', baseSalary: 50000 });
  });

  it('should invoke get_allowance tool successfully and pass userId and date to readTool.getAllowance', async () => {
    const mockReadTool = {
      getAllowance: jest.fn().mockResolvedValue({ allowance: 1200, day: '2026-10-31' }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const getAllowanceTool = tools.find((t) => t.name === 'get_allowance')!;

    const res = await getAllowanceTool.invoke(
      { date: '2026-10-31' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getAllowance).toHaveBeenCalledWith(expect.any(Object), '2026-10-31');
    expect(res).toEqual({ allowance: 1200, day: '2026-10-31' });
  });

  it('should invoke list_reminders tool successfully and pass filtering parameters to readTool.listReminders', async () => {
    const mockReadTool = {
      listReminders: jest.fn().mockResolvedValue({ count: 1, reminders: [{ title: 'Payback' }] }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const listRemindersTool = tools.find((t) => t.name === 'list_reminders')!;

    const res = await listRemindersTool.invoke(
      {
        status: 'pending',
        dueOnOrBefore: '2026-12-31',
        search: 'payback',
        limit: 10,
      },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.listReminders).toHaveBeenCalledWith(
      expect.any(Object),
      { status: 'pending', dueOnOrBefore: '2026-12-31', search: 'payback', limit: 10 }
    );
    expect(res).toEqual({ count: 1, reminders: [{ title: 'Payback' }] });
  });

  it('should invoke list_memories tool successfully and pass filtering parameters to readTool.listMemories', async () => {
    const mockReadTool = {
      listMemories: jest.fn().mockResolvedValue({ count: 1, memories: [{ content: 'User prefers coffee in the morning' }] }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const listMemoriesTool = tools.find((t) => t.name === 'list_memories')!;

    const res = await listMemoriesTool.invoke(
      {
        search: 'coffee',
        limit: 5,
      },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.listMemories).toHaveBeenCalledWith(
      expect.any(Object),
      { search: 'coffee', limit: 5 }
    );
    expect(res).toEqual({ count: 1, memories: [{ content: 'User prefers coffee in the morning' }] });
  });

  it('should invoke get_daily_metrics tool successfully and pass limit to readTool.getDailyMetrics', async () => {
    const mockReadTool = {
      getDailyMetrics: jest.fn().mockResolvedValue({ count: 1, metrics: [{ day: '2026-12-07', totalFund: 100000 }] }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const getDailyMetricsTool = tools.find((t) => t.name === 'get_daily_metrics')!;

    const res = await getDailyMetricsTool.invoke(
      { limit: 30 },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getDailyMetrics).toHaveBeenCalledWith(
      expect.any(Object),
      30
    );
    expect(res).toEqual({ count: 1, metrics: [{ day: '2026-12-07', totalFund: 100000 }] });
  });



  it('should invoke resolve_date_phrase tool successfully and resolve natural language dates', async () => {
    const mockReadTool = {
      getProfile: jest.fn().mockResolvedValue({ today: '2026-12-07' }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const resolveDatePhraseTool = tools.find((t) => t.name === 'resolve_date_phrase')!;

    const res = await resolveDatePhraseTool.invoke(
      { phrase: 'tomorrow' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getProfile).toHaveBeenCalledWith(expect.any(Object));
    expect(res).toEqual({ ok: true, data: { ok: true, date: '2026-12-08' } });
  });

  it('should invoke price_lookup tool successfully when priceLookupService is available', async () => {
    const mockReadTool = {} as ReadTool;
    const mockPriceLookup = {
      priceLookup: jest.fn().mockResolvedValue({ ok: true, data: { min: 17500, max: 19000, median: 18500, currency: 'PHP', offerCount: 3 } }),
    } as unknown as any;

    const tools = getWrappedServiceTools({ readTool: mockReadTool, priceLookupService: mockPriceLookup });
    const priceLookupTool = tools.find((t) => t.name === 'price_lookup')!;

    const res = await priceLookupTool.invoke({ item: 'RTX 4060', condition: 'new', region: 'PH' });
    expect(mockPriceLookup.priceLookup).toHaveBeenCalledWith('RTX 4060', { condition: 'new', region: 'PH' });
    expect(res).toEqual({ ok: true, data: { min: 17500, max: 19000, median: 18500, currency: 'PHP', offerCount: 3 } });
  });

  it('should invoke expense_calendar tool successfully and compute expense events in range', async () => {
    const mockReadTool = {
      getExpenses: jest.fn().mockResolvedValue({
        matched: [
          { name: 'Rent', amount: 15000, dayOfMonth: 1, months: [] },
          { name: 'Internet', amount: 2000, dayOfMonth: 15, months: [] },
        ],
      }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const expenseCalendarTool = tools.find((t) => t.name === 'expense_calendar')!;

    const res = await expenseCalendarTool.invoke(
      { from: '2026-11-01', to: '2026-11-30' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getExpenses).toHaveBeenCalledWith(expect.any(Object));
    expect(res).toEqual({
      ok: true,
      data: {
        calendar: [
          { date: '2026-11-01', name: 'Rent', amount: 15000 },
          { date: '2026-11-15', name: 'Internet', amount: 2000 },
        ],
        totalDue: 17000,
      },
    });
  });

  it('should invoke get_paydays tool successfully using profile salary days', async () => {
    const mockReadTool = {
      getProfile: jest.fn().mockResolvedValue({ salaryDay1: 10, salaryDay2: 25 }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const getPaydaysTool = tools.find((t) => t.name === 'get_paydays')!;

    const res = await getPaydaysTool.invoke(
      { from: '2026-02-01', to: '2026-02-28' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getProfile).toHaveBeenCalledWith(expect.any(Object));
    expect(res).toEqual({
      ok: true,
      data: [
        { date: '2026-02-10' },
        { date: '2026-02-25' },
      ],
    });
  });

  it('should invoke spending_pattern tool successfully and analyze spending pattern', async () => {
    const mockReadTool = {
      getExpenses: jest.fn().mockResolvedValue({ matched: [{ name: 'Food', amount: 500 }] }),
      getRecordLogs: jest.fn().mockResolvedValue({ logs: [{ name: 'Coffee', amount: 150, date: '2026-12-04' }] }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const spendingPatternTool = tools.find((t) => t.name === 'spending_pattern')!;

    const res = await spendingPatternTool.invoke(
      { days: 30, groupBy: 'dayOfWeek' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getExpenses).toHaveBeenCalledWith(expect.any(Object));
    expect(mockReadTool.getRecordLogs).toHaveBeenCalledWith(expect.any(Object), { limit: 30 });
    expect((res as any).ok).toBe(true);
    expect((res as any).data.totalSpent).toBe(650);
    expect((res as any).data.peak).toBe('Friday');
  });

  it('should invoke estimate_burn_rate tool successfully and calculate burn rate', async () => {
    const mockReadTool = {
      getDailyMetrics: jest.fn().mockResolvedValue({
        metrics: [
          { day: '2026-11-01', spentAmount: 100 },
          { day: '2026-11-02', spentAmount: 200 },
        ],
      }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const estimateBurnRateTool = tools.find((t) => t.name === 'estimate_burn_rate')!;

    const res = await estimateBurnRateTool.invoke(
      { days: 30 },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getDailyMetrics).toHaveBeenCalledWith(expect.any(Object), 30);
    expect((res as any).ok).toBe(true);
    expect((res as any).data.averageBurnRate).toBe(150);
  });

  it('should invoke cashflow_projection tool successfully and pass extraInflows, livingPerDay, and includeSavingsSetAside', async () => {
    const mockReadTool = {
      getBalances: jest.fn().mockResolvedValue({ summary: { actualCash: 20000 } }),
      getProfile: jest.fn().mockResolvedValue({ baseSalary: 40000, salaryDay1: 15, salaryDay2: 30, savingsSetAside: 3000 }),
      getExpenses: jest.fn().mockResolvedValue({ matched: [] }),
      getDailyMetrics: jest.fn().mockResolvedValue({ metrics: [] }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const cashflowProjectionTool = tools.find((t) => t.name === 'cashflow_projection')!;

    const res = await cashflowProjectionTool.invoke(
      {
        from: '2026-12-01',
        to: '2026-12-10',
        extraInflows: [{ date: '2026-12-05', amount: 10000, label: 'Freelance' }],
        livingPerDay: 400,
        includeSavingsSetAside: true,
      },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getBalances).toHaveBeenCalled();
    expect(mockReadTool.getProfile).toHaveBeenCalled();
    expect(mockReadTool.getExpenses).toHaveBeenCalled();
    expect((res as any).ok).toBe(true);
    expect((res as any).data.series.length).toBe(10);
    const day5 = (res as any).data.series.find((s: any) => s.date === '2026-12-05');
    expect(day5.inflow).toBe(10000);
    expect(day5.note).toContain('Freelance');
  });

  it('should invoke evaluate_basket_affordability tool successfully and evaluate basket cost and cashflow verdict', async () => {
    const mockReadTool = {
      getBalances: jest.fn().mockResolvedValue({ summary: { actualCash: 80000 } }),
      getProfile: jest.fn().mockResolvedValue({ today: '2026-11-15' }),
      getDailyMetrics: jest.fn().mockResolvedValue({ metrics: [{ day: '2026-11-01', actualCash: 80000 }] }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const evaluateBasketAffordabilityTool = tools.find((t) => t.name === 'evaluate_basket_affordability')!;

    const res = await evaluateBasketAffordabilityTool.invoke(
      {
        items: [
          { name: 'GPU', amount: 35000 },
          { name: 'RAM', amount: 5000 },
        ],
      },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getBalances).toHaveBeenCalledWith(expect.any(Object));
    expect(mockReadTool.getDailyMetrics).toHaveBeenCalledWith(expect.any(Object), 84);
    expect((res as any).ok).toBe(true);
    expect((res as any).data.totalCost).toBe(40000);
    expect((res as any).data.verdict).toBeDefined();
    expect((res as any).data.series).toBeDefined();
  });

  it('should invoke compare_scenarios tool successfully and compare scenarios side by side with recommendation', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const compareScenariosTool = tools.find((t) => t.name === 'compare_scenarios')!;

    const res = await compareScenariosTool.invoke({
      scenarios: [
        { label: 'Buy all now', amounts: [40000], deadline: '2026-12-31' },
        { label: 'Phase by priority', amounts: [20000, 20000], deadline: '2027-06-30' },
      ],
    });

    expect((res as any).ok).toBe(true);
    expect((res as any).data.scenarios.length).toBe(2);
    expect((res as any).data.scenarios[0].label).toBe('Buy all now');
    expect((res as any).data.scenarios[0].verdict).toBeDefined();
    expect((res as any).data.recommendation).toBeDefined();
  });

  it('should invoke fx_rate tool successfully and return exchange rate', async () => {
    const mockReadTool = {} as ReadTool;
    const mockResearchTools = {
      fxRate: jest.fn().mockResolvedValue({ ok: true, data: { from: 'USD', to: 'PHP', rate: 56.5 } }),
    } as unknown as any;

    const tools = getWrappedServiceTools({ readTool: mockReadTool, researchTools: mockResearchTools });
    const fxRateTool = tools.find((t) => t.name === 'fx_rate')!;

    const res = await fxRateTool.invoke({ from: 'USD', to: 'PHP' });

    expect(mockResearchTools.fxRate).toHaveBeenCalledWith('USD', 'PHP');
    expect(res).toEqual({ ok: true, data: { from: 'USD', to: 'PHP', rate: 56.5 } });
  });

  it('should invoke propose_wishlist_batch tool successfully and return proposal payload', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const proposeWishlistBatchTool = tools.find((t) => t.name === 'propose_wishlist_batch')!;

    const res = await proposeWishlistBatchTool.invoke({
      contextName: 'AI Workspace PC',
      items: [
        { name: 'RTX 4060', amount: 18500, priority: 'high' },
      ],
    });

    expect(res).toEqual({
      intent: 'manage_wishlist_batch',
      slots: {
        contextName: 'AI Workspace PC',
        items: [
          { name: 'RTX 4060', amount: 18500, priority: 'high' },
        ],
      },
    });
  });

  it('should invoke propose_wishlist_update tool successfully and return proposal payload', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const proposeWishlistUpdateTool = tools.find((t) => t.name === 'propose_wishlist_update')!;

    const res = await proposeWishlistUpdateTool.invoke({
      targetName: 'Sony Headphones',
      amount: 14000,
      action: 'update',
    });

    expect(res).toEqual({
      intent: 'manage_wishlist',
      slots: {
        updateWishlist: {
          targetName: 'Sony Headphones',
          amount: 14000,
          action: 'update',
        },
      },
    });
  });

  it('should invoke propose_wishlist_swap tool successfully and return proposal payload', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const proposeWishlistSwapTool = tools.find((t) => t.name === 'propose_wishlist_swap')!;

    const res = await proposeWishlistSwapTool.invoke({
      item1Name: 'Sony Headphones',
      item2Name: 'Nike Shoes',
    });

    expect(res).toEqual({
      intent: 'swap_wishlist_priority',
      slots: {
        swapWishlist: {
          item1Name: 'Sony Headphones',
          item2Name: 'Nike Shoes',
        },
      },
    });
  });

  it('should invoke propose_reminder tool successfully and return proposal payload', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const proposeReminderTool = tools.find((t) => t.name === 'propose_reminder')!;

    const res = await proposeReminderTool.invoke({
      message: 'Pay rent',
      dueAt: '2026-12-15',
    });

    expect(res).toEqual({
      intent: 'manage_reminder',
      slots: {
        message: 'Pay rent',
        dueAt: '2026-12-15',
      },
    });
  });

  it('should invoke propose_memory tool successfully and return proposal payload', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const proposeMemoryTool = tools.find((t) => t.name === 'propose_memory')!;

    const res = await proposeMemoryTool.invoke({
      content: 'Answer concisely in bullet points',
      category: 'style',
    });

    expect(res).toEqual({
      intent: 'manage_memory',
      slots: {
        content: 'Answer concisely in bullet points',
        category: 'style',
      },
    });
  });

  it('should invoke get_daily_entry_status tool successfully', async () => {
    const mockReadTool = {
      getDailyEntryStatus: jest.fn().mockResolvedValue({ day: '2026-10-31', totalAccounts: 2 }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const getDailyEntryStatusTool = tools.find((t) => t.name === 'get_daily_entry_status')!;

    const res = await getDailyEntryStatusTool.invoke(
      { date: '2026-10-31' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getDailyEntryStatus).toHaveBeenCalled();
    expect(res).toEqual({ day: '2026-10-31', totalAccounts: 2 });
  });

  it('should invoke aggregate_wishlist tool successfully', async () => {
    const mockReadTool = {
      queryWishlist: jest.fn().mockResolvedValue({ totalMatched: 5, aggregate: { total: 50000 } }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const aggregateWishlistTool = tools.find((t) => t.name === 'aggregate_wishlist')!;

    const res = await aggregateWishlistTool.invoke(
      { contextName: 'Qatar Trip' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.queryWishlist).toHaveBeenCalled();
    expect(res).toBeDefined();
  });

  it('should invoke propose_wishlist_purchase tool successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const proposeWishlistPurchaseTool = tools.find((t) => t.name === 'propose_wishlist_purchase')!;

    const res = await proposeWishlistPurchaseTool.invoke({ targetName: 'Sony Headphones' });
    expect(res).toEqual({
      intent: 'manage_wishlist',
      slots: {
        updateWishlist: {
          targetName: 'Sony Headphones',
          action: 'purchase',
          status: 'purchased',
        },
      },
    });
  });

  it('should invoke propose_wishlist_delete tool successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const proposeWishlistDeleteTool = tools.find((t) => t.name === 'propose_wishlist_delete')!;

    const res = await proposeWishlistDeleteTool.invoke({ targetName: 'Sony Headphones' });
    expect(res).toEqual({
      intent: 'manage_wishlist',
      slots: {
        updateWishlist: {
          targetName: 'Sony Headphones',
          action: 'delete',
        },
      },
    });
  });

  it('should invoke propose_wishlist_create tool successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const proposeWishlistCreateTool = tools.find((t) => t.name === 'propose_wishlist_create')!;

    const res = await proposeWishlistCreateTool.invoke({ items: [{ name: 'Monitor', amount: 12000 }] });
    expect(res).toEqual({
      intent: 'manage_wishlist',
      slots: {
        wishlistItems: [{ name: 'Monitor', amount: 12000 }],
      },
    });
  });

  it('should invoke propose_forget_memory tool successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const proposeForgetMemoryTool = tools.find((t) => t.name === 'propose_forget_memory')!;

    const res = await proposeForgetMemoryTool.invoke({ key: 'preference' });
    expect(res).toEqual({
      intent: 'manage_memory',
      slots: {
        action: 'forget',
        key: 'preference',
        forgetAll: false,
      },
    });
  });

  it('should invoke propose_reminder_update, complete, and delete tools successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const tools = getWrappedServiceTools({ readTool: mockReadTool });

    const updateTool = tools.find((t) => t.name === 'propose_reminder_update')!;
    const completeTool = tools.find((t) => t.name === 'propose_reminder_complete')!;
    const deleteTool = tools.find((t) => t.name === 'propose_reminder_delete')!;

    const updateRes = await updateTool.invoke({ targetTitle: 'Water Plants' });
    expect(updateRes).toEqual({
      intent: 'manage_reminder',
      slots: {
        action: 'update',
        targetTitle: 'Water Plants',
      },
    });

    const completeRes = await completeTool.invoke({ targetTitle: 'Water Plants' });
    expect(completeRes).toEqual({
      intent: 'manage_reminder',
      slots: {
        action: 'complete',
        status: 'done',
        targetTitle: 'Water Plants',
      },
    });

    const deleteRes = await deleteTool.invoke({ targetTitle: 'Water Plants' });
    expect(deleteRes).toEqual({
      intent: 'manage_reminder',
      slots: {
        action: 'delete',
        targetTitle: 'Water Plants',
      },
    });
  });

  it('should invoke delete_expense tool successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const mockWriteTool = {
      deleteExpense: jest.fn().mockResolvedValue({ success: true, message: 'Deleted expense' }),
    } as any;
    const tools = getWrappedServiceTools({ readTool: mockReadTool, writeTool: mockWriteTool });
    const deleteExpenseTool = tools.find((t) => t.name === 'delete_expense')!;
    const res = await deleteExpenseTool.invoke(
      { targetName: 'Rent' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(mockWriteTool.deleteExpense).toHaveBeenCalled();
    expect(res).toEqual({ success: true, message: 'Deleted expense' });
  });

  it('should invoke delete_wishlist tool successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const mockWriteTool = {
      deleteWishlist: jest.fn().mockResolvedValue({ success: true, message: 'Deleted wishlist item' }),
    } as any;
    const tools = getWrappedServiceTools({ readTool: mockReadTool, writeTool: mockWriteTool });
    const deleteWishlistTool = tools.find((t) => t.name === 'delete_wishlist')!;
    const res = await deleteWishlistTool.invoke(
      { targetName: 'Sony Headphones' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(mockWriteTool.deleteWishlist).toHaveBeenCalled();
    expect(res).toEqual({ success: true, message: 'Deleted wishlist item' });
  });

  it('should invoke update_account_balance tool successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const mockWriteTool = {
      updateBalance: jest.fn().mockResolvedValue({ success: true, message: 'Updated balances' }),
    } as any;
    const tools = getWrappedServiceTools({ readTool: mockReadTool, writeTool: mockWriteTool });
    const updateBalanceTool = tools.find((t) => t.name === 'update_account_balance')!;
    const res = await updateBalanceTool.invoke(
      { accountName: 'BDO', amount: 45000 },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(mockWriteTool.updateBalance).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ accountName: 'BDO', amount: 45000 })
    );
    expect(res).toEqual({ success: true, message: 'Updated balances' });
  });

  it('should invoke mark_expenses_paid tool successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const mockWriteTool = {
      markExpensesPaid: jest.fn().mockResolvedValue({ success: true, message: 'Marked expense paid' }),
    } as any;
    const tools = getWrappedServiceTools({ readTool: mockReadTool, writeTool: mockWriteTool });
    const markExpensesPaidTool = tools.find((t) => t.name === 'mark_expenses_paid')!;
    const res = await markExpensesPaidTool.invoke(
      { items: [{ targetName: 'Meralco', date: '2026-12-08' }] },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(mockWriteTool.markExpensesPaid).toHaveBeenCalledWith(
      expect.any(Object),
      { items: [{ targetName: 'Meralco', date: '2026-12-08' }] }
    );
    expect(res).toEqual({ success: true, message: 'Marked expense paid' });
  });

  it('should invoke create_account_entry tool successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const mockWriteTool = {
      createAccountEntry: jest.fn().mockResolvedValue({ success: true, message: 'Account created successfully' }),
    } as any;
    const tools = getWrappedServiceTools({ readTool: mockReadTool, writeTool: mockWriteTool });
    const createAccountEntryTool = tools.find((t) => t.name === 'create_account_entry')!;
    const res = await createAccountEntryTool.invoke(
      { name: 'Maya Wallet', type: 'cash' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(mockWriteTool.createAccountEntry).toHaveBeenCalledWith(
      expect.any(Object),
      { name: 'Maya Wallet', type: 'cash', sortOrder: undefined }
    );
    expect(res).toEqual({ success: true, message: 'Account created successfully' });
  });

  it('should invoke create_account_entry_batch tool successfully', async () => {
    const mockReadTool = {} as ReadTool;
    const mockWriteTool = {
      createAccountEntryBatch: jest.fn().mockResolvedValue({ success: true, message: 'Accounts created successfully' }),
    } as any;
    const tools = getWrappedServiceTools({ readTool: mockReadTool, writeTool: mockWriteTool });
    const createAccountEntryBatchTool = tools.find((t) => t.name === 'create_account_entry_batch')!;
    const res = await createAccountEntryBatchTool.invoke(
      { entries: [{ name: 'Maya', type: 'cash' }] },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(mockWriteTool.createAccountEntryBatch).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ entries: [{ name: 'Maya', type: 'cash' }] })
    );
    expect(res).toEqual({ success: true, message: 'Accounts created successfully' });
  });

  it('should invoke update_base_salary tool successfully and update base salary', async () => {
    const mockReadTool = {} as ReadTool;
    const mockWriteTool = {
      updateSalary: jest.fn().mockResolvedValue({ success: true, message: 'Successfully updated your base salary to ₱50,000.00.' }),
    } as any;
    const tools = getWrappedServiceTools({ readTool: mockReadTool, writeTool: mockWriteTool });
    const updateBaseSalaryTool = tools.find((t) => t.name === 'update_base_salary')!;
    const res = await updateBaseSalaryTool.invoke(
      { baseSalary: 50000, isUnemployed: false },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(mockWriteTool.updateSalary).toHaveBeenCalledWith(
      expect.any(Object),
      { baseSalary: 50000, isUnemployed: false }
    );
    expect(res).toEqual({ success: true, message: 'Successfully updated your base salary to ₱50,000.00.' });
  });
});
