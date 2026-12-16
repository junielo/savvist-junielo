/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';

export function getWriteTools(deps: WrappedServiceToolsDeps) {
  const deleteExpenseTool = tool(
    async ({ id, targetName }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      if (!deps.writeTool) {
        return { error: 'Write tool service is not available' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await deps.writeTool.deleteExpense(userId, { id, targetName });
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
      if (!deps.writeTool) {
        return { error: 'Write tool service is not available' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await deps.writeTool.markExpensesPaid(userId, { items });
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

  const deleteWishlistTool = tool(
    async ({ id, targetName }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      if (!deps.writeTool) {
        return { error: 'Write tool service is not available' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await deps.writeTool.deleteWishlist(userId, { id, targetName });
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'delete_wishlist',
      description: 'Delete an existing wishlist item by name or ID.',
      schema: z.object({
        id: z.string().optional().describe('Optional ID of the wishlist item to delete'),
        targetName: z.string().optional().describe('Name or search query of the wishlist item to delete'),
      }).refine((v) => Boolean(v.id) || Boolean(v.targetName), {
        message: 'Provide either id or targetName',
      }),
    }
  );

  const updateAccountBalanceTool = tool(
    async ({ accountName, amount, entries, date, confirmedReplace }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      if (!deps.writeTool) {
        return { error: 'Write tool service is not available' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await deps.writeTool.updateBalance(userId, {
          accountName,
          amount,
          entries,
          date,
          confirmedReplace,
        });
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

  const createWishlistTool = tool(
    async ({ items, name, amount, priority, description }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      if (!deps.writeTool) {
        return { error: 'Write tool service is not available' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await deps.writeTool.createWishlist(userId, { items, name, amount, priority, description });
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'create_wishlist',
      description:
        'Create one or more wishlist items directly (supports items array or single item with name, amount, priority, and description).',
      schema: z.object({
        items: z
          .array(
            z.object({
              name: z.string().trim().min(1),
              amount: z.number().min(0.01),
              priority: z.enum(['asap', 'priority', 'important', 'normal', 'peripheral']).optional(),
              description: z.string().trim().optional(),
            })
          )
          .optional()
          .describe('Optional array of wishlist items to create in batch'),
        name: z.string().trim().optional().describe('Name of a single wishlist item to create'),
        amount: z.number().min(0.01).optional().describe('Amount/price of a single wishlist item'),
        priority: z.enum(['asap', 'priority', 'important', 'normal', 'peripheral']).optional().describe('Optional priority'),
        description: z.string().trim().optional().describe('Optional description'),
      }).refine((v) => (v.items && v.items.length > 0) || (v.name && v.amount !== undefined), {
        message: 'Provide either "items" array or both "name" and "amount"',
      }),
    }
  );

  const createWishlistBatchTool = tool(
    async ({ contextName, contextDescription, items }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      if (!deps.writeTool) {
        return { error: 'Write tool service is not available' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await deps.writeTool.createWishlistBatch(userId, { contextName, contextDescription, items });
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'create_wishlist_batch',
      description:
        'Create a new wishlist context / project (e.g. PC build, travel trip) and multiple items directly in batch.',
      schema: z.object({
        contextName: z.string().trim().min(1).describe('Name of the wishlist context or category (e.g. "AI Workspace PC")'),
        contextDescription: z.string().trim().optional().describe('Optional description or notes for the wishlist context'),
        items: z
          .array(
            z.object({
              name: z.string().trim().min(1),
              amount: z.number().min(0.01),
              priority: z.enum(['asap', 'priority', 'important', 'normal', 'peripheral']).optional(),
              description: z.string().trim().optional(),
            })
          )
          .min(1)
          .describe('Array of wishlist items to be created under the context'),
      }),
    }
  );

  const createAccountEntryTool = tool(
    async ({ name, type, sortOrder }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      if (!deps.writeTool) {
        return { error: 'Write tool service is not available' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await deps.writeTool.createAccountEntry(userId, { name, type, sortOrder });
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
      if (!deps.writeTool) {
        return { error: 'Write tool service is not available' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await deps.writeTool.createAccountEntryBatch(userId, { entries, name, type, sortOrder });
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

  const updateBaseSalaryTool = tool(
    async ({ baseSalary, isUnemployed }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      if (!deps.writeTool) {
        return { error: 'Write tool service is not available' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await deps.writeTool.updateSalary(userId, { baseSalary, isUnemployed });
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'update_base_salary',
      description: 'Update user base salary or employment status (e.g. set monthly base salary or mark as unemployed).',
      schema: z.object({
        baseSalary: z.number().min(0).optional().describe('New base salary amount (>= 0)'),
        isUnemployed: z.boolean().optional().describe('Whether the user is currently unemployed'),
      }).refine((v) => v.baseSalary !== undefined || v.isUnemployed !== undefined, {
        message: 'Provide either baseSalary or isUnemployed',
      }),
    }
  );

  return [
    deleteExpenseTool,
    markExpensesPaidTool,
    deleteWishlistTool,
    updateAccountBalanceTool,
    createWishlistTool,
    createWishlistBatchTool,
    createAccountEntryTool,
    createAccountEntryBatchTool,
    updateBaseSalaryTool,
  ];
}
