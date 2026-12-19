/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import {
  getProfileHelper,
  getAllowanceHelper,
  updateSalaryHelper,
} from '../helper';

export function getWrappedProfileTools(deps: WrappedServiceToolsDeps) {
  const { usersService, dailyMetricsService, observability } = deps;

  const getProfileTool = tool(
    async (_, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await getProfileHelper(userId, usersService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_profile',
      description:
        "Retrieve the user's comprehensive financial and personal profile, including display name, base salary, net monthly income, salary payday schedule (salaryDay1, salaryDay2), employment status, currency, user time zone, and localized current date (today). Useful for checking income, paydays, currency, and date context without derivation.",
      schema: z.object({}),
    }
  );

  const getAllowanceTool = tool(
    async ({ date }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await getAllowanceHelper(userId, date, dailyMetricsService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_allowance',
      description:
        "Calculate and retrieve the daily spending allowance (budget per day) for today or a specific date, computed dynamically from the user's base salary, actual cash balances, and payday schedule. Useful for determining how much money is available to spend per day.",
      schema: z.object({
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
          .optional()
          .describe('Optional target date in YYYY-MM-DD format for which to calculate the allowance (defaults to today if omitted)'),
      }),
    }
  );

  const updateBaseSalaryTool = tool(
    async ({ baseSalary, isUnemployed }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await updateSalaryHelper(userId, { baseSalary, isUnemployed }, usersService, observability);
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
    getProfileTool,
    getAllowanceTool,
    updateBaseSalaryTool,
  ];
}
