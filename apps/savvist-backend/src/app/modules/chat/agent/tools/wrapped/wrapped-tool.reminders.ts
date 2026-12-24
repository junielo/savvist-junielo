/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import { listRemindersHelper, createReminderHelper, manageReminderHelper } from '../helper';

export function getWrappedRemindersTools(deps: WrappedServiceToolsDeps) {
  const { remindersService, jevClient, observability } = deps;

  const listRemindersTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await listRemindersHelper(userId, args as any, remindersService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_reminders',
      description:
        'List, search, and filter the user\'s reminders, payables, receivables, or tasks with optional filters for type ("payable" or "receivable"), status (e.g. pending, done, cancelled, all), due date cutoff (dueOnOrBefore in YYYY-MM-DD format), search term, and result count limit.',
      schema: z.object({
        type: z.enum(['payable', 'receivable']).optional().describe('Optional type filter'),
        status: z.enum(['pending', 'done', 'cancelled', 'all']).optional().describe('Optional status filter'),
        dueOnOrBefore: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Optional date filter YYYY-MM-DD'),
        search: z.string().optional().describe('Optional search query'),
        limit: z.number().optional().describe('Optional result limit'),
      }),
    }
  );

  const createReminderTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await createReminderHelper(userId, args as any, remindersService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'create_reminder',
      description:
        'Create a new reminder, payable, or receivable with message, due date (YYYY-MM-DD), optional amount, counterparty, and note.',
      schema: z.object({
        message: z.string().min(1, 'Reminder message cannot be empty').describe('Reminder description or message'),
        dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').describe('Due date in YYYY-MM-DD format'),
        type: z.enum(['payable', 'receivable']).optional().describe('Optional reminder type ("payable" or "receivable")'),
        amount: z.number().min(0.01).optional().describe('Optional total amount'),
        counterparty: z.string().trim().optional().describe('Optional counterparty name'),
        note: z.string().optional().describe('Optional initial note'),
      }),
    }
  );

  const manageReminderTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await manageReminderHelper(userId, args as any, remindersService, jevClient, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'manage_reminder',
      description:
        'Manage existing reminders supporting actions: update, reschedule, payment, note, complete, or delete.',
      schema: z.object({
        action: z
          .enum(['update', 'reschedule', 'payment', 'note', 'complete', 'delete'])
          .describe('Action to perform ("update", "reschedule", "payment", "note", "complete", "delete")'),
        id: z.string().optional().describe('Optional reminder ID'),
        targetTitle: z.string().optional().describe('Target reminder title or description'),
        title: z.string().optional().describe('Optional new title/description for update'),
        amount: z.number().optional().describe('Optional amount for payment or update'),
        counterparty: z.string().optional().describe('Optional new counterparty'),
        type: z.enum(['payable', 'receivable']).optional().describe('Optional new type'),
        dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Optional new due date for reschedule (YYYY-MM-DD)'),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Optional payment date (YYYY-MM-DD)'),
        note: z.string().optional().describe('Optional note for reschedule or note action'),
        status: z.enum(['pending', 'done', 'cancelled']).optional().describe('Optional status for complete action'),
      }).refine((v) => Boolean(v.id) || Boolean(v.targetTitle) || Boolean(v.title), {
        message: 'Provide either "id" or "targetTitle" / "title" to identify the reminder',
      }),
    }
  );

  return [listRemindersTool, createReminderTool, manageReminderTool];
}
