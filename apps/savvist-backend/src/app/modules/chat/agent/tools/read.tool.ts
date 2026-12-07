/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { DashboardService } from '../../../dashboard/dashboard.service';
import { ExpensesService } from '../../../expenses/expenses.service';
import { WishlistService } from '../../../wishlist/wishlist.service';
import { RecordLogsService } from '../../../record-logs/record-logs.service';
import { UsersService } from '../../../users/users.service';
import { AccountEntriesService } from '../../../account-entries/account-entries.service';
import { EntryRecordsService } from '../../../entry-records/entry-records.service';
import { ObservabilityService } from '../observability/observability.service';
import { DailyMetricsService } from '../../../daily-metrics/daily-metrics.service';
import { applyQuery, Row } from '../../../wishlist/wishlist-query';
import { todayIn, isValidTimeZone } from '../graph/turn-context';
import { computeExpenseDueDateInfo, computeNextDueDate, computeDailyDelta } from './date-utils';
import { ToolDataSource, ExpenseRow, ExpenseDueQuery, filterAndSortExpensesByDueDate } from './data-tools';
import { JevClient } from '../intent/classifiers/jev.client';

const MAX_ITEMS = 10;
const TREND_DAYS = 30;

// Converts ObjectIds and Dates to plain strings so results are safe to checkpoint.
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);

@Injectable()
export class ReadTool implements ToolDataSource {
  private readonly logger = new Logger(ReadTool.name);

  constructor(
    private readonly dashboardService: DashboardService,
    private readonly expensesService: ExpensesService,
    private readonly wishlistService: WishlistService,
    private readonly recordLogsService: RecordLogsService,
    private readonly usersService: UsersService,
    private readonly accountEntriesService: AccountEntriesService,
    private readonly entryRecordsService: EntryRecordsService,
    private readonly dailyMetricsService: DailyMetricsService,
    private readonly jevClient?: JevClient,
    private readonly observability?: ObservabilityService,
  ) {}

  private async buildDailyStatus(userId: Types.ObjectId, accounts: any[], date?: string) {
    const user = await this.usersService.findById(userId).catch(() => null);
    const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
    const targetDay = date ?? todayIn(tz, new Date());

    const records = await this.entryRecordsService.findByDate(userId, targetDay);
    const recordsByAccountId = new Map<string, (typeof records)[0]>();
    for (const rec of records) {
      recordsByAccountId.set(String(rec.accountEntryId), rec);
    }

    const enteredAccounts: { id: string; name: string; type: string; balance: number }[] = [];
    const missingAccounts: { id: string; name: string; type: string }[] = [];

    for (const acc of accounts) {
      const accId = (acc as any)._id ? String((acc as any)._id) : '';
      const rec = recordsByAccountId.get(accId);
      if (rec) {
        enteredAccounts.push({
          id: accId,
          name: acc.name,
          type: acc.type,
          balance: rec.balance,
        });
      } else {
        missingAccounts.push({
          id: accId,
          name: acc.name,
          type: acc.type,
        });
      }
    }

    return {
      day: targetDay,
      totalAccounts: accounts.length,
      enteredCount: enteredAccounts.length,
      missingCount: missingAccounts.length,
      allEntered: accounts.length > 0 && missingAccounts.length === 0,
      noneEntered: accounts.length > 0 && enteredAccounts.length === 0,
      enteredAccounts,
      missingAccounts,
    };
  }

  async getDailyEntryStatus(userId: Types.ObjectId, date?: string) {
    const accounts = await this.accountEntriesService.findAll(userId);
    const dailyStatus = await this.buildDailyStatus(userId, accounts, date);
    const result = plain(dailyStatus);
    this.observability?.setToolCall('read-tool', { method: 'getDailyEntryStatus', userId: String(userId), date, result });
    return result;
  }

