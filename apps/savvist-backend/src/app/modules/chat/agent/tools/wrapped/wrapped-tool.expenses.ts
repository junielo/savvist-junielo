/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import {
  getExpensesHelper,
  getExpensesTotalHelper,
  getPendingPayablesHelper,
  deleteExpenseHelper,
  markExpensesPaidHelper,
  createExpenseHelper,
  updateExpenseHelper,
} from '../helper';

export function getWrappedExpensesTools(deps: WrappedServiceToolsDeps) {
  const { expensesService, usersService, jevClient, observability } = deps;

  const listExpensesTool = tool(
    async ({ searchName, month, dueFrom, dueTo, order, limit }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await getExpensesHelper(
          userId,
          searchName,
          { month, dueFrom, dueTo, order, limit } as any,
          expensesService,
          usersService,
          jevClient,
          observability,
        );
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
        return await getExpensesTotalHelper(userId, month ?? undefined, expensesService, observability);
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
        return await getPendingPayablesHelper(userId, expensesService, observability);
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

  const deleteExpenseTool = tool(
    async ({ id, targetName }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await deleteExpenseHelper(userId, { id, targetName }, expensesService, jevClient, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'delete_expense',
      description: 'Delete an existing recurring expense or bill by name or ID.',
      schema: z.object({
        id: z.string().optional().describe('Optional ID of the expense to delete'),
        targetName: z.string().optional().describe('Name or search query of the expense to delete'),
      }).refine((v) => Boolean(v.id) || Boolean(v.targetName), {
        message: 'Provide either id or targetName',
      }),
    }
  );

  const markExpensesPaidTool = tool(
    async ({ items }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await markExpensesPaidHelper(userId, { items }, expensesService, jevClient, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'mark_expenses_paid',
      description:
        'Mark one or more recurring bills or expenses as paid for a given date (defaults to today). Supports batch marking with item targetName and optional payment date (YYYY-MM-DD).',
      schema: z.object({
        items: z.array(
          z.object({
            targetName: z.string().trim().min(1).describe('Name of the expense or bill to mark as paid (e.g., "Meralco", "Condo Rent")'),
            date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Optional payment date in YYYY-MM-DD format (defaults to today)'),
          })
        ).min(1).describe('Array of expenses to mark as paid'),
      }),
    }
  );

  const createExpenseTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await createExpenseHelper(userId, args as any, expensesService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'create_expense',
      description:
        'Create one or more recurring fixed expenses or bills with name, amount, recurring day of month (1-31), and optional specific active months array (1-12).',
      schema: z.object({
        expenses: z
          .array(
            z.object({
              name: z.string().trim().min(1).describe('Expense name'),
              amount: z.number().positive().describe('Expense amount'),
              dayOfMonth: z.number().int().min(1).max(31).describe('Recurring due day of month (1-31)'),
              months: z.array(z.number().int().min(1).max(12)).optional().describe('Optional active months array (1-12)'),
            })
          )
          .optional()
          .describe('Array of expenses to create'),
        name: z.string().trim().min(1).optional().describe('Name of single expense'),
        amount: z.number().positive().optional().describe('Amount of single expense'),
        dayOfMonth: z.number().int().min(1).max(31).optional().describe('Recurring due day of month (1-31)'),
        months: z.array(z.number().int().min(1).max(12)).optional().describe('Optional active months array (1-12)'),
      }).refine((v) => (v.expenses && v.expenses.length > 0) || (v.name && v.amount !== undefined && v.dayOfMonth !== undefined), {
        message: 'Provide either "expenses" array or name, amount, and dayOfMonth',
      }),
    }
  );

  const updateExpenseTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await updateExpenseHelper(userId, args as any, expensesService, jevClient, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'update_expense',
      description:
        'Update an existing recurring expense or bill (modify name, amount, due day of month, or active months).',
      schema: z.object({
        id: z.string().optional().describe('Optional ID of the expense to update'),
        targetName: z.string().optional().describe('Name or search query of the expense to update'),
        newName: z.string().optional().describe('Optional new expense name'),
        amount: z.number().optional().describe('Optional new amount'),
        dayOfMonth: z.number().int().min(1).max(31).optional().describe('Optional new recurring day of month (1-31)'),
        months: z.array(z.number().int().min(1).max(12)).optional().describe('Optional new active months array (1-12)'),
      }).refine((v) => Boolean(v.id) || Boolean(v.targetName), {
        message: 'Provide either id or targetName',
      }),
    }
  );

  return [
    listExpensesTool,
    getExpensesTotalTool,
    getPendingPayablesTool,
    deleteExpenseTool,
    markExpensesPaidTool,
    createExpenseTool,
    updateExpenseTool,
  ];
}
