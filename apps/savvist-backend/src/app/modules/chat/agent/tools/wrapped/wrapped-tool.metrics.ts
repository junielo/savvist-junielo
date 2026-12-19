/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import { getDailyMetricsHelper } from '../helper';

export function getWrappedMetricsTools(deps: WrappedServiceToolsDeps) {
  const { dailyMetricsService, observability } = deps;

  const getDailyMetricsTool = tool(
    async ({ limit }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await getDailyMetricsHelper(userId, limit ?? 30, dailyMetricsService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_daily_metrics',
      description:
        'Retrieve historical daily financial metrics trend rows (including total fund, actual cash, financial health score, growth rate, spent and received amounts, day of week, and gap days). Useful for tracking net worth progression, financial health, spending patterns, and long-term goal planning.',
      schema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(120)
          .optional()
          .describe('Optional maximum number of daily metrics trend rows to return (defaults to 30, maximum 120 rows)'),
      }),
    }
  );

  return [getDailyMetricsTool];
}