  async getBalances(userId: Types.ObjectId, accountName?: string, date?: string) {
    const [summary, trend, accounts, user] = await Promise.all([
      this.dashboardService.getSummary(userId),
      this.dashboardService.getTrend(userId, TREND_DAYS),
      this.accountEntriesService.findAll(userId),
      this.usersService.findById(userId).catch(() => null),
    ]);

    const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
    const targetDay = date ?? todayIn(tz, new Date());

    const dailyStatus = await this.buildDailyStatus(userId, accounts, date);

    const latestRecordsPromises = accounts.map(async (acc) => {
      const accId = (acc as any)._id ? String((acc as any)._id) : '';
      const latestRecord = accId
        ? await this.entryRecordsService.findLatestByAccount(userId, new Types.ObjectId(accId))
        : null;
      return {
        id: accId,
        name: acc.name,
        type: acc.type,
        latestRecord,
      };
    });
    const accountLatestEntries = await Promise.all(latestRecordsPromises);

    const groupedByDate: Record<
      string,
      { id: string; name: string; type: string; balance: number; day: string }[]
    > = {};
    const unrecordedAccounts: { id: string; name: string; type: string }[] = [];

    for (const item of accountLatestEntries) {
      if (item.latestRecord) {
        const day = item.latestRecord.day;
        if (!groupedByDate[day]) {
          groupedByDate[day] = [];
        }
        groupedByDate[day].push({
          id: item.id,
          name: item.name,
          type: item.type,
          balance: item.latestRecord.balance,
          day,
        });
      } else {
        unrecordedAccounts.push({
          id: item.id,
          name: item.name,
          type: item.type,
        });
      }
    }

    const query = accountName?.toLowerCase();
    const matchingAccount = query
      ? (accounts.find((acc) => acc.name.toLowerCase().includes(query)) ?? null)
      : null;

    let matchingAccountLatestRecord = null;
    if (matchingAccount && (matchingAccount as any)._id) {
      matchingAccountLatestRecord = await this.entryRecordsService.findLatestByAccount(
        userId,
        (matchingAccount as any)._id,
      );
    }

    const latestAccountBalances = accountLatestEntries.map((item) => ({
      id: item.id,
      name: item.name,
      type: item.type,
      lastAmount: item.latestRecord ? item.latestRecord.balance : null,
      day: item.latestRecord ? item.latestRecord.day : null,
    }));

    const result = plain({
      summary,
      trend,
      matchingAccount,
      matchingAccountLatestRecord,
      latestAccountBalances,
      latestEntriesByDate: groupedByDate,
      unrecordedAccounts,
      accountCount: accounts.length,
      dailyStatus,
    });
    this.observability?.setToolCall('read-tool', { method: 'getBalances', userId: String(userId), accountName, date: targetDay, result });
    return result;
  }

