/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';

export function getReadBalancesTools(deps: WrappedServiceToolsDeps) {
  const { readTool } = deps;

  const getBalancesTool = tool(
    async ({ accountName, date }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        const res = (await readTool.getBalances(userId, accountName ?? undefined, date ?? undefined)) as any;
        if (!res) return res;
        return {
          summary: res.summary,
          matchingAccount: res.matchingAccount ?? null,
          matchingAccountLatestRecord: res.matchingAccountLatestRecord ?? null,
          latestAccountBalances: res.latestAccountBalances ?? [],
          unrecordedAccounts: res.unrecordedAccounts ?? [],
          accountCount: res.accountCount ?? 0,
        };
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_balances',
      description:
        'Retrieve comprehensive financial account balances, portfolio summary statistics (total funds, actual cash), latest account balances, and unrecorded accounts. (Use get_daily_entry_status to check whether daily balance entries have been recorded for today or a specific date).',
      schema: z.object({
        accountName: z
          .string()
          .optional()
          .describe('Optional name of a specific financial account to filter and retrieve its latest record (e.g., "BDO", "GCash")'),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
          .optional()
          .describe('Optional target date in YYYY-MM-DD format'),
      }),
    }
  );

  const getDailyEntryStatusTool = tool(
    async ({ date }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getDailyEntryStatus(userId, date ?? undefined);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_daily_entry_status',
      description:
        'Check daily balance entry status for accounts on a target date (e.g., today or YYYY-MM-DD). Returns entered accounts with balances and missing accounts that still need daily balance entries.',
      schema: z.object({
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
          .optional()
          .describe('Optional target date in YYYY-MM-DD format to check daily entry completion (defaults to today)'),
      }),
    }
  );

  const listAccountsTool = tool(
    async ({ includeArchived }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.listAccounts(userId, includeArchived ?? false);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_accounts',
      description:
        'List all financial accounts belonging to the user (including cash, savings, and credit accounts), with optional inclusion of archived accounts.',
      schema: z.object({
        includeArchived: z.boolean().optional().describe('Include archived accounts (default false)'),
      }),
    }
  );

  const getAccountBalanceHistoryTool = tool(
    async ({ from, to, accountName, includeArchived }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getAccountBalanceHistory(userId, { from, to, accountName: accountName ?? undefined, includeArchived: includeArchived ?? false });
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_account_balance_history',
      description:
        'Retrieve historical balance records for accounts over a date range (from and to in YYYY-MM-DD), with optional account name filter.',
      schema: z.object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').describe('Start date in YYYY-MM-DD format'),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').describe('End date in YYYY-MM-DD format'),
        accountName: z.string().optional().describe('Optional account name substring filter'),
        includeArchived: z.boolean().optional().describe('Include archived accounts (default false)'),
      }),
    }
  );

  const getDailyDeltasTool = tool(
    async ({ from, to }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getDailyDeltas(userId, from, to);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_daily_deltas',
      description:
        'Calculate day-over-day financial net position changes, spending amounts, and received amounts between two dates (from and to in YYYY-MM-DD).',
      schema: z.object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').describe('Start date in YYYY-MM-DD format'),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').describe('End date in YYYY-MM-DD format'),
      }),
    }
  );

  const getFinancialHealthBreakdownTool = tool(
    async (_, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getFinancialHealthBreakdown(userId);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_financial_health_breakdown',
      description:
        'Get comprehensive financial health and growth breakdown, including asset totals (cash, savings, credit), net income, set aside amounts, and remaining income.',
      schema: z.object({}),
    }
  );

  return [
    getBalancesTool,
    getDailyEntryStatusTool,
    listAccountsTool,
    getAccountBalanceHistoryTool,
    getDailyDeltasTool,
    getFinancialHealthBreakdownTool,
  ];
}
