/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import { getRecordLogsHelper } from '../helper';

export function getWrappedLogsTools(deps: WrappedServiceToolsDeps) {
  const { recordLogsService, observability } = deps;

  const getRecordLogsTool = tool(
    async ({ search, limit }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await getRecordLogsHelper(userId, { search, limit }, recordLogsService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_record_logs',
      description:
        'Search, filter, and retrieve audit and event logs of financial activity (such as past expenses, income additions, balance updates, and wishlist actions). Supports optional search term filtering by log name, action type, or source collection, and a result count limit.',
      schema: z.object({
        search: z
          .string()
          .optional()
          .describe('Optional search term or keyword to filter audit and event logs by name, action, or source collection (e.g., "grocery", "expense", "BDO", "income")'),
        limit: z
          .number()
          .optional()
          .describe('Optional maximum number of log entries to return (defaults to 20 if omitted)'),
      }),
    }
  );

  return [getRecordLogsTool];
}
