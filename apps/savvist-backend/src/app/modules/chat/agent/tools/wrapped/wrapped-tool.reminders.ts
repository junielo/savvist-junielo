/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import { listRemindersHelper } from '../helper';

export function getWrappedRemindersTools(deps: WrappedServiceToolsDeps) {
  const { remindersService, observability } = deps;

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
        'List, search, and filter the user\'s reminders, payables, receivables, or tasks with optional filters for type ("payable" or "receivable"), status (e.g. pending, done, cancelled, all), due date cutoff (dueOnOrBefore in YYYY-MM-DD format), search term, and result count limit. Returns matching reminders, derived remaining amounts, reschedule counts, overdue flags, notes, and aggregate remaining totals for payables and receivables.',
      schema: z.object({
        type: z
          .enum(['payable', 'receivable'])
          .optional()
          .describe('Optional type filter for reminders ("payable" or "receivable")'),
        status: z
          .enum(['pending', 'done', 'cancelled', 'all'])
          .optional()
          .describe('Optional status filter for reminders ("pending", "done", "cancelled", or "all")'),
        dueOnOrBefore: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
          .optional()
          .describe('Optional date filter in YYYY-MM-DD format to include reminders due on or before this date'),
        search: z
          .string()
          .optional()
          .describe('Optional search term or keyword to filter reminders by description, counterparty, or notes (e.g., "John", "payback")'),
        limit: z
          .number()
          .optional()
          .describe('Optional maximum number of reminder results to return (defaults to 20 if omitted)'),
      }),
    }
  );

  return [listRemindersTool];
}
