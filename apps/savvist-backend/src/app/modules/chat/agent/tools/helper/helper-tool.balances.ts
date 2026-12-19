/* eslint-disable @typescript-eslint/no-explicit-any */
import { Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { DashboardService } from '../../../../dashboard/dashboard.service';
import { UsersService } from '../../../../users/users.service';
import { AccountEntriesService } from '../../../../account-entries/account-entries.service';
import { EntryRecordsService } from '../../../../entry-records/entry-records.service';
import { ObservabilityService } from '../../observability/observability.service';
import { todayIn, isValidTimeZone } from '../../graph/turn-context';
import { computeDailyDelta } from '../date-utils';
import { UpdateBalanceParams, WriteResult, ConflictItem, BalanceUpdateItem } from './types';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const TREND_DAYS = 30;

export async function buildDailyStatus(
  userId: Types.ObjectId,
  accounts: any[],
  date?: string,
  usersService?: UsersService,
  entryRecordsService?: EntryRecordsService,
) {
  const user = usersService ? await usersService.findById(userId).catch(() => null) : null;
  const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
  const targetDay = date ?? todayIn(tz, new Date());

  const records = entryRecordsService ? await entryRecordsService.findByDate(userId, targetDay) : [];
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

export async function getDailyEntryStatusHelper(
  userId: Types.ObjectId,
  date: string | undefined,
  accountEntriesService: AccountEntriesService,
  usersService: UsersService,
  entryRecordsService: EntryRecordsService,
  observability?: ObservabilityService,
) {
  const accounts = await accountEntriesService.findAll(userId);
  const dailyStatus = await buildDailyStatus(userId, accounts, date, usersService, entryRecordsService);
  const result = plain(dailyStatus);
  observability?.setToolCall('read-tool', { method: 'getDailyEntryStatus', userId: String(userId), date, result });
  return result;
}

export async function getBalancesHelper(
  userId: Types.ObjectId,
  accountName: string | undefined,
  date: string | undefined,
  dashboardService: DashboardService,
  accountEntriesService: AccountEntriesService,
  usersService: UsersService,
  entryRecordsService: EntryRecordsService,
  observability?: ObservabilityService,
) {
  const [summary, trend, accounts, user] = await Promise.all([
    dashboardService.getSummary(userId),
    dashboardService.getTrend(userId, TREND_DAYS),
    accountEntriesService.findAll(userId),
    usersService.findById(userId).catch(() => null),
  ]);

  const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
  const targetDay = date ?? todayIn(tz, new Date());

  const dailyStatus = await buildDailyStatus(userId, accounts, date, usersService, entryRecordsService);

  const latestRecordsPromises = accounts.map(async (acc) => {
    const accId = (acc as any)._id ? String((acc as any)._id) : '';
    const latestRecord = accId
      ? await entryRecordsService.findLatestByAccount(userId, new Types.ObjectId(accId))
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
    matchingAccountLatestRecord = await entryRecordsService.findLatestByAccount(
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
  observability?.setToolCall('read-tool', { method: 'getBalances', userId: String(userId), accountName, date: targetDay, result });
  return result;
}

export async function updateBalanceHelper(
  userId: Types.ObjectId,
  params: UpdateBalanceParams,
  accountEntriesService: AccountEntriesService,
  entryRecordsService: EntryRecordsService,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  const targetEntries: BalanceUpdateItem[] =
    params.entries && params.entries.length > 0
      ? params.entries
      : params.accountName && params.amount !== undefined
        ? [{ accountName: params.accountName, amount: params.amount }]
        : [];

  if (targetEntries.length === 0) {
    const error = 'No account balance entries specified to update.';
    observability?.setToolCall('write-tool', { method: 'updateBalance', userId: String(userId), params, error });
    return { error };
  }

  const accounts = await accountEntriesService.findAll(userId);
  const resolved: { entry: BalanceUpdateItem; account: any; accountIdStr: string }[] = [];

  for (const entry of targetEntries) {
    const query = entry.accountName.trim().toLowerCase();
    const account =
      accounts.find((a) => a.name.toLowerCase() === query) ??
      accounts.find((a) => a.name.toLowerCase().includes(query));

    if (!account) {
      const error = `Account "${entry.accountName}" not found. Please specify an existing account name.`;
      observability?.setToolCall('write-tool', { method: 'updateBalance', userId: String(userId), params, error });
      return { error };
    }

    const accountIdStr = (account as any)._id ? String((account as any)._id) : '';
    resolved.push({ entry, account, accountIdStr });
  }

  const day = params.date ?? new Date().toISOString().slice(0, 10);
  const existingRecords = await entryRecordsService.findByDate(userId, day);

  const conflicts: ConflictItem[] = [];
  for (const item of resolved) {
    const existing = existingRecords.find((r) => String(r.accountEntryId) === item.accountIdStr);
    if (existing && existing.balance !== item.entry.amount && !params.confirmedReplace) {
      conflicts.push({
        existingBalance: existing.balance,
        proposedBalance: item.entry.amount,
        accountName: item.account.name,
        day,
      });
    }
  }

  if (conflicts.length > 0) {
    const conflictResult: WriteResult = {
      conflict: true,
      conflicts,
      existingBalance: conflicts[0].existingBalance,
      proposedBalance: conflicts[0].proposedBalance,
      accountName: conflicts[0].accountName,
      day,
    };
    observability?.setToolCall('write-tool', {
      method: 'updateBalance',
      userId: String(userId),
      params,
      conflict: conflictResult,
    });
    return conflictResult;
  }

  try {
    const records: unknown[] = [];
    const actions: ('created' | 'updated')[] = [];
    const lines: string[] = [];

    for (const item of resolved) {
      const existing = existingRecords.find((r) => String(r.accountEntryId) === item.accountIdStr);
      const action = existing ? 'updated' : 'created';
      actions.push(action);

      const updated = await entryRecordsService.updateBalance(userId, {
        accountEntryId: item.accountIdStr,
        balance: item.entry.amount,
        day,
      });
      records.push(updated);

      const formattedAmount = `₱${item.entry.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      lines.push(`- ${item.account.name}: ${formattedAmount}`);
    }

    const allCreated = actions.every((a) => a === 'created');
    const allUpdated = actions.every((a) => a === 'updated');
    const actionSummary = allCreated ? 'created' : allUpdated ? 'updated' : 'mixed';

    let message: string;
    if (resolved.length === 1) {
      const formattedAmount = `₱${resolved[0].entry.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      message = `Successfully ${actions[0]} balance for ${resolved[0].account.name} on ${day} to ${formattedAmount}.`;
    } else {
      message = `Successfully recorded account balances for ${day}:\n${lines.join('\n')}`;
    }

    const result: WriteResult = {
      success: true,
      message,
      records,
      action: actionSummary,
    };
    observability?.setToolCall('write-tool', { method: 'updateBalance', userId: String(userId), params, result });
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to update balance', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'updateBalance', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function getAccountBalanceHistoryHelper(
  userId: Types.ObjectId,
  opts: { from: string; to: string; accountName?: string; includeArchived?: boolean },
  accountEntriesService: AccountEntriesService,
  entryRecordsService: EntryRecordsService,
  observability?: ObservabilityService,
) {
  const accounts = await accountEntriesService.findAll(userId, { includeArchived: Boolean(opts.includeArchived) });
  let targetAccountId: Types.ObjectId | undefined = undefined;

  if (opts.accountName) {
    const query = opts.accountName.toLowerCase();
    const match = accounts.find((acc: any) => acc.name.toLowerCase().includes(query));
    if (!match) {
      const result = plain({ found: false, from: opts.from, to: opts.to, accountName: opts.accountName, count: 0, records: [] });
      observability?.setToolCall('read-tool', { method: 'getAccountBalanceHistory', userId: String(userId), opts, result });
      return result;
    }
    targetAccountId = (match as any)._id;
  }

  const records = await entryRecordsService.findByDateRange(userId, opts.from, opts.to, targetAccountId);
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
  observability?.setToolCall('read-tool', { method: 'getAccountBalanceHistory', userId: String(userId), opts, result });
  return result;
}

export async function getDailyDeltasHelper(
  userId: Types.ObjectId,
  from: string,
  to: string,
  accountEntriesService: AccountEntriesService,
  entryRecordsService: EntryRecordsService,
  observability?: ObservabilityService,
) {
  const [, records] = await Promise.all([
    accountEntriesService.findAll(userId),
    entryRecordsService.findByDateRange(userId, from, to),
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
  let prevPosition: { cash: number; savings: number; credit: number } | null = null;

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

    const currPosition = { cash, savings, credit };
    const netPosition = cash + savings - credit;

    if (prevPosition !== null) {
      const delta = computeDailyDelta(prevPosition, currPosition);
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
    prevPosition = currPosition;
  }

  const result = plain({
    from,
    to,
    count: deltas.length,
    deltas,
  });
  observability?.setToolCall('read-tool', { method: 'getDailyDeltas', userId: String(userId), from, to, result });
  return result;
}
