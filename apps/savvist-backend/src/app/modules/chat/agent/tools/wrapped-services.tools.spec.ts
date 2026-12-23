import { getWrappedServiceTools } from './wrapped-services.tools';
import { ProductSearchService } from './product-search.service';
import { Types } from 'mongoose';

describe('WrappedServiceTools', () => {
  it('should return wrapped tool definitions for all functions', () => {
    const mockProductSearch = {} as ProductSearchService;

    const tools = getWrappedServiceTools({
      productSearchService: mockProductSearch,
    } as any);

    expect(tools.length).toBeGreaterThan(20);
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

  it('should invoke propose_wishlist_purchase tool successfully', async () => {
    const tools = getWrappedServiceTools({} as any);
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
    const tools = getWrappedServiceTools({} as any);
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
    const tools = getWrappedServiceTools({} as any);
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
    const tools = getWrappedServiceTools({} as any);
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
    const tools = getWrappedServiceTools({} as any);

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

  it('should invoke reminder proposal tools successfully', async () => {
    const tools = getWrappedServiceTools({} as any);

    const reminderTool = tools.find((t) => t.name === 'propose_reminder')!;
    const rescheduleTool = tools.find((t) => t.name === 'propose_reminder_reschedule')!;
    const paymentTool = tools.find((t) => t.name === 'propose_reminder_payment')!;
    const noteTool = tools.find((t) => t.name === 'propose_reminder_note')!;

    const reminderRes = await reminderTool.invoke({ message: 'Pay John', dueAt: '2026-12-31', type: 'payable', amount: 500 });
    expect(reminderRes).toEqual({
      intent: 'manage_reminder',
      slots: {
        message: 'Pay John',
        dueAt: '2026-12-31',
        type: 'payable',
        amount: 500,
        counterparty: undefined,
        note: undefined,
      },
    });

    const rescheduleRes = await rescheduleTool.invoke({ targetTitle: 'Pay John', dueAt: '2027-01-15', note: 'Postponed' });
    expect(rescheduleRes).toEqual({
      intent: 'manage_reminder',
      slots: {
        action: 'reschedule',
        targetTitle: 'Pay John',
        dueAt: '2027-01-15',
        note: 'Postponed',
      },
    });

    const paymentRes = await paymentTool.invoke({ targetTitle: 'Pay John', amount: 200, date: '2026-12-30' });
    expect(paymentRes).toEqual({
      intent: 'manage_reminder',
      slots: {
        action: 'payment',
        targetTitle: 'Pay John',
        amount: 200,
        date: '2026-12-30',
      },
    });

    const noteRes = await noteTool.invoke({ targetTitle: 'Pay John', note: 'Called counterparty' });
    expect(noteRes).toEqual({
      intent: 'manage_reminder',
      slots: {
        action: 'note',
        targetTitle: 'Pay John',
        note: 'Called counterparty',
      },
    });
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

  it('should invoke delete_expense tool successfully', async () => {
    const mockExpensesService = {
      findAll: jest.fn().mockResolvedValue([{ _id: new Types.ObjectId(), name: 'Rent' }]),
      deleteOne: jest.fn().mockResolvedValue({ deletedCount: 1 }),
    } as any;
    const tools = getWrappedServiceTools({ expensesService: mockExpensesService } as any);
    const deleteExpenseTool = tools.find((t) => t.name === 'delete_expense')!;
    const res = await deleteExpenseTool.invoke(
      { targetName: 'Rent' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(res).toBeDefined();
  });

  it('should invoke delete_wishlist tool successfully', async () => {
    const mockWishlistService = {
      findAll: jest.fn().mockResolvedValue([{ _id: new Types.ObjectId(), name: 'Sony Headphones' }]),
      deleteOne: jest.fn().mockResolvedValue({ deletedCount: 1 }),
    } as any;
    const tools = getWrappedServiceTools({ wishlistService: mockWishlistService } as any);
    const deleteWishlistTool = tools.find((t) => t.name === 'delete_wishlist')!;
    const res = await deleteWishlistTool.invoke(
      { targetName: 'Sony Headphones' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(res).toBeDefined();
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

  it('should invoke mark_expenses_paid tool successfully', async () => {
    const mockExpensesService = {
      findAll: jest.fn().mockResolvedValue([{ _id: new Types.ObjectId(), name: 'Meralco' }]),
    } as any;
    const mockRecordLogsService = {
      create: jest.fn().mockResolvedValue({}),
      findAll: jest.fn().mockResolvedValue([]),
    } as any;
    const tools = getWrappedServiceTools({
      expensesService: mockExpensesService,
      recordLogsService: mockRecordLogsService,
    } as any);
    const markExpensesPaidTool = tools.find((t) => t.name === 'mark_expenses_paid')!;
    const res = await markExpensesPaidTool.invoke(
      { items: [{ targetName: 'Meralco', date: '2026-12-08' }] },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(res).toBeDefined();
  });

  it('should invoke create_account_entry tool successfully', async () => {
    const mockAccountEntriesService = {
      findAll: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Maya Wallet', type: 'cash' }),
    } as any;
    const tools = getWrappedServiceTools({ accountEntriesService: mockAccountEntriesService } as any);
    const createAccountEntryTool = tools.find((t) => t.name === 'create_account_entry')!;
    const res = await createAccountEntryTool.invoke(
      { name: 'Maya Wallet', type: 'cash' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(res).toBeDefined();
  });

  it('should invoke create_account_entry_batch tool successfully', async () => {
    const mockAccountEntriesService = {
      findAll: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Maya', type: 'cash' }),
    } as any;
    const tools = getWrappedServiceTools({ accountEntriesService: mockAccountEntriesService } as any);
    const createAccountEntryBatchTool = tools.find((t) => t.name === 'create_account_entry_batch')!;
    const res = await createAccountEntryBatchTool.invoke(
      { entries: [{ name: 'Maya', type: 'cash' }] },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );
    expect(res).toBeDefined();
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

  it('should invoke create_wishlist, create_wishlist_batch, update_wishlist, create_expense, and update_expense tools successfully', async () => {
    const mockWishlistService = {
      create: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Headset', amount: 3000, priority: 'normal' }),
      createBatch: jest.fn().mockResolvedValue({ context: { name: 'PC Build' }, items: [{ name: 'CPU', amount: 15000 }] }),
      findAll: jest.fn().mockResolvedValue([{ _id: new Types.ObjectId(), name: 'Headset', amount: 3000, priority: 'normal' }]),
      findOne: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Headset', amount: 3000, priority: 'normal' }),
      update: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Headset Updated', amount: 3500, priority: 'normal' }),
    } as any;

    const mockExpensesService = {
      createMany: jest.fn().mockResolvedValue([{ _id: new Types.ObjectId(), name: 'Internet', amount: 1500, dayOfMonth: 15 }]),
      findAll: jest.fn().mockResolvedValue([{ _id: new Types.ObjectId(), name: 'Internet', amount: 1500, dayOfMonth: 15 }]),
      findOne: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Internet', amount: 1500, dayOfMonth: 15 }),
      update: jest.fn().mockResolvedValue({ _id: new Types.ObjectId(), name: 'Internet', amount: 1600, dayOfMonth: 15 }),
    } as any;

    const tools = getWrappedServiceTools({
      wishlistService: mockWishlistService,
      expensesService: mockExpensesService,
    } as any);

    const createWishlist = tools.find((t) => t.name === 'create_wishlist')!;
    const createWishlistBatch = tools.find((t) => t.name === 'create_wishlist_batch')!;
    const updateWishlist = tools.find((t) => t.name === 'update_wishlist')!;
    const createExpense = tools.find((t) => t.name === 'create_expense')!;
    const updateExpense = tools.find((t) => t.name === 'update_expense')!;

    const config = { configurable: { userId: '507f1f77bcf86cd799439011' } };

    expect(await createWishlist.invoke({ items: [{ name: 'Headset', amount: 3000 }] }, config)).toBeDefined();
    expect(await createWishlistBatch.invoke({ contextName: 'PC Build', items: [{ name: 'CPU', amount: 15000 }] }, config)).toBeDefined();
    expect(await updateWishlist.invoke({ targetName: 'Headset', amount: 3500 }, config)).toBeDefined();
    expect(await createExpense.invoke({ expenses: [{ name: 'Internet', amount: 1500, dayOfMonth: 15 }] }, config)).toBeDefined();
    expect(await updateExpense.invoke({ targetName: 'Internet', amount: 1600 }, config)).toBeDefined();
  });
});