  async getExpenses(
    userId: Types.ObjectId,
    searchName?: string,
    options?: {
      month?: number;
      dueFrom?: string;
      dueTo?: string;
      order?: 'asc' | 'desc';
      limit?: number;
    },
  ) {
    const [all, user] = await Promise.all([
      this.expensesService.findAll(userId),
      this.usersService.findById(userId).catch(() => null),
    ]);

    const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
    const today = todayIn(tz, new Date());

    const month = options?.month;
    const forMonth = month
      ? all.filter((exp) => !exp.months?.length || exp.months.includes(month))
      : all;

    const query = searchName?.trim().toLowerCase();
    let matched = query
      ? forMonth.filter((exp) => exp.name.toLowerCase().includes(query) || query.includes(exp.name.toLowerCase()))
      : forMonth;

    if (query && matched.length === 0 && this.jevClient) {
      try {
        const candidates = forMonth.map((exp) => ({ id: String((exp as any)._id), name: exp.name }));
        const sem = await this.jevClient.resolveEntityMatch(searchName!, candidates);
        if (sem.matched) {
          matched = forMonth.filter(
            (exp) => String((exp as any)._id) === sem.matched?.id || exp.name === sem.matched?.name,
          );
        }
      } catch (err) {
        this.logger.warn(`Failed Jev entity match in ReadTool.getExpenses for "${searchName}": ${err}`);
      }
    }

    let mapped = matched.map((exp) => {
      const { nextDueDate, daysUntilDue } = computeExpenseDueDateInfo(
        { dayOfMonth: exp.dayOfMonth, months: exp.months },
        today,
      );
      return {
        id: (exp as any)._id ? String((exp as any)._id) : undefined,
        name: exp.name,
        amount: exp.amount,
        dayOfMonth: exp.dayOfMonth,
        months: exp.months,
        nextDueDate,
        daysUntilDue,
      };
    });

    if (options?.dueFrom) {
      mapped = mapped.filter((item) => item.nextDueDate && item.nextDueDate >= options.dueFrom!);
    }
    if (options?.dueTo) {
      mapped = mapped.filter((item) => item.nextDueDate && item.nextDueDate <= options.dueTo!);
    }

    if (options?.order) {
      mapped.sort((a, b) => {
        if (!a.nextDueDate) return 1;
        if (!b.nextDueDate) return -1;
        const cmp = a.nextDueDate.localeCompare(b.nextDueDate);
        return options.order === 'desc' ? -cmp : cmp;
      });
    }

    const limit = options?.limit ?? MAX_ITEMS;
    const finalMatched = mapped.slice(0, limit);

    const result = plain({
      found: query ? finalMatched.length > 0 : true,
      searchName: searchName ?? null,
      month: month ?? null,
      matchedCount: finalMatched.length,
      totalMatchedCount: mapped.length,
      matched: finalMatched,
      monthlyTotal: sum(forMonth),
    });
    this.observability?.setToolCall('read-tool', { method: 'getExpenses', userId: String(userId), searchName, month, options, result });
    return result;
  }

  async listExpensesByDueDate(query: ExpenseDueQuery): Promise<ExpenseRow[]> {
    const userObjectId = new Types.ObjectId(query.userId);
    const [all, user] = await Promise.all([
      this.expensesService.findAll(userObjectId),
      this.usersService.findById(userObjectId).catch(() => null),
    ]);

    const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
    const today = todayIn(tz, new Date());

    const rows: ExpenseRow[] = all.map((exp: any) => ({
      id: String(exp._id),
      name: exp.name,
      amount: exp.amount,
      dueDate: computeNextDueDate(exp.dayOfMonth, exp.months, today),
    }));

    return filterAndSortExpensesByDueDate(rows, {
      order: query.order,
      limit: query.limit,
      from: query.from,
      to: query.to,
      today,
    });
  }

  async getExpenseById(userId: string, id: string): Promise<ExpenseRow | null> {
    try {
      const userObjectId = new Types.ObjectId(userId);
      const expenseObjectId = new Types.ObjectId(id);
      const [exp, user] = await Promise.all([
        this.expensesService.findOne(userObjectId, expenseObjectId),
        this.usersService.findById(userObjectId).catch(() => null),
      ]);
      if (!exp) return null;

      const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
      const today = todayIn(tz, new Date());

      return {
        id: String((exp as any)._id ?? id),
        name: exp.name,
        amount: exp.amount,
        dueDate: computeNextDueDate(exp.dayOfMonth, exp.months, today),
      };
    } catch {
      return null;
    }
  }

