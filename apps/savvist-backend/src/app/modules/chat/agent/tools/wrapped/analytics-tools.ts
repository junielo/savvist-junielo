/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { calculateDaysUntilNextPayday } from '../../../../daily-metrics/calculations/todays-allowance';
import { cashflowProjection } from '../../analysis/cashflow-projection';
import { evaluateBasketAffordability } from '../../analysis/evaluate-basket-affordability';
import { estimateBurnRate } from '../../analysis/burn-rate';
import { spendingPattern } from '../../analysis/spending-pattern';
import { expenseCalendar } from '../../analysis/expense-calendar';
import { WrappedServiceToolsDeps } from './types';
import {
  getExpensesHelper,
  getDailyMetricsHelper,
  getRecordLogsHelper,
  getBalancesHelper,
  getProfileHelper,
} from '../helper';

export function getAnalyticsTools(deps: WrappedServiceToolsDeps) {
  const {
    expensesService,
    dailyMetricsService,
    recordLogsService,
    dashboardService,
    accountEntriesService,
    usersService,
    entryRecordsService,
    observability,
  } = deps;

  const expenseCalendarTool = tool(
    async ({ from, to }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        const expenses = await getExpensesHelper(
          userId,
          undefined,
          undefined,
          expensesService,
          usersService,
          deps.jevClient,
          observability,
        );
        const result = expenseCalendar({ expenses: (expenses as any).matched ?? [], from, to });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'expense_calendar',
      description:
        'Compute a chronological expense calendar of all actual recurring expense occurrences and bills due between a specified start date ("from") and end date ("to"). Uses real due dates (expanded via day of month, month filters, and end-of-month rules) rather than smoothed monthly estimates, returning sorted calendar events with dates, names, and amounts, along with the total amount due across the period.',
      schema: z.object({
        from: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format')
          .describe('Start date of the calendar range in YYYY-MM-DD format (inclusive, e.g., "2026-12-01")'),
        to: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format')
          .describe('End date of the calendar range in YYYY-MM-DD format (inclusive, e.g., "2026-12-31")'),
      }).passthrough(),
    }
  );

  const estimateBurnRateTool = tool(
    async ({ days }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { ok: false, error: { code: 'missing_user_data', message: 'User ID not found' } };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        const metrics = await getDailyMetricsHelper(userId, days ?? 90, dailyMetricsService, observability);
        const dailyRecords = (metrics as any).metrics?.map((m: any) => ({ day: m.day, spent: m.spentAmount ?? 0 })) ?? [];
        const result = estimateBurnRate({ dailyRecords });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'estimate_burn_rate',
      description:
        'Estimate the user\'s average daily burn rate, confidence level (low, medium, high), unusual large spending days (exceeding 2.5x the average burn rate), and assumptions based on historical daily spending metrics over a specified lookback period (default 90 days). Queries daily spending records and analyzes spending behavior for cashflow projection and financial health assessments.',
      schema: z.object({
        days: z
          .number()
          .min(1, 'Days must be at least 1')
          .max(365, 'Days cannot exceed 365')
          .optional()
          .describe('Number of past days of daily metrics to analyze (default: 90, range: 1-365)'),
      }).passthrough(),
    }
  );

  const spendingPatternTool = tool(
    async ({ days, groupBy }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) return { error: 'User ID not found' };
      try {
        const userId = new Types.ObjectId(userIdStr);
        const [expenses, logs] = await Promise.all([
          getExpensesHelper(userId, undefined, undefined, expensesService, usersService, deps.jevClient, observability),
          getRecordLogsHelper(userId, { limit: days ?? 30 }, recordLogsService, observability),
        ]);
        const result = spendingPattern({
          expenses: (expenses as any).matched ?? [],
          recordLogs: (logs as any).logs ?? [],
          groupBy,
        });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'spending_pattern',
      description: 'Analyze spending patterns, top categories, averages, and time-based groupings (dayOfWeek, nthWeek, month) to identify peak and quietest spending periods and answer when the user spends most.',
      schema: z.object({
        days: z
          .number()
          .optional()
          .describe('Number of days to analyze (default 30)'),
        groupBy: z
          .enum(['dayOfWeek', 'nthWeek', 'month'])
          .optional()
          .describe('Optional grouping dimension for spending patterns'),
      }).passthrough(),
    }
  );

  async function loadSafeToSpendInputs(userId: Types.ObjectId) {
    const [balances, profile] = await Promise.all([
      getBalancesHelper(userId, undefined, undefined, dashboardService, accountEntriesService, usersService, entryRecordsService, observability).catch(() => null),
      getProfileHelper(userId, usersService, observability).catch(() => null),
    ]);
    const cash = (balances as any)?.summary?.actualCash ?? (balances as any)?.total ?? 0;
    const income = profile?.netIncome ?? profile?.baseSalary ?? 0;
    const setAside = (profile as any)?.setAside ?? 0;
    const todayStr = new Date().toISOString().slice(0, 10);
    const daysUntilNextPayday = calculateDaysUntilNextPayday(
      todayStr,
      profile?.salaryDay1,
      profile?.salaryDay2
    ) || 15;
    return { cash, income, setAside, daysUntilNextPayday, todayStr };
  }

  const evaluateBasketAffordabilityTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) return { ok: false, error: { code: 'missing_user_data', message: 'User ID not found' } };
      try {
        const userId = new Types.ObjectId(userIdStr);
        const [balances, profile, dailyMetricsRes] = await Promise.all([
          getBalancesHelper(userId, undefined, undefined, dashboardService, accountEntriesService, usersService, entryRecordsService, observability).catch(() => null),
          getProfileHelper(userId, usersService, observability).catch(() => null),
          getDailyMetricsHelper(userId, 84, dailyMetricsService, observability).catch(() => null),
        ]);
        const currentCash = args.currentCash ?? (balances as any)?.summary?.actualCash;
        if (currentCash === undefined) {
          return { ok: false, error: { code: 'missing_user_data', message: 'User cash balance not found' } };
        }
        const today = profile?.today ?? new Date().toISOString().split('T')[0];
        const metricsList = (dailyMetricsRes as any)?.metrics ?? [];
        const historicalMetrics = metricsList.map((m: any) => ({
          day: m.day,
          actualCash: m.actualCash,
        }));

        const result = evaluateBasketAffordability({
          items: args.items ?? [],
          currentCash,
          today,
          historicalMetrics,
        });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'evaluate_basket_affordability',
      description:
        'Evaluate the financial affordability of a shopping basket or list of multiple items using historical daily metrics (actualCash) and day-of-week seasonality. Projects post-purchase daily cashflow, detects cash crunches/overdrafts, and returns verdicts (safe, tight, not_safe), lowest projected balance, shortfall, earliest safe recovery date, partial affordable basket suggestions, and confidence scores.',
      schema: z.object({
        items: z
          .array(
            z.object({
              name: z.string().describe('Name or description of the item in the basket'),
              amount: z.number().min(0, 'Item amount must be non-negative').describe('Cost or price of the item'),
            })
          )
          .describe('List of items in the basket to evaluate'),
        currentCash: z
          .number()
          .min(0)
          .optional()
          .describe('Optional override for current available cash; defaults to user actual cash balance'),
      }).passthrough(),
    }
  );

  const getSafeSpendingRangeTool = tool(
    async ({ days }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) return { ok: false, error: { code: 'missing_user_data', message: 'User ID not found' } };
      try {
        const userId = new Types.ObjectId(userIdStr);
        const { cash, income, setAside, daysUntilNextPayday } = await loadSafeToSpendInputs(userId);
        if (cash === undefined || income === undefined || income === 0) {
          return { ok: false, error: { code: 'missing_user_data', message: 'User cash balances or income profile not configured' } };
        }

        const S = Math.max(0, Math.min(income / 2, cash) - setAside);
        const allowanceBefore = daysUntilNextPayday > 0 ? S / daysUntilNextPayday : 0;
        const maxDays = Math.min(days, daysUntilNextPayday);
        const rangeMax = Math.round(allowanceBefore * maxDays * 100) / 100;

        return {
          ok: true,
          data: {
            verdict: 'safe',
            S: Math.round(S * 100) / 100,
            allowanceBefore: Math.round(allowanceBefore * 100) / 100,
            safeRange: { min: 0, max: rangeMax },
            daysUntilNextPayday,
          },
        };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'get_safe_spending_range',
      description:
        'Calculate safe spending ranges and daily allowance over a specific number of days (1-365).',
      schema: z.object({
        days: z
          .number()
          .int()
          .min(1)
          .max(365)
          .describe('Number of days for safe spending range calculation'),
      }),
    }
  );

  const cashflowProjectionTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) return { ok: false, error: { code: 'missing_user_data', message: 'User ID not found' } };
      try {
        const userId = new Types.ObjectId(userIdStr);
        const [balances, profile, expenses, dailyMetricsRes] = await Promise.all([
          getBalancesHelper(userId, undefined, undefined, dashboardService, accountEntriesService, usersService, entryRecordsService, observability).catch(() => null),
          getProfileHelper(userId, usersService, observability).catch(() => null),
          getExpensesHelper(userId, undefined, undefined, expensesService, usersService, deps.jevClient, observability).catch(() => null),
          getDailyMetricsHelper(userId, 84, dailyMetricsService, observability).catch(() => null),
        ]);
        const opening = (balances as any)?.summary?.actualCash ?? (balances as any)?.total;
        const income = profile?.baseSalary ?? profile?.netIncome;
        if (opening === undefined || opening === null || income === undefined || income === null) {
          return {
            ok: false,
            error: {
              code: 'missing_user_data',
              message: 'User cash balance and base salary/income profile must be configured before running cashflow projections.',
            },
          };
        }
        const salaryDays = [profile?.salaryDay1, profile?.salaryDay2].filter((d): d is number => typeof d === 'number');
        const resolvedSalaryDays = salaryDays.length > 0 ? salaryDays : [15, 30];
        
        const setAside = args.includeSavingsSetAside
          ? ((profile as any)?.savingsSetAside ?? (profile as any)?.setAside ?? 0)
          : 0;
        
        const whatIfInflows = Array.isArray(args.extraInflows)
          ? args.extraInflows.map((i: any) => ({
              date: i.date,
              amount: i.amount,
              description: i.label ?? 'Extra inflow',
            }))
          : undefined;

        const livingPerDay = typeof args.livingPerDay === 'number' ? args.livingPerDay : undefined;
        const metricsList = (dailyMetricsRes as any)?.metrics ?? [];
        const historicalMetrics = metricsList.map((m: any) => ({
          day: m.day,
          actualCash: m.actualCash,
        }));

        const result = cashflowProjection({
          fromDate: args.from,
          toDate: args.to,
          openingBalance: opening,
          netSalaryMonthly: income,
          salaryDays: resolvedSalaryDays,
          expenses: ((expenses as any)?.matched ?? []).map((e: any) => ({
            name: e.name,
            amount: e.amount,
            dayOfMonth: e.dayOfMonth,
          })),
          setAside,
          whatIfInflows,
          livingPerDay,
          historicalMetrics,
        });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'cashflow_projection',
      description: 'Project daily cashflow, liquid balances, and lowest balance point over a specified date range (from, to). Automatically incorporates user opening cash, monthly base salary, recurring expenses, and supports what-if inflows (extraInflows), custom daily living spend (livingPerDay), and savings set-aside options.',
      schema: z.object({
        from: z.string().describe('Start date for the projection in YYYY-MM-DD format'),
        to: z.string().describe('End date for the projection in YYYY-MM-DD format'),
        extraInflows: z.array(
          z.object({
            date: z.string().describe('Date of extra cash inflow in YYYY-MM-DD format'),
            amount: z.number().describe('Amount of extra cash inflow'),
            label: z.string().describe('Description or label for the extra inflow'),
          })
        ).optional().describe('Optional what-if extra cash inflows during the projection period'),
        livingPerDay: z.number().optional().describe('Optional custom daily living spend override'),
        includeSavingsSetAside: z.boolean().optional().describe('Whether to include savings set-aside in the projection calculation'),
      }).passthrough(),
    }
  );

  const compareScenariosTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { ok: false, error: { code: 'missing_user_data', message: 'User ID not found' } };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        const [balances, profile, expenses, dailyMetricsRes] = await Promise.all([
          getBalancesHelper(userId, undefined, undefined, dashboardService, accountEntriesService, usersService, entryRecordsService, observability).catch(() => null),
          getProfileHelper(userId, usersService, observability).catch(() => null),
          getExpensesHelper(userId, undefined, undefined, expensesService, usersService, deps.jevClient, observability).catch(() => null),
          getDailyMetricsHelper(userId, 84, dailyMetricsService, observability).catch(() => null),
        ]);

        const opening = (balances as any)?.summary?.actualCash ?? (balances as any)?.total;
        const income = profile?.baseSalary ?? profile?.netIncome;
        if (opening === undefined || opening === null || income === undefined || income === null) {
          return {
            ok: false,
            error: {
              code: 'missing_user_data',
              message: 'User cash balance and base salary/income profile must be configured before comparing scenarios.',
            },
          };
        }

        const today = profile?.today ?? new Date().toISOString().slice(0, 10);
        const salaryDays = [profile?.salaryDay1, profile?.salaryDay2].filter((d): d is number => typeof d === 'number');
        const resolvedSalaryDays = salaryDays.length > 0 ? salaryDays : [15, 30];
        const expensesList = ((expenses as any)?.matched ?? []).map((e: any) => ({
          name: e.name,
          amount: e.amount,
          dayOfMonth: e.dayOfMonth,
        }));
        const metricsList = (dailyMetricsRes as any)?.metrics ?? [];
        const historicalMetrics = metricsList.map((m: any) => ({
          day: m.day,
          actualCash: m.actualCash,
        }));

        const scenariosInput = args.scenarios ?? [];
        const scenarios = scenariosInput.map((s: any) => {
          const totalAmount = Array.isArray(s.amounts) ? s.amounts.reduce((a: number, b: number) => a + b, 0) : 0;
          const deadline = s.deadline ?? new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
          
          const includeSavings = s.allowSavings ?? args.includeSavings ?? false;
          const setAside = includeSavings ? ((profile as any)?.savingsSetAside ?? (profile as any)?.setAside ?? 0) : 0;

          const whatIfInflows = [{
            date: deadline,
            amount: -totalAmount,
            description: `Scenario cost: ${s.label}`,
          }];

          const proj = cashflowProjection({
            fromDate: today,
            toDate: deadline,
            openingBalance: opening,
            netSalaryMonthly: income,
            salaryDays: resolvedSalaryDays,
            expenses: expensesList,
            setAside,
            whatIfInflows,
            historicalMetrics,
          });

          const minLiquid = proj.lowestPoint.balance;
          const endLiquid = proj.endPosition;
          const verdict = minLiquid >= 0 ? 'affordable' : 'shortfall';
          const gap = minLiquid < 0 ? Math.abs(minLiquid) : 0;

          return {
            label: s.label,
            verdict,
            endLiquid,
            minLiquid,
            gap,
            amounts: s.amounts ?? [],
            deadline,
          };
        });

        const affordableScenarios = scenarios.filter((s: any) => s.verdict === 'affordable');
        let recommended: string | undefined;
        if (affordableScenarios.length > 0) {
          recommended = affordableScenarios.reduce((prev: any, curr: any) => curr.endLiquid > prev.endLiquid ? curr : prev).label;
        } else if (scenarios.length > 0) {
          recommended = scenarios.reduce((prev: any, curr: any) => curr.gap < prev.gap ? curr : prev).label;
        }

        return {
          ok: true,
          data: {
            scenarios,
            recommendation: recommended ? `Recommended scenario: ${recommended}` : 'Scenario analysis complete',
          },
        };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'compare_scenarios',
      description:
        'Compare multiple financial, budgeting, or purchase scenarios side by side against the user\'s live financial state (available cash, income, recurring expenses, and savings policy). Evaluates scenarios across liquid balances, affordability verdicts, minimum liquid points, gaps, and produces a code-rule-based recommendation.',
      schema: z.object({
        scenarios: z
          .array(
            z.object({
              label: z.string().describe('Descriptive label for the scenario (e.g., "Buy all now", "Phase by priority", "Skip optional parts")'),
              amounts: z.array(z.number().min(0, 'Amount must be non-negative')).describe('Array of financial amounts or item costs associated with this scenario'),
              deadline: z.string().optional().describe('Optional target deadline date for the scenario in YYYY-MM-DD format'),
              allowSavings: z.boolean().optional().describe('Optional flag whether savings are allowed for this scenario'),
            })
          )
          .min(1, 'At least one scenario must be provided for comparison')
          .describe('Array of financial scenarios to compare side by side'),
        includeSavings: z.boolean().optional().describe('Optional flag whether savings set-aside is included globally for comparison'),
      }).passthrough(),
    }
  );

  return [
    expenseCalendarTool,
    estimateBurnRateTool,
    spendingPatternTool,
    evaluateBasketAffordabilityTool,
    getSafeSpendingRangeTool,
    cashflowProjectionTool,
    compareScenariosTool,
  ];
}
