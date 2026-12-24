/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import {
  getBalancesHelper,
  listAccountsHelper,
  getAccountBalanceHistoryHelper,
  getFinancialHealthBreakdownHelper,
  updateBalanceHelper,
  createAccountEntryHelper,
} from '../helper';

export function getWrappedBalancesTools(deps: WrappedServiceToolsDeps) {
  const { dashboardService, accountEntriesService, usersService, entryRecordsService, expensesService, observability } = deps;

  const getBalancesTool = tool(
    async ({ accountName, date, includeDailyStatus }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        const res = (await getBalancesHelper(
          userId,
          accountName ?? undefined,
          date ?? undefined,
          includeDailyStatus,
          dashboardService,
          accountEntriesService,
          usersService,
          entryRecordsService,
          observability,
        )) as any;
        if (!res) return res;
        return {
          summary: res.summary,
          matchingAccount: res.matchingAccount ?? null,
          matchingAccountLatestRecord: res.matchingAccountLatestRecord ?? null,
          latestAccountBalances: res.latestAccountBalances ?? [],
          unrecordedAccounts: res.unrecordedAccounts ?? [],
          accountCount: res.accountCount ?? 0,
          ...(res.dailyStatus ? { dailyStatus: res.dailyStatus } : {}),
        };
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_balances',
      description:
        'Retrieve comprehensive financial account balances, portfolio summary statistics (total funds, actual cash), latest account balances, unrecorded accounts, and optional daily entry status (entered vs missing daily balance accounts).',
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
        includeDailyStatus: z
          .boolean()
          .optional()
          .describe('Optional flag to include daily entry completion status for accounts (defaults to true)'),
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
        return await listAccountsHelper(userId, includeArchived ?? false, accountEntriesService, observability);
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

  const getBalanceHistoryTool = tool(
    async ({ from, to, accountName, includeArchived, includeDeltas }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await getAccountBalanceHistoryHelper(
          userId,
          { from, to, accountName: accountName ?? undefined, includeArchived: includeArchived ?? false, includeDeltas: Boolean(includeDeltas) },
          accountEntriesService,
          entryRecordsService,
          observability,
        );
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_balance_history',
      description:
        'Retrieve historical balance records for accounts over a date range (from and to in YYYY-MM-DD), with optional account name filter and optional includeDeltas flag to compute day-over-day net changes, spent, and received amounts.',
      schema: z.object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').describe('Start date in YYYY-MM-DD format'),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').describe('End date in YYYY-MM-DD format'),
        accountName: z.string().optional().describe('Optional account name substring filter'),
        includeArchived: z.boolean().optional().describe('Include archived accounts (default false)'),
        includeDeltas: z.boolean().optional().describe('Optional flag to calculate day-over-day financial net position changes, spending, and received amounts'),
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
        return await getFinancialHealthBreakdownHelper(
          userId,
          dashboardService,
          accountEntriesService,
          usersService,
          entryRecordsService,
          expensesService,
          observability,
        );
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

  const updateAccountBalanceTool = tool(
    async ({ accountName, amount, entries, date, confirmedReplace }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await updateBalanceHelper(
          userId,
          {
            accountName,
            amount,
            entries,
            date,
            confirmedReplace,
          },
          accountEntriesService,
          entryRecordsService,
          observability,
        );
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'update_account_balance',
      description:
        'Record or update daily balance entries for one or more financial accounts (e.g., BDO, GCredit) for a specific date (defaults to today). Supports single account update (accountName and amount) or batch updates (entries array).',
      schema: z.object({
        accountName: z.string().optional().describe('Name of the account to update (e.g., "BDO")'),
        amount: z.number().optional().describe('New balance amount for the account'),
        entries: z
          .array(
            z.object({
              accountName: z.string().min(1),
              amount: z.number(),
            })
          )
          .optional()
          .describe('Optional array of multiple account balance entries to update in batch'),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe('Optional target date in YYYY-MM-DD format (defaults to today)'),
        confirmedReplace: z.boolean().optional().describe('Set to true if confirming overwrite of existing balance entry conflict'),
      }),
    }
  );

  const createAccountEntryTool = tool(
    async ({ name, type, sortOrder, entries }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await createAccountEntryHelper(userId, { name, type, sortOrder, entries }, accountEntriesService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'create_account_entry',
      description:
        'Create one or multiple financial account definitions (saved once, e.g. "BDO Savings", "GCash", "Credit Card"). Supports single account fields (name, type, sortOrder) or an entries array for batch creation. Note that accounts hold no balance initially.',
      schema: z.object({
        name: z.string().trim().min(1).max(60).optional().describe('Name of a single account entry to create'),
        type: z.enum(['cash', 'credit', 'savings']).optional().describe('Account type: strictly "cash", "credit", or "savings"'),
        sortOrder: z.number().optional().describe('Optional manual sort order'),
        entries: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(60).describe('Account name (1 to 60 chars)'),
              type: z.enum(['cash', 'credit', 'savings']).describe('Account type'),
              sortOrder: z.number().optional().describe('Optional manual sort order'),
            })
          )
          .optional()
          .describe('Optional array of multiple account entries to create in batch'),
      }).refine((v) => (v.entries && v.entries.length > 0) || (v.name && v.type), {
        message: 'Provide either "entries" array or both "name" and "type"',
      }),
    }
  );

  return [
    getBalancesTool,
    listAccountsTool,
    getBalanceHistoryTool,
    getFinancialHealthBreakdownTool,
    updateAccountBalanceTool,
    createAccountEntryTool,
  ];
}