  async queryWishlist(userId: Types.ObjectId, args: any) {
    const [items, contexts, user] = await Promise.all([
      this.wishlistService.findAll(userId),
      this.wishlistService.findAllContexts ? this.wishlistService.findAllContexts(userId).catch(() => []) : Promise.resolve([]),
      this.usersService.findById(userId).catch(() => null),
    ]);

    const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
    const today = todayIn(tz, new Date());

    const queryArgs: any = { ...(args ?? {}) };
    const filters = Array.isArray(queryArgs.filters) ? [...queryArgs.filters] : [];

    if (queryArgs.searchName) {
      filters.push({ field: 'name', op: 'contains', value: queryArgs.searchName });
      delete queryArgs.searchName;
    }

    if (queryArgs.contextName && !queryArgs.contextId) {
      const matchCtx = contexts.find(
        (c: any) => c.name?.toLowerCase() === queryArgs.contextName.trim().toLowerCase()
      );
      if (matchCtx) {
        queryArgs.contextId = String((matchCtx as any)._id);
      }
      delete queryArgs.contextName;
    }

    if (queryArgs.contextId) {
      filters.push({ field: 'contextId', op: 'eq', value: queryArgs.contextId });
      delete queryArgs.contextId;
    }

    if (queryArgs.unitPriceMin !== undefined && queryArgs.unitPriceMax !== undefined) {
      filters.push({ field: 'amount', op: 'between', value: queryArgs.unitPriceMin, valueTo: queryArgs.unitPriceMax });
    } else if (queryArgs.unitPriceMin !== undefined) {
      filters.push({ field: 'amount', op: 'gte', value: queryArgs.unitPriceMin });
    } else if (queryArgs.unitPriceMax !== undefined) {
      filters.push({ field: 'amount', op: 'lte', value: queryArgs.unitPriceMax });
    }
    delete queryArgs.unitPriceMin;
    delete queryArgs.unitPriceMax;

    if (queryArgs.includePurchased) {
      if (!filters.some((f: any) => f.field === 'status')) {
        filters.push({ field: 'status', op: 'in', values: ['pending', 'purchased'] });
      }
      delete queryArgs.includePurchased;
    }

    if (filters.length > 0) {
      queryArgs.filters = filters;
    }

    const rows: Row[] = items.map((i: any) => ({
      id: String(i._id),
      contextId: i.contextId ? String(i.contextId) : null,
      name: i.name,
      description: i.description ?? null,
      amount: i.amount,
      priority: i.priority ?? 'normal',
      status: i.status ?? (i.purchasedAt ? 'purchased' : 'pending'),
      createdAt: i.createdAt ? new Date(i.createdAt).toISOString().split('T')[0] : null,
      purchasedAt: i.purchasedAt ? new Date(i.purchasedAt).toISOString().split('T')[0] : null,
    }));

    const { rows: matched, appliedFilters, aggregateResult } = applyQuery(rows, queryArgs, { today, tz });
    const limit = queryArgs.limit ?? MAX_ITEMS;

    const result = plain({
      found: matched.length > 0,
      appliedFilters,
      totalMatched: matched.length,
      returned: Math.min(matched.length, limit),
      truncated: matched.length > limit,
      count: matched.length,
      sum: sum(matched),
      pendingTotal: sum(rows.filter((r) => r.status === 'pending')),
      items: matched.slice(0, limit),
      aggregate: aggregateResult ?? null,
    });

    this.observability?.setToolCall('read-tool', { method: 'queryWishlist', userId: String(userId), args, result });
    return result;
  }

  async getRecordLogs(userId: Types.ObjectId, query?: { search?: string; limit?: number }) {
    const logs = await this.recordLogsService.search(userId, query);

    const result = plain({
      count: logs.length,
      logs: logs.map((log) => ({
        name: log.name,
        action: log.action,
        amount: log.amount,
        date: log.date,
        source: log.sourceCollection,
      })),
    });
    this.observability?.setToolCall('read-tool', { method: 'getRecordLogs', userId: String(userId), query, result });
    return result;
  }

  async getProfile(userId: Types.ObjectId) {
    const user = await this.usersService.findById(userId);
    const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
    const today = todayIn(tz, new Date());

    const result = plain({
      displayName: user.displayName,
      baseSalary: user.baseSalary,
      salaryDay1: user.salaryDay1,
      salaryDay2: user.salaryDay2,
      isUnemployed: user.isUnemployed,
      netIncome: (user as any).netIncome ?? user.baseSalary ?? 0,
      currency: (user as any).currency ?? 'PHP',
      timeZone: tz,
      today,
    });
    this.observability?.setToolCall('read-tool', { method: 'getProfile', userId: String(userId), result });
    return result;
  }

