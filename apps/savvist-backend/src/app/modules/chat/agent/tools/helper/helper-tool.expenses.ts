/* eslint-disable @typescript-eslint/no-explicit-any */
import { BadRequestException, Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { ExpensesService } from '../../../../expenses/expenses.service';
import { UsersService } from '../../../../users/users.service';
import { ObservabilityService } from '../../observability/observability.service';
import { JevClient } from '../../intent/classifiers/jev.client';
import { computeExpenseDueDateInfo, computeNextDueDate, formatOrdinal, subDays, isValidTimeZone, todayIn } from '../date-utils';
import { ExpenseRow, ExpenseDueQuery, filterAndSortExpensesByDueDate } from '../data-tools';
import type { Expense } from '../../../../expenses/schemas/expense.schema';
import {
  CreateExpenseParams,
  CreateExpenseItem,
  UpdateExpenseParams,
  MarkExpensePaidParams,
  WriteResult,
} from './types';

const MAX_ITEMS = 10;
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);

export async function getExpensesHelper(
  userId: Types.ObjectId,
  searchName: string | undefined,
  options:
    | {
        month?: number;
        dueFrom?: string;
        dueTo?: string;
        order?: 'asc' | 'desc';
        limit?: number;
      }
    | undefined,
  expensesService: ExpensesService,
  usersService: UsersService,
  jevClient?: JevClient,
  observability?: ObservabilityService,
  logger?: Logger,
) {
  const [all] = await Promise.all([
    expensesService.findAll(userId),
    usersService.findById(userId).catch(() => null),
  ]);

  const today = new Date().toISOString().slice(0, 10);

  const month = options?.month;
  const forMonth = month ? all.filter((exp) => !exp.months?.length || exp.months.includes(month)) : all;

  const query = searchName?.trim().toLowerCase();
  let matched = query
    ? forMonth.filter((exp) => exp.name.toLowerCase().includes(query) || query.includes(exp.name.toLowerCase()))
    : forMonth;

  if (query && matched.length === 0 && jevClient) {
    try {
      const candidates = forMonth.map((exp) => ({ id: String((exp as any)._id), name: exp.name }));
      const sem = await jevClient.resolveEntityMatch(searchName!, candidates);
      if (sem.matched) {
        matched = forMonth.filter(
          (exp) => String((exp as any)._id) === sem.matched?.id || exp.name === sem.matched?.name,
        );
      }
    } catch (err) {
      logger?.warn(`Failed Jev entity match in getExpenses for "${searchName}": ${err}`);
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
  const monthTotal = sum(forMonth);

  const result = plain({
    found: query ? finalMatched.length > 0 : true,
    searchName: searchName ?? null,
    month: month ?? null,
    matchedCount: finalMatched.length,
    totalMatchedCount: mapped.length,
    matched: finalMatched,
    monthlyTotal: monthTotal,
    monthTotal,
    monthlyEquivalentTotal,
  });
  observability?.setToolCall('read-tool', { method: 'getExpenses', userId: String(userId), searchName, month, options, result });
  return result;
}

export async function listExpensesByDueDateHelper(
  query: ExpenseDueQuery,
  expensesService: ExpensesService,
  usersService: UsersService,
): Promise<ExpenseRow[]> {
  const userObjectId = new Types.ObjectId(query.userId);
  const [all, user] = await Promise.all([
    expensesService.findAll(userObjectId),
    usersService.findById(userObjectId).catch(() => null),
  ]);

  const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
  const today = todayIn(tz, new Date());

  const rows: ExpenseRow[] = all.map((exp: any) => ({
    id: String(exp._id),
    name: exp.name,
    amount: exp.amount,
    dueDate: computeNextDueDate(exp.dayOfMonth, exp.months, tz),
  }));

  return filterAndSortExpensesByDueDate(rows, {
    order: query.order,
    limit: query.limit,
    from: query.from,
    to: query.to,
    today,
  });
}

export async function getExpenseByIdHelper(
  userId: string,
  id: string,
  expensesService: ExpensesService,
  usersService: UsersService,
): Promise<ExpenseRow | null> {
  try {
    const userObjectId = new Types.ObjectId(userId);
    const expenseObjectId = new Types.ObjectId(id);
    const [exp, user] = await Promise.all([
      expensesService.findOne(userObjectId, expenseObjectId),
      usersService.findById(userObjectId).catch(() => null),
    ]);
    if (!exp) return null;

    const tz = user?.timeZone && isValidTimeZone(user.timeZone) ? user.timeZone : 'Asia/Manila';
    const today = todayIn(tz, new Date());

    return {
      id: String((exp as any)._id ?? id),
      name: exp.name,
      amount: exp.amount,
      dueDate: computeNextDueDate(exp.dayOfMonth, exp.months, tz),
    };
  } catch {
    return null;
  }
}

export async function resolveExpenseHelper(
  userId: Types.ObjectId,
  searchName: string,
  expensesService: ExpensesService,
  jevClient?: JevClient,
  logger?: Logger,
): Promise<Expense | null> {
  if (!searchName || searchName.trim().length === 0) {
    return null;
  }
  const all = await expensesService.findAll(userId);
  if (!all || all.length === 0) {
    return null;
  }

  const trimmed = searchName.trim().toLowerCase();
  const exact = all.find((e) => e.name.trim().toLowerCase() === trimmed);
  if (exact) {
    return exact;
  }

  if (jevClient) {
    try {
      const candidates = all.map((e) => ({ id: String((e as any)._id), name: e.name }));
      const matchRes = await jevClient.resolveEntityMatch(searchName, candidates);
      if (matchRes.matched) {
        const found = all.find(
          (e) => String((e as any)._id) === matchRes.matched?.id || e.name === matchRes.matched?.name,
        );
        if (found) {
          return found;
        }
      }
    } catch (err) {
      logger?.warn(`Failed Jev entity match for expense "${searchName}": ${err}`);
    }
  }

  const sub =
    all.find((e) => e.name.toLowerCase().includes(trimmed)) ??
    all.find((e) => trimmed.includes(e.name.toLowerCase()));

  return sub ?? null;
}

export async function createExpenseHelper(
  userId: Types.ObjectId,
  params: CreateExpenseParams,
  expensesService: ExpensesService,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  const rawItems: CreateExpenseItem[] =
    params.expenses && params.expenses.length > 0
      ? params.expenses
      : params.name && params.amount !== undefined && params.dayOfMonth !== undefined
        ? [{ name: params.name, amount: params.amount, dayOfMonth: params.dayOfMonth, months: params.months || [] }]
        : [];

  if (rawItems.length === 0) {
    const error = 'No expense items specified to add.';
    observability?.setToolCall('write-tool', { method: 'createExpense', userId: String(userId), params, error });
    return { error };
  }

  for (const item of rawItems) {
    if (!item.name || item.name.trim().length === 0) {
      const error = 'Expense name cannot be empty.';
      observability?.setToolCall('write-tool', { method: 'createExpense', userId: String(userId), params, error });
      return { error };
    }
    if (item.amount === undefined || item.amount <= 0) {
      const error = `Expense amount for "${item.name}" must be greater than 0.`;
      observability?.setToolCall('write-tool', { method: 'createExpense', userId: String(userId), params, error });
      return { error };
    }
    if (!item.dayOfMonth || item.dayOfMonth < 1 || item.dayOfMonth > 31) {
      const error = `Recurring due day for "${item.name}" must be between 1 and 31.`;
      observability?.setToolCall('write-tool', { method: 'createExpense', userId: String(userId), params, error });
      return { error };
    }
  }

  try {
    const dtos = rawItems.map((item) => ({
      name: item.name.trim(),
      amount: item.amount,
      dayOfMonth: item.dayOfMonth,
      months: item.months || [],
    }));

    const created = await expensesService.createMany(userId, dtos);
    const monthNames = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let message: string;
    if (created.length === 1) {
      const exp = created[0];
      const formattedAmount = `₱${exp.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const monthsStr =
        exp.months && exp.months.length > 0
          ? ` in ${exp.months.map((m: number) => monthNames[m]).join(', ')}`
          : '';
      message = `Successfully added expense "${exp.name}" for ${formattedAmount} (due every ${formatOrdinal(exp.dayOfMonth)}${monthsStr}).`;
    } else {
      const lines = created.map((exp) => {
        const formattedAmount = `₱${exp.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const monthsStr =
          exp.months && exp.months.length > 0
            ? ` in ${exp.months.map((m: number) => monthNames[m]).join(', ')}`
            : '';
        return `- ${exp.name}: ${formattedAmount} (due every ${formatOrdinal(exp.dayOfMonth)}${monthsStr})`;
      });
      message = `Successfully added ${created.length} expenses:\n${lines.join('\n')}`;
    }

    const result: WriteResult = {
      success: true,
      message,
      records: created,
      action: 'created',
    };
    observability?.setToolCall('write-tool', { method: 'createExpense', userId: String(userId), params, result });
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to create expense(s)', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'createExpense', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function updateExpenseHelper(
  userId: Types.ObjectId,
  params: UpdateExpenseParams,
  expensesService: ExpensesService,
  jevClient?: JevClient,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (!params.targetName && !params.id) {
    const error = 'No target expense specified to update.';
    observability?.setToolCall('write-tool', { method: 'updateExpense', userId: String(userId), params, error });
    return { error };
  }

  let targetExpense: Expense | null = null;
  if (params.id && Types.ObjectId.isValid(params.id)) {
    try {
      targetExpense = await expensesService.findOne(userId, new Types.ObjectId(params.id));
    } catch {
      // Fall back
    }
  }

  if (!targetExpense && params.targetName) {
    targetExpense = await resolveExpenseHelper(userId, params.targetName, expensesService, jevClient, logger);
  }

  if (!targetExpense) {
    const error = `Expense "${params.targetName || params.id}" not found. Please specify an existing expense.`;
    observability?.setToolCall('write-tool', { method: 'updateExpense', userId: String(userId), params, error });
    return { error };
  }

  const expenseId = (targetExpense as any)._id as Types.ObjectId;

  if (params.amount !== undefined && params.amount !== null && params.amount <= 0) {
    const error = 'Expense amount must be greater than 0.';
    observability?.setToolCall('write-tool', { method: 'updateExpense', userId: String(userId), params, error });
    return { error };
  }
  if (
    params.dayOfMonth !== undefined &&
    params.dayOfMonth !== null &&
    (params.dayOfMonth < 1 || params.dayOfMonth > 31)
  ) {
    const error = 'Recurring due day must be between 1 and 31.';
    observability?.setToolCall('write-tool', { method: 'updateExpense', userId: String(userId), params, error });
    return { error };
  }
  if (params.newName !== undefined && params.newName !== null && params.newName.trim().length === 0) {
    const error = 'New expense name cannot be empty.';
    observability?.setToolCall('write-tool', { method: 'updateExpense', userId: String(userId), params, error });
    return { error };
  }

  try {
    const updateDto: { name?: string; amount?: number; dayOfMonth?: number; months?: number[] } = {};
    if (params.newName && params.newName.trim().length > 0) updateDto.name = params.newName.trim();
    if (params.amount !== undefined && params.amount !== null) updateDto.amount = params.amount;
    if (params.dayOfMonth !== undefined && params.dayOfMonth !== null) updateDto.dayOfMonth = params.dayOfMonth;
    if (params.months !== undefined && params.months !== null) updateDto.months = params.months;

    const updated = await expensesService.update(userId, expenseId, updateDto);

    const prevName = params.previousName || targetExpense.name;
    const prevAmount = params.previousAmount ?? targetExpense.amount;
    const prevDay = params.previousDayOfMonth ?? targetExpense.dayOfMonth;

    const changes: string[] = [];
    if (params.newName && params.newName !== prevName) {
      changes.push(`renamed to "${updated.name}"`);
    }
    if (params.amount !== undefined && params.amount !== null && params.amount !== prevAmount) {
      const prevFormatted = `₱${prevAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const newFormatted = `₱${updated.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      changes.push(`amount updated from ${prevFormatted} to ${newFormatted}`);
    }
    if (params.dayOfMonth !== undefined && params.dayOfMonth !== null && params.dayOfMonth !== prevDay) {
      changes.push(
        `due day updated from every ${formatOrdinal(prevDay)} to every ${formatOrdinal(updated.dayOfMonth)}`,
      );
    }
    if (params.months !== undefined && params.months !== null && JSON.stringify(params.months) !== JSON.stringify(targetExpense.months)) {
      const monthNames = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mStr =
        updated.months && updated.months.length > 0
          ? `due in ${updated.months.map((m: number) => monthNames[m]).join(', ')}`
          : 'due every month';
      changes.push(mStr);
    }

    const summary = changes.length > 0 ? changes.join(', ') : 'updated successfully';
    const formattedAmt = `₱${updated.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const message = `Successfully updated expense "${updated.name}" (${summary}, current amount: ${formattedAmt}, due every ${formatOrdinal(updated.dayOfMonth)}).`;

    const result: WriteResult = {
      success: true,
      message,
      records: [updated],
      action: 'updated',
    };
    observability?.setToolCall('write-tool', { method: 'updateExpense', userId: String(userId), params, result });
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to update expense', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'updateExpense', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function markExpensesPaidHelper(
  userId: Types.ObjectId,
  params: MarkExpensePaidParams,
  expensesService: ExpensesService,
  jevClient?: JevClient,
  observability?: ObservabilityService,
  logger?: Logger,
  todayStr?: string,
): Promise<WriteResult> {
  const rawItems = params.items || [];
  if (rawItems.length === 0) {
    const error = 'No expenses specified to mark as paid.';
    observability?.setToolCall('write-tool', { method: 'markExpensesPaid', userId: String(userId), params, error });
    return { error };
  }

  const today = todayStr || new Date().toISOString().slice(0, 10);
  const resolvedItems: { expense: Expense; date: string }[] = [];

  for (const item of rawItems) {
    if (!item.targetName || item.targetName.trim().length === 0) {
      const error = 'Expense name cannot be empty.';
      observability?.setToolCall('write-tool', { method: 'markExpensesPaid', userId: String(userId), params, error });
      return { error };
    }

    const expense = await resolveExpenseHelper(userId, item.targetName, expensesService, jevClient, logger);
    if (!expense) {
      const error = `Expense "${item.targetName}" not found. Please specify an existing expense.`;
      observability?.setToolCall('write-tool', { method: 'markExpensesPaid', userId: String(userId), params, error });
      return { error };
    }

    const effectiveDate = item.date || today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      const error = `Invalid date format "${effectiveDate}". Use YYYY-MM-DD.`;
      observability?.setToolCall('write-tool', { method: 'markExpensesPaid', userId: String(userId), params, error });
      return { error };
    }

    if (effectiveDate > today) {
      throw new BadRequestException('Payment date cannot be in the future');
    }

    const minDate = subDays(today, 7);
    if (effectiveDate < minDate) {
      throw new BadRequestException('Payment date cannot be more than 7 days in the past');
    }

    resolvedItems.push({ expense, date: effectiveDate });
  }

  try {
    const records: unknown[] = [];
    const lines: string[] = [];

    for (const item of resolvedItems) {
      const expenseId = (item.expense as any)._id as Types.ObjectId;
      const marked = await expensesService.markAsPaid(userId, expenseId, item.date);
      records.push(marked);
      const formattedAmount = `₱${item.expense.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      lines.push(`- ${item.expense.name} (${formattedAmount}) on ${item.date}`);
    }

    let message: string;
    if (resolvedItems.length === 1) {
      const formattedAmount = `₱${resolvedItems[0].expense.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      message = `Successfully marked expense "${resolvedItems[0].expense.name}" (${formattedAmount}) as paid on ${resolvedItems[0].date}.`;
    } else {
      message = `Successfully marked ${resolvedItems.length} expenses as paid:\n${lines.join('\n')}`;
    }

    const result: WriteResult = {
      success: true,
      message,
      records,
      action: 'updated',
    };
    observability?.setToolCall('write-tool', { method: 'markExpensesPaid', userId: String(userId), params, result });
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to mark expenses as paid', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'markExpensesPaid', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function deleteExpenseHelper(
  userId: Types.ObjectId,
  params: { id?: string; targetName?: string },
  expensesService: ExpensesService,
  jevClient?: JevClient,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (!params.targetName && !params.id) {
    const error = 'No target expense specified to delete.';
    observability?.setToolCall('write-tool', { method: 'deleteExpense', userId: String(userId), params, error });
    return { error };
  }

  let targetExpense: Expense | null = null;
  if (params.id && Types.ObjectId.isValid(params.id)) {
    try {
      targetExpense = await expensesService.findOne(userId, new Types.ObjectId(params.id));
    } catch {
      // Fall back
    }
  }

  if (!targetExpense && params.targetName) {
    targetExpense = await resolveExpenseHelper(userId, params.targetName, expensesService, jevClient, logger);
  }

  if (!targetExpense) {
    const error = `Expense "${params.targetName || params.id}" not found. Please specify an existing expense.`;
    observability?.setToolCall('write-tool', { method: 'deleteExpense', userId: String(userId), params, error });
    return { error };
  }

  const expenseId = (targetExpense as any)._id as Types.ObjectId;

  try {
    const deleted = await expensesService.remove(userId, expenseId);
    const message = `Successfully deleted expense "${targetExpense.name}".`;
    const result: WriteResult = {
      success: true,
      message,
      records: [deleted],
      action: 'updated',
    };
    observability?.setToolCall('write-tool', { method: 'deleteExpense', userId: String(userId), params, result });
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to delete expense', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'deleteExpense', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function getExpensesTotalHelper(
  userId: Types.ObjectId,
  month: number | undefined,
  expensesService: ExpensesService,
  observability?: ObservabilityService,
) {
  const [all, totalRes] = await Promise.all([
    expensesService.findAll(userId),
    expensesService.getTotal(userId, month),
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
    monthTotal:
      totalRes?.total ??
      sum(month ? all.filter((exp) => !exp.months?.length || exp.months.includes(month)) : all),
    monthlyEquivalentTotal,
    expenseCount: all.length,
  });
  observability?.setToolCall('read-tool', { method: 'getExpensesTotal', userId: String(userId), month, result });
  return result;
}

export async function manageExpenseHelper(
  userId: Types.ObjectId,
  params: {
    action: 'update' | 'delete' | 'mark_paid';
    id?: string;
    targetName?: string;
    previousName?: string;
    previousAmount?: number;
    previousDayOfMonth?: number;
    newName?: string;
    amount?: number;
    dayOfMonth?: number;
    months?: number[];
    items?: Array<{ targetName: string; date?: string }>;
    date?: string;
  },
  expensesService: ExpensesService,
  jevClient?: JevClient,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (params.action === 'update') {
    return updateExpenseHelper(userId, params as any, expensesService, jevClient, observability, logger);
  } else if (params.action === 'delete') {
    return deleteExpenseHelper(userId, { id: params.id, targetName: params.targetName }, expensesService, jevClient, observability, logger);
  } else if (params.action === 'mark_paid') {
    const items = params.items && params.items.length > 0
      ? params.items
      : params.targetName
        ? [{ targetName: params.targetName, date: params.date }]
        : [];
    return markExpensesPaidHelper(userId, { items } as any, expensesService, jevClient, observability, logger);
  } else {
    return { error: `Invalid action "${params.action}". Use "update", "delete", or "mark_paid".` };
  }
}

export async function getPendingPayablesHelper(
  userId: Types.ObjectId,
  expensesService: ExpensesService,
  observability?: ObservabilityService,
) {
  const payables = await expensesService.getPendingPayables(userId);
  const result = plain(payables);
  observability?.setToolCall('read-tool', { method: 'getPendingPayables', userId: String(userId), result });
  return result;
}
