/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import {
  getBalancesHelper,
  getDailyEntryStatusHelper,
  listAccountsHelper,
  getAccountBalanceHistoryHelper,
  getDailyDeltasHelper,
  getFinancialHealthBreakdownHelper,
  updateBalanceHelper,
  createAccountEntryHelper,
  createAccountEntryBatchHelper,
} from '../helper';

export function getWrappedBalancesTools(deps: WrappedServiceToolsDeps) {
  const { dashboardService, accountEntriesService, usersService, entryRecordsService, expensesService, observability } = deps;

  const getBalancesTool = tool(
    async ({ accountName, date }, config) => {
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
        return await getDailyEntryStatusHelper(
          userId,
          date ?? undefined,
          accountEntriesService,
          usersService,
          entryRecordsService,
          observability,
        );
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

  const getAccountBalanceHistoryTool = tool(
    async ({ from, to, accountName, includeArchived }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await getAccountBalanceHistoryHelper(
          userId,
          { from, to, accountName: accountName ?? undefined, includeArchived: includeArchived ?? false },
          accountEntriesService,
          entryRecordsService,
          observability,
        );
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
        return await getDailyDeltasHelper(userId, from, to, accountEntriesService, entryRecordsService, observability);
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
    async ({ name, type, sortOrder }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await createAccountEntryHelper(userId, { name, type, sortOrder }, accountEntriesService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'create_account_entry',
      description:
        'Create a new financial account definition (saved once, e.g. "BDO Savings", "GCash", "Credit Card"). Note that accounts hold no balance initially; daily balances are recorded separately using update_account_balance.',
      schema: z.object({
        name: z.string().trim().min(1).max(60).describe('Name of the account entry (1 to 60 chars, unique per user, e.g. "BDO Savings", "GCash")'),
        type: z.enum(['cash', 'credit', 'savings']).describe('Account type: strictly "cash", "credit", or "savings"'),
        sortOrder: z.number().optional().describe('Optional manual sort order for display prioritization in the Add Amounts dialog'),
      }),
    }
  );

  const createAccountEntryBatchTool = tool(
    async ({ entries, name, type, sortOrder }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await createAccountEntryBatchHelper(userId, { entries, name, type, sortOrder }, accountEntriesService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'create_account_entry_batch',
      description:
        'Create one or multiple financial account definitions in batch (saved once). Supports an "entries" array for multiple accounts or single account parameters (name, type, sortOrder). Note that accounts hold no balance initially.',
      schema: z.object({
        entries: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(60).describe('Account name (1 to 60 chars)'),
              type: z.enum(['cash', 'credit', 'savings']).describe('Account type: strictly "cash", "credit", or "savings"'),
              sortOrder: z.number().optional().describe('Optional manual sort order'),
            })
          )
          .optional()
          .describe('Optional array of multiple account entries to create in batch'),
        name: z.string().trim().min(1).max(60).optional().describe('Name of a single account entry to create'),
        type: z.enum(['cash', 'credit', 'savings']).optional().describe('Type of a single account entry ("cash", "credit", or "savings")'),
        sortOrder: z.number().optional().describe('Optional manual sort order for display prioritization'),
      }).refine((v) => (v.entries && v.entries.length > 0) || (v.name && v.type), {
        message: 'Provide either "entries" array or both "name" and "type"',
      }),
    }
  );

  return [
    getBalancesTool,
    getDailyEntryStatusTool,
    listAccountsTool,
    getAccountBalanceHistoryTool,
    getDailyDeltasTool,
    getFinancialHealthBreakdownTool,
    updateAccountBalanceTool,
    createAccountEntryTool,
    createAccountEntryBatchTool,
  ];
}