  async listWishlistContexts(userId: Types.ObjectId, args?: { searchName?: string; limit?: number }) {
    let contexts = await this.wishlistService.findAllContexts(userId);
    if (args?.searchName) {
      const q = args.searchName.toLowerCase();
      contexts = contexts.filter(
        (c: any) =>
          (c.name && c.name.toLowerCase().includes(q)) ||
          (c.description && c.description.toLowerCase().includes(q))
      );
    }
    if (args?.limit && args.limit > 0) {
      contexts = contexts.slice(0, args.limit);
    }
    const result = plain({ count: contexts.length, contexts });
    this.observability?.setToolCall('read-tool', { method: 'listWishlistContexts', userId: String(userId), result });
    return result;
  }

  async listReminders(userId: Types.ObjectId, args?: { status?: string; dueOnOrBefore?: string; search?: string; limit?: number }) {
    const result = plain({ count: 0, reminders: [] });
    this.observability?.setToolCall('read-tool', { method: 'listReminders', userId: String(userId), args, result });
    return result;
  }

  async listMemories(userId: Types.ObjectId, args?: { search?: string; limit?: number }) {
    const result = plain({ count: 0, memories: [] });
    this.observability?.setToolCall('read-tool', { method: 'listMemories', userId: String(userId), args, result });
    return result;
  }

  async getDailyMetrics(userId: Types.ObjectId, limit = 30) {
    const metrics = await this.dailyMetricsService.getTrend(userId, limit);
    const result = plain({ count: metrics.length, metrics });
    this.observability?.setToolCall('read-tool', { method: 'getDailyMetrics', userId: String(userId), limit, result });
    return result;
  }

  async getBalanceSeries(userId: Types.ObjectId, limit = 30) {
    const trend = await this.dashboardService.getTrend(userId, limit);
    const result = plain({ count: trend.length, trend });
    this.observability?.setToolCall('read-tool', { method: 'getBalanceSeries', userId: String(userId), limit, result });
    return result;
  }

  async getAllowance(userId: Types.ObjectId, date?: string) {
    const allowanceResult = await this.dailyMetricsService.getTodaysAllowance(userId, date);
    const result = plain(allowanceResult);
    this.observability?.setToolCall('read-tool', { method: 'getAllowance', userId: String(userId), date, result });
    return result;
  }

  async getPendingPayables(userId: Types.ObjectId) {
    const payables = await this.expensesService.getPendingPayables(userId);
    const result = plain(payables);
    this.observability?.setToolCall('read-tool', { method: 'getPendingPayables', userId: String(userId), result });
    return result;
  }

  async listAccounts(userId: Types.ObjectId, includeArchived = false) {
    const accounts = await this.accountEntriesService.findAll(userId, { includeArchived });
    const result = plain({
      count: accounts.length,
      accounts: accounts.map((acc: any) => ({
        id: String(acc._id),
        name: acc.name,
        type: acc.type,
        archivedAt: acc.archivedAt ?? null,
        sortOrder: acc.sortOrder ?? null,
      })),
    });
    this.observability?.setToolCall('read-tool', { method: 'listAccounts', userId: String(userId), includeArchived, result });
    return result;
  }

