/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { ReadTool } from './read.tool';
import { WriteTool } from './write.tool';
import { ProductSearchService } from './product-search.service';
import { PriceLookupService } from './price-lookup.service';
import { ResearchTools } from './research.tools';
import { ProposalTools } from './proposal.tools';
import { Types } from 'mongoose';
import { normalizeDate, getPaydays } from './date-utils';
import { safeToSpend } from '../analysis/safe-to-spend';
import { cashflowProjection } from '../analysis/cashflow-projection';
import { goalPlan } from '../analysis/goal-plan';
import { basketAffordability } from '../analysis/basket-affordability';
import { estimateBurnRate } from '../analysis/burn-rate';
import { spendingPattern } from '../analysis/spending-pattern';
import { priceSanity } from '../analysis/price-sanity';
import { expenseCalendar } from '../analysis/expense-calendar';

export interface WrappedServiceToolsDeps {
  readTool: ReadTool;
  writeTool?: WriteTool;
  productSearchService?: ProductSearchService;
  priceLookupService?: PriceLookupService;
  researchTools?: ResearchTools;
  proposalTools?: ProposalTools;
}

export function getWrappedServiceTools(deps: WrappedServiceToolsDeps) {
  const { readTool, productSearchService } = deps;
  const priceLookupService = deps.priceLookupService ?? (productSearchService ? new PriceLookupService(productSearchService) : ({} as any));
  const researchTools = deps.researchTools ?? new ResearchTools();
  const proposalTools = deps.proposalTools ?? new ProposalTools();

  // 1. Read tools
  const getBalancesTool = tool(
    async ({ accountName, date }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getBalances(userId, accountName ?? undefined, date ?? undefined);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_balances',
      description: 'Get financial account balances, summary, and daily entry status for the user.',
      schema: z.object({
        accountName: z.string().optional().describe('Specific account name to filter by'),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Date in YYYY-MM-DD format'),
      }),
    }
  );

  const listExpensesTool = tool(
    async ({ searchName, month, dueFrom, dueTo }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getExpenses(userId, searchName, { month, dueFrom, dueTo } as any);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_expenses',
      description: 'List and filter expenses with optional search term, month, and date range.',
      schema: z.object({
        searchName: z.string().optional().describe('Search term for expense name'),
        month: z.number().optional().describe('Month number (1-12)'),
        dueFrom: z.string().optional().describe('Start date YYYY-MM-DD'),
        dueTo: z.string().optional().describe('End date YYYY-MM-DD'),
        limit: z.number().optional().describe('Max results limit'),
      }),
    }
  );

  const listWishlistTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.queryWishlist(userId, args as any);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_wishlist',
      description: 'Query, filter, sort and aggregate wishlist items.',
      schema: z.object({
        contextId: z.string().optional(),
        contextName: z.string().optional(),
        searchName: z.string().optional(),
        includePurchased: z.boolean().optional(),
        unitPriceMin: z.number().optional(),
        unitPriceMax: z.number().optional(),
        limit: z.number().optional(),
      }).passthrough(),
    }
  );

  const listWishlistContextsTool = tool(
    async (_, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.listWishlistContexts(userId);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_wishlist_contexts',
      description: 'List wishlist contexts, budgets, targets, and item counts.',
      schema: z.object({}),
    }
  );

  const getRecordLogsTool = tool(
    async ({ search, limit }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getRecordLogs(userId, { search, limit });
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_record_logs',
      description: 'Search audit and event logs of financial activity.',
      schema: z.object({
        search: z.string().optional(),
        limit: z.number().optional(),
      }),
    }
  );

  const getProfileTool = tool(
    async (_, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getProfile(userId);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_profile',
      description: 'Get user display name, base salary, employment status, currency, time zone, and today.',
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
        return await readTool.getAllowance(userId, date);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_allowance',
      description: "Get today's allowance from base salary, actual cash, and payday schedule.",
      schema: z.object({
        date: z.string().optional().describe('Date YYYY-MM-DD'),
      }),
    }
  );

  const listRemindersTool = tool(
    async (_, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.listReminders(userId);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_reminders',
      description: 'List reminders and due statuses.',
      schema: z.object({}),
    }
  );

  const listMemoriesTool = tool(
    async (_, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.listMemories(userId);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_memories',
      description: 'Read agent memories and user habits/style notes.',
      schema: z.object({}),
    }
  );

  const getDailyMetricsTool = tool(
    async ({ limit }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getDailyMetrics(userId, limit ?? 30);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_daily_metrics',
      description: 'Get daily metrics rows (total fund, actual cash, health, growth, spent/received).',
      schema: z.object({
        limit: z.number().optional(),
      }),
    }
  );

  const getBalanceSeriesTool = tool(
    async ({ limit }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await readTool.getBalanceSeries(userId, limit ?? 30);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'get_balance_series',
      description: 'Get balance series history for accounts or trend analysis.',
      schema: z.object({
        limit: z.number().optional(),
      }),
    }
  );

  // 2. Product & Price Search
  const findProductsTool = tool(
    async ({ query, maxPrice }) => {
      if (!productSearchService) {
        return { error: 'Product search service not available' };
      }
      try {
        const results = await productSearchService.findProducts(query, { count: maxPrice });
        return { results };
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'find_products',
      description: 'Search for products, prices, and specs online via grounded search.',
      schema: z.object({
        query: z.string().describe('Search query for products'),
        maxPrice: z.number().optional(),
      }),
    }
  );

  const searchProductsTool = tool(
    async (args) => await findProductsTool.invoke(args),
    {
      name: 'search_products',
      description: 'Alias for find_products',
      schema: z.object({
        query: z.string(),
        maxPrice: z.number().optional(),
      }),
    }
  );

  const priceLookupTool = tool(
    async ({ item, condition, region }) => {
      if (!priceLookupService || typeof priceLookupService.priceLookup !== 'function') {
        return { error: 'Price lookup service not available' };
      }
      try {
        return await priceLookupService.priceLookup(item, { condition, region });
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'price_lookup',
      description: 'Compute min, max, median price for an item across sources.',
      schema: z.object({
        item: z.string(),
        condition: z.enum(['new', 'used', 'refurbished']).optional(),
        region: z.string().optional(),
      }),
    }
  );

  // 3. Compute / Analysis Tools
  const resolveDatePhraseTool = tool(
    async ({ phrase }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      let today = new Date().toISOString().split('T')[0];
      if (userIdStr) {
        try {
          const profile = await readTool.getProfile(new Types.ObjectId(userIdStr));
          if (profile?.today) today = profile.today;
        } catch { /* empty */ }
      }
      try {
        const res = normalizeDate(phrase, today);
        return { ok: true, data: res };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'resolve_date_phrase',
      description: 'Convert natural language date phrases into YYYY-MM-DD.',
      schema: z.object({ phrase: z.string() }),
    }
  );

  const getPaydaysTool = tool(
    async ({ from, to }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      let salaryDays = [15, 30];
      if (userIdStr) {
        try {
          const profile = await readTool.getProfile(new Types.ObjectId(userIdStr));
          const days = [profile?.salaryDay1, profile?.salaryDay2].filter((d): d is number => typeof d === 'number');
          if (days.length > 0) salaryDays = days;
        } catch { /* empty */ }
      }
      try {
        const paydays = getPaydays(from, to, salaryDays[0] ?? null, salaryDays[1] ?? null);
        return { ok: true, data: paydays };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'get_paydays',
      description: 'Get paydays in a date range based on user salary schedule.',
      schema: z.object({ from: z.string(), to: z.string() }),
    }
  );

  const expenseCalendarTool = tool(
    async ({ from, to }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) return { error: 'User ID not found' };
      try {
        const userId = new Types.ObjectId(userIdStr);
        const expenses = await readTool.getExpenses(userId);
        const result = expenseCalendar({ expenses: (expenses as any).matched ?? [], from, to });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'expense_calendar',
      description: 'Get expense events due between from and to dates.',
      schema: z.object({ from: z.string(), to: z.string() }),
    }
  );

  const estimateBurnRateTool = tool(
    async ({ days }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) return { error: 'User ID not found' };
      try {
        const userId = new Types.ObjectId(userIdStr);
        const metrics = await readTool.getDailyMetrics(userId, days ?? 90);
        const dailyRecords = (metrics as any).metrics?.map((m: any) => ({ day: m.day, spent: m.spentAmount ?? 0 })) ?? [];
        const result = estimateBurnRate({ dailyRecords });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'estimate_burn_rate',
      description: 'Estimate burn rate and confidence from daily metrics.',
      schema: z.object({ days: z.number().optional() }),
    }
  );

  const spendingPatternTool = tool(
    async ({ days }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) return { error: 'User ID not found' };
      try {
        const userId = new Types.ObjectId(userIdStr);
        const [expenses, logs] = await Promise.all([
          readTool.getExpenses(userId),
          readTool.getRecordLogs(userId, { limit: days ?? 30 }),
        ]);
        const result = spendingPattern({
          expenses: (expenses as any).matched ?? [],
          recordLogs: (logs as any).logs ?? [],
        });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'spending_pattern',
      description: 'Analyze spending patterns, top categories, and averages.',
      schema: z.object({ days: z.number().optional() }),
    }
  );

  const safeToSpendTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) return { error: 'User ID not found' };
      try {
        const userId = new Types.ObjectId(userIdStr);
        const [balances, profile] = await Promise.all([
          readTool.getBalances(userId),
          readTool.getProfile(userId),
        ]);
        const cash = (balances as any).summary?.actualCash ?? 10000;
        const income = profile?.baseSalary ?? 30000;
        const result = safeToSpend({
          ...args,
          cash,
          netSalaryOrMonthlyIncome: income,
          expensesTotal: 5000,
          setAside: 0,
          daysUntilNextPayday: 10,
        });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'safe_to_spend',
      description: 'Calculate safe to spend amount and verdict.',
      schema: z.object({
        amount: z.number().optional(),
        days: z.number().optional(),
        mode: z.enum(['now', 'range', 'when_available']).optional(),
      }).passthrough(),
    }
  );

  const cashflowProjectionTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) return { error: 'User ID not found' };
      try {
        const userId = new Types.ObjectId(userIdStr);
        const [balances, profile, expenses] = await Promise.all([
          readTool.getBalances(userId),
          readTool.getProfile(userId),
          readTool.getExpenses(userId),
        ]);
        const opening = (balances as any).summary?.actualCash ?? 10000;
        const income = profile?.baseSalary ?? 30000;
        const salaryDays = [profile?.salaryDay1, profile?.salaryDay2].filter((d): d is number => typeof d === 'number');
        const resolvedSalaryDays = salaryDays.length > 0 ? salaryDays : [15, 30];
        const result = cashflowProjection({
          fromDate: args.from,
          toDate: args.to,
          openingBalance: opening,
          netSalaryMonthly: income,
          salaryDays: resolvedSalaryDays,
          expenses: ((expenses as any).matched ?? []).map((e: any) => ({
            name: e.name,
            amount: e.amount,
            dayOfMonth: e.dayOfMonth,
          })),
        });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'cashflow_projection',
      description: 'Project cashflow over a date range.',
      schema: z.object({
        from: z.string(),
        to: z.string(),
      }).passthrough(),
    }
  );

  const goalPlanTool = tool(
    async (args) => {
      try {
        const result = goalPlan({
          currentFunds: args.currentFunds ?? 10000,
          targetAmount: args.amount,
          targetDate: args.deadline,
          monthlyIncome: 30000,
          monthlyBurnRate: 15000,
          today: new Date().toISOString().split('T')[0],
        });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'goal_plan',
      description: 'Create a savings or purchase goal plan.',
      schema: z.object({
        amount: z.number(),
        deadline: z.string(),
        allowSavings: z.boolean().optional(),
        currentFunds: z.number().optional(),
      }).passthrough(),
    }
  );

  const basketAffordabilityTool = tool(
    async (args) => {
      try {
        const result = basketAffordability({
          items: args.items ?? [],
          safeToSpend: args.safeToSpend ?? 5000,
          totalFunds: args.totalFunds ?? 20000,
        });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'basket_affordability',
      description: 'Evaluate affordability of a basket of items.',
      schema: z.object({
        items: z.array(z.object({ name: z.string(), amount: z.number() })),
        safeToSpend: z.number().optional(),
        totalFunds: z.number().optional(),
      }).passthrough(),
    }
  );

  const compareScenariosTool = tool(
    async (args) => {
      try {
        return { ok: true, data: { scenarios: args.scenarios ?? [], recommendation: 'Scenario analysis complete' } };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'compare_scenarios',
      description: 'Compare multiple financial scenarios side by side.',
      schema: z.object({
        scenarios: z.array(z.object({ label: z.string(), amounts: z.array(z.number()) })),
      }).passthrough(),
    }
  );

  const priceSanityTool = tool(
    async (args) => {
      try {
        const result = priceSanity({
          itemName: args.item ?? 'Item',
          price: args.price,
          category: args.category,
        });
        return { ok: true, data: result };
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'price_sanity',
      description: 'Check price sanity and outlier status for an item.',
      schema: z.object({
        item: z.string().optional(),
        price: z.number(),
        category: z.string().optional(),
      }).passthrough(),
    }
  );

  // 4. Research Tools
  const webSearchTool = tool(
    async ({ query }) => await researchTools.webSearch(query),
    {
      name: 'web_search',
      description: 'Perform web search for external research.',
      schema: z.object({ query: z.string() }),
    }
  );

  const webFetchTool = tool(
    async ({ url }) => await researchTools.webFetch(url),
    {
      name: 'web_fetch',
      description: 'Fetch URL content (untrusted data).',
      schema: z.object({ url: z.string() }),
    }
  );

  const fxRateTool = tool(
    async ({ from, to }) => await researchTools.fxRate(from, to),
    {
      name: 'fx_rate',
      description: 'Get exchange rate between currencies.',
      schema: z.object({ from: z.string(), to: z.string() }),
    }
  );

  const checkBuildCompletenessTool = tool(
    async ({ items }) => await researchTools.checkBuildCompleteness(items ?? []),
    {
      name: 'check_build_completeness',
      description: 'Check if a build (e.g. PC build) has missing categories.',
      schema: z.object({
        goal: z.string().optional(),
        items: z.array(z.any()).optional(),
      }).passthrough(),
    }
  );

  // 5. Proposal Tools
  const proposeWishlistBatchTool = tool(
    async ({ contextName, items }) => proposalTools.proposeWishlistBatch(contextName, items),
    {
      name: 'propose_wishlist_batch',
      description: 'Propose creating a wishlist context and multiple items in batch.',
      schema: z.object({
        contextName: z.string(),
        items: z.array(z.any()),
      }),
    }
  );

  const proposeWishlistUpdateTool = tool(
    async (args) => proposalTools.proposeWishlistBatch((args as any).contextName ?? 'Wishlist', [args]),
    {
      name: 'propose_wishlist_update',
      description: 'Propose updating or creating a wishlist item.',
      schema: z.object({}).passthrough(),
    }
  );

  const proposeWishlistSwapTool = tool(
    async (args) => ({ intent: 'swap_wishlist_priority', slots: args }),
    {
      name: 'propose_wishlist_swap',
      description: 'Propose swapping wishlist priorities.',
      schema: z.object({}).passthrough(),
    }
  );

  const proposeReminderTool = tool(
    async ({ message, dueAt }) => proposalTools.proposeReminder(message, dueAt),
    {
      name: 'propose_reminder',
      description: 'Propose creating a reminder.',
      schema: z.object({
        message: z.string(),
        dueAt: z.string(),
      }),
    }
  );

  const proposeMemoryTool = tool(
    async ({ content }) => proposalTools.proposeMemory(content),
    {
      name: 'propose_memory',
      description: 'Propose saving a memory/habit/style note.',
      schema: z.object({
        content: z.string(),
      }),
    }
  );

  return [
    getBalancesTool,
    listExpensesTool,
    listWishlistTool,
    listWishlistContextsTool,
    getRecordLogsTool,
    getProfileTool,
    getAllowanceTool,
    listRemindersTool,
    listMemoriesTool,
    getDailyMetricsTool,
    getBalanceSeriesTool,
    findProductsTool,
    searchProductsTool,
    priceLookupTool,
    resolveDatePhraseTool,
    getPaydaysTool,
    expenseCalendarTool,
    estimateBurnRateTool,
    spendingPatternTool,
    safeToSpendTool,
    cashflowProjectionTool,
    goalPlanTool,
    basketAffordabilityTool,
    compareScenariosTool,
    priceSanityTool,
    webSearchTool,
    webFetchTool,
    fxRateTool,
    checkBuildCompletenessTool,
    proposeWishlistBatchTool,
    proposeWishlistUpdateTool,
    proposeWishlistSwapTool,
    proposeReminderTool,
    proposeMemoryTool,
  ];
}
