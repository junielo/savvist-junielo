/* eslint-disable @typescript-eslint/no-explicit-any */
import { Types } from 'mongoose';
import { DashboardService } from '../../../../dashboard/dashboard.service';
import { AccountEntriesService } from '../../../../account-entries/account-entries.service';
import { UsersService } from '../../../../users/users.service';
import { EntryRecordsService } from '../../../../entry-records/entry-records.service';
import { ExpensesService } from '../../../../expenses/expenses.service';
import { ObservabilityService } from '../../observability/observability.service';
import { getBalancesHelper } from './helper-tool.balances';
import { getExpensesTotalHelper } from './helper-tool.expenses';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function getFinancialHealthBreakdownHelper(
  userId: Types.ObjectId,
  dashboardService: DashboardService,
  accountEntriesService: AccountEntriesService,
  usersService: UsersService,
  entryRecordsService: EntryRecordsService,
  expensesService: ExpensesService,
  observability?: ObservabilityService,
) {
  const [balances, expenseTotals, user] = await Promise.all([
    getBalancesHelper(userId, undefined, undefined, undefined, dashboardService, accountEntriesService, usersService, entryRecordsService, observability),
    getExpensesTotalHelper(userId, undefined, expensesService),
    usersService.findById(userId).catch(() => null),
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
  observability?.setToolCall('read-tool', { method: 'getFinancialHealthBreakdown', userId: String(userId), result });
  return result;
}