  async getExpensesTotal(userId: Types.ObjectId, month?: number) {
    const [all, totalRes] = await Promise.all([
      this.expensesService.findAll(userId),
      this.expensesService.getTotal(userId, month),
    ]);

    let monthlyEquivalentTotal = 0;
    for (const exp of all) {
      const amount = exp.amount ?? 0;
      const months = exp.months;
      if (!months || !Array.isArray(months) || months.length === 0 || months.length === 12) {
        monthlyEquivalentTotal += amount;
      } else {
        monthlyEquivalentTotal += (amount * months.length) / 12;
      }
    }
    monthlyEquivalentTotal = Math.round(monthlyEquivalentTotal * 100) / 100;

    const result = plain({
      month: month ?? null,
      monthTotal: totalRes?.total ?? sum(month ? all.filter((exp) => !exp.months?.length || exp.months.includes(month)) : all),
      monthlyEquivalentTotal,
      expenseCount: all.length,
    });
    this.observability?.setToolCall('read-tool', { method: 'getExpensesTotal', userId: String(userId), month, result });
    return result;
  }

  async getAccountBalanceHistory(userId: Types.ObjectId, opts: { from: string; to: string; accountName?: string; includeArchived?: boolean }) {
    const accounts = await this.accountEntriesService.findAll(userId, { includeArchived: Boolean(opts.includeArchived) });
    let targetAccountId: Types.ObjectId | undefined = undefined;

    if (opts.accountName) {
      const query = opts.accountName.toLowerCase();
      const match = accounts.find((acc: any) => acc.name.toLowerCase().includes(query));
      if (!match) {
        const result = plain({ found: false, from: opts.from, to: opts.to, accountName: opts.accountName, count: 0, records: [] });
        this.observability?.setToolCall('read-tool', { method: 'getAccountBalanceHistory', userId: String(userId), opts, result });
        return result;
      }
      targetAccountId = (match as any)._id;
    }

    const records = await this.entryRecordsService.findByDateRange(userId, opts.from, opts.to, targetAccountId);
    const mappedRecords = records.map((r: any) => ({
      day: r.day,
      accountName: r.accountName,
      accountType: r.accountType,
      balance: r.balance,
    }));

    const result = plain({
      found: mappedRecords.length > 0,
      from: opts.from,
      to: opts.to,
      count: mappedRecords.length,
      records: mappedRecords,
    });
    this.observability?.setToolCall('read-tool', { method: 'getAccountBalanceHistory', userId: String(userId), opts, result });
    return result;
  }

  async getDailyDeltas(userId: Types.ObjectId, from: string, to: string) {
    const [accounts, records] = await Promise.all([
      this.accountEntriesService.findAll(userId),
      this.entryRecordsService.findByDateRange(userId, from, to),
    ]);

    const recordsByDay = new Map<string, any[]>();
    for (const r of records) {
      const day = r.day;
      if (!recordsByDay.has(day)) {
        recordsByDay.set(day, []);
      }
      recordsByDay.get(day)!.push(r);
    }

    const sortedDays = Array.from(recordsByDay.keys()).sort();
    const accountState = new Map<string, { type: string; balance: number }>();
    const deltas: any[] = [];
    let prevNetPosition: number | null = null;

    for (const day of sortedDays) {
      const dayRecords = recordsByDay.get(day)!;
      for (const rec of dayRecords) {
        accountState.set(String(rec.accountEntryId), {
          type: rec.accountType,
          balance: rec.balance,
        });
      }

      let cash = 0;
      let savings = 0;
      let credit = 0;
      for (const st of accountState.values()) {
        if (st.type === 'cash') cash += st.balance;
        else if (st.type === 'savings') savings += st.balance;
        else if (st.type === 'credit') credit += st.balance;
      }

      const netPosition = cash + savings - credit;

      if (prevNetPosition !== null) {
        const delta = computeDailyDelta(
          { cash: 0, savings: 0, credit: 0, netPosition: prevNetPosition },
          { cash: 0, savings: 0, credit: 0, netPosition }
        );
        deltas.push({
          day,
          netPosition,
          spentAmount: delta.spentAmount,
          receivedAmount: delta.receivedAmount,
        });
      } else {
        deltas.push({
          day,
          netPosition,
          spentAmount: 0,
          receivedAmount: 0,
        });
      }
      prevNetPosition = netPosition;
    }

    const result = plain({
      from,
      to,
      count: deltas.length,
      deltas,
    });
    this.observability?.setToolCall('read-tool', { method: 'getDailyDeltas', userId: String(userId), from, to, result });
    return result;
  }

