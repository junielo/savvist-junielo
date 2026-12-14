/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';

export function getReadExpensesTools(deps: WrappedServiceToolsDeps) {
  const { readTool } = deps;

  const listExpensesTool = tool(
    async ({ searchName, month, dueFrom, dueTo, order, limit }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getExpenses(userId, searchName, { month, dueFrom, dueTo, order, limit } as any);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_expenses',
      description:
        'List, search, and filter the user\'s recurring fixed expenses and bills with optional search term, specific month (1-12), due date range (dueFrom and dueTo in YYYY-MM-DD), sort order (asc or desc by due date), and result count limit. Returns matching expense rows including next due date, days until due, and total monthly expenses.',
      schema: z.object({
        searchName: z
          .string()
          .optional()
          .describe('Optional search term or name substring to filter expenses (e.g., "rent", "electric", "internet")'),
        month: z
          .number()
          .optional()
          .describe('Optional month number (1-12) to filter expenses active in a specific month'),
        dueFrom: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
          .optional()
          .describe('Optional start due date in YYYY-MM-DD format to filter expenses due on or after this date'),
        dueTo: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
          .optional()
          .describe('Optional end due date in YYYY-MM-DD format to filter expenses due on or before this date'),
        order: z
          .enum(['asc', 'desc'])
          .optional()
          .describe('Optional sort order by due date ("asc" for chronological, "desc" for reverse chronological)'),
        limit: z
          .number()
          .optional()
          .describe('Optional maximum number of expense results to return (defaults to 10 if omitted)'),
      }),
    }
  );

  const getExpensesTotalTool = tool(
    async ({ month }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getExpensesTotal(userId, month ?? undefined);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_expenses_total',
      description:
        "Get untruncated total expenses for a specific month (1-12) or overall monthly equivalent total across all recurring expenses.",
      schema: z.object({
        month: z.number().int().min(1).max(12).optional().describe("Optional month 1-12 for that month's footer total"),
      }),
    }
  );

  const getPendingPayablesTool = tool(
    async (_, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getPendingPayables(userId);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_pending_payables',
      description:
        'List upcoming (incoming, due within 7 days) and past-due unpaid recurring bills by checking expenses against payment logs. Use this when the user asks which bills are due soon, overdue, or unpaid.',
      schema: z.object({}),
    }
  );

  return [
    listExpensesTool,
    getExpensesTotalTool,
    getPendingPayablesTool,
  ];
}
