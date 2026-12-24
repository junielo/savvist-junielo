/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import {
  getExpensesHelper,
  getPendingPayablesHelper,
  createExpenseHelper,
  manageExpenseHelper,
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
        'List, search, and filter the user\'s recurring fixed expenses and bills with optional search term, specific month (1-12), due date range (dueFrom and dueTo in YYYY-MM-DD), sort order (asc or desc by due date), and result count limit. Returns matching expense rows, monthly total, and untruncated monthly equivalent total.',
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
              amount: z.number().min(0).describe('Expense amount'),
              dayOfMonth: z.number().int().min(1).max(31).describe('Recurring due day of month (1-31)'),
              months: z.array(z.number().int().min(1).max(12)).optional().describe('Optional active months array (1-12)'),
            })
          )
          .optional()
          .describe('Array of expenses to create'),
        name: z.string().trim().min(1).optional().describe('Name of a single expense to create'),
        amount: z.number().min(0).optional().describe('Amount of a single expense'),
        dayOfMonth: z.number().int().min(1).max(31).optional().describe('Recurring due day of month (1-31) for single expense'),
        months: z.array(z.number().int().min(1).max(12)).optional().describe('Optional active months array (1-12)'),
      }).refine((v) => (v.expenses && v.expenses.length > 0) || (v.name && v.amount !== undefined && v.dayOfMonth !== undefined), {
        message: 'Provide either "expenses" array or single expense fields (name, amount, dayOfMonth)',
      }),
    }
  );

  const manageExpenseTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await manageExpenseHelper(userId, args as any, expensesService, jevClient, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'manage_expense',
      description:
        'Manage recurring expenses supporting actions: "update" (modify name, amount, due day, or active months), "delete" (remove expense by id or name), or "mark_paid" (mark one or more bills as paid for a given date).',
      schema: z.object({
        action: z.enum(['update', 'delete', 'mark_paid']).describe('Action to perform ("update", "delete", or "mark_paid")'),
        id: z.string().optional().describe('Optional ID of the expense'),
        targetName: z.string().optional().describe('Name or search query of the expense'),
        newName: z.string().trim().min(1).optional().describe('New name for update action'),
        amount: z.number().min(0).optional().describe('New amount for update action'),
        dayOfMonth: z.number().int().min(1).max(31).optional().describe('New recurring due day (1-31) for update action'),
        months: z.array(z.number().int().min(1).max(12)).optional().describe('New active months array (1-12) for update action'),
        items: z.array(
          z.object({
            targetName: z.string().trim().min(1).describe('Expense name to mark as paid'),
            date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Optional payment date in YYYY-MM-DD format (defaults to today)'),
          })
        ).optional().describe('Array of items to mark as paid for mark_paid action'),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Optional single payment date for mark_paid action'),
      }).refine((v) => {
        if (v.action === 'update' || v.action === 'delete') {
          return Boolean(v.id) || Boolean(v.targetName);
        }
        if (v.action === 'mark_paid') {
          return (v.items && v.items.length > 0) || Boolean(v.targetName);
        }
        return false;
      }, {
        message: 'Provide id or targetName for update/delete actions, and items or targetName for mark_paid action',
      }),
    }
  );

  return [
    listExpensesTool,
    getPendingPayablesTool,
    createExpenseTool,
    manageExpenseTool,
  ];
}