  async getFinancialHealthBreakdown(userId: Types.ObjectId) {
    const [balances, expenseTotals, user] = await Promise.all([
      this.getBalances(userId),
      this.getExpensesTotal(userId),
      this.usersService.findById(userId).catch(() => null),
    ]);

    let cashTotal = 0;
    let savingsTotal = 0;
    let creditTotal = 0;

    if (balances?.latestAccountBalances && Array.isArray(balances.latestAccountBalances)) {
      for (const acc of balances.latestAccountBalances) {
        const amt = acc.lastAmount ?? 0;
        if (acc.type === 'cash') cashTotal += amt;
        else if (acc.type === 'savings') savingsTotal += amt;
        else if (acc.type === 'credit') creditTotal += amt;
      }
    }

    const baseSalary = user?.isUnemployed ? 0 : (user?.baseSalary ?? 0);
    const netIncome = Math.round(baseSalary * 0.85 * 100) / 100;
    const setAside = Math.round((netIncome / 2) * 0.2 * 100) / 100;
    const expensesMonthlyEquivalent = expenseTotals.monthlyEquivalentTotal;
    const remainingIncome = Math.round((netIncome - (expensesMonthlyEquivalent + creditTotal)) * 100) / 100;

    const result = plain({
      cashTotal,
      savingsTotal,
      creditTotal,
      baseSalary,
      netIncome,
      setAside,
      expensesMonthlyEquivalent,
      remainingIncome,
      summary: balances.summary ?? null,
    });
    this.observability?.setToolCall('read-tool', { method: 'getFinancialHealthBreakdown', userId: String(userId), result });
    return result;
  }

  async getWishlistContextSummary(userId: Types.ObjectId, opts?: { contextName?: string }) {
    const [contexts, items] = await Promise.all([
      this.wishlistService.findAllContexts(userId).catch(() => []),
      this.wishlistService.findAll(userId).catch(() => []),
    ]);

    let targetContexts = contexts;
    if (opts?.contextName) {
      const q = opts.contextName.toLowerCase();
      targetContexts = contexts.filter((c: any) => c.name && c.name.toLowerCase().includes(q));
    }

    const summaries = targetContexts.map((ctx: any) => {
      const ctxId = String(ctx._id);
      const ctxItems = items.filter((item: any) => item.contextId && String(item.contextId) === ctxId);
      let pendingCount = 0;
      let purchasedCount = 0;
      let pendingTotal = 0;
      let purchasedTotal = 0;
      let stalePriceCount = 0;
      const now = new Date().getTime();

      for (const item of ctxItems) {
        const amount = (item.amount ?? 0) * (item.quantity ?? 1);
        const status = item.status ?? (item.purchasedAt ? 'purchased' : 'pending');
        if (status === 'purchased' || item.purchasedAt) {
          purchasedCount++;
          purchasedTotal += amount;
        } else {
          pendingCount++;
          pendingTotal += amount;
          const priceCheckedAt = item.priceCheckedAt ? new Date(item.priceCheckedAt).getTime() : null;
          if (!priceCheckedAt || now - priceCheckedAt > 7 * 24 * 60 * 60 * 1000) {
            stalePriceCount++;
          }
        }
      }

      return {
        id: ctxId,
        name: ctx.name,
        description: ctx.description ?? null,
        pendingCount,
        purchasedCount,
        pendingTotal: Math.round(pendingTotal * 100) / 100,
        purchasedTotal: Math.round(purchasedTotal * 100) / 100,
        stalePriceCount,
      };
    });

    const result = plain({
      count: summaries.length,
      contexts: summaries,
    });
    this.observability?.setToolCall('read-tool', { method: 'getWishlistContextSummary', userId: String(userId), opts, result });
    return result;
  }
}