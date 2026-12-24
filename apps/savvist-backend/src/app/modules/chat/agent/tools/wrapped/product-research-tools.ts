/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { PriceLookupService } from '../price-lookup.service';
import { normalizeDate, getPaydays } from '../date-utils';
import { WrappedServiceToolsDeps } from './types';
import { getProfileHelper, fxRateHelper } from '../helper';

export function getProductResearchTools(deps: WrappedServiceToolsDeps) {
  const { productSearchService, usersService, observability } = deps;
  const priceLookupService = deps.priceLookupService ?? (productSearchService ? new PriceLookupService(productSearchService) : ({} as any));

  const researchProductTool = tool(
    async ({ mode, query, item, maxPrice, count, condition, region }) => {
      const target = query ?? item;
      const effectiveMode = mode ?? (condition ? 'price_stats' : (maxPrice !== undefined || count !== undefined ? 'search' : 'search'));
      const effectiveRegion = region ?? 'PH';

      if (!target) {
        return { ok: false, error: { code: 'invalid_args', message: 'Product query or item name is required' } };
      }

      try {
        if (effectiveMode === 'search') {
          if (!productSearchService || typeof productSearchService.findProducts !== 'function') {
            return { ok: false, error: { code: 'service_unavailable', message: 'Product search service not available' } };
          }
          const results = await productSearchService.findProducts(target, { maxPrice, count, region: effectiveRegion });
          return { ok: true, data: { results } };
        } else {
          if (!priceLookupService || typeof priceLookupService.priceLookup !== 'function') {
            return { ok: false, error: { code: 'service_unavailable', message: 'Price lookup service not available' } };
          }
          const stats = await priceLookupService.priceLookup(target, { condition, region: effectiveRegion });
          return { ok: true, data: stats };
        }
      } catch (err: any) {
        return { ok: false, error: { code: 'invalid_args', message: err?.message ?? String(err) } };
      }
    },
    {
      name: 'research_product',
      description:
        'Research products for shopping and wishlist affordability checks. Supports mode: "search" (find products, current market prices, specs via search) or "price_stats" (statistical price metrics like min, max, median, offer count). Supports optional query/item, maxPrice, count, condition ("new", "used", "refurbished"), and region (default "PH").',
      schema: z.object({
        mode: z
          .enum(['search', 'price_stats'])
          .optional()
          .describe('Research mode: "search" for product search or "price_stats" for price metrics lookup (default: "search")'),
        query: z
          .string()
          .optional()
          .describe('Product search query or item name/model to research (e.g., "Sony WH-1000XM5", "RTX 4060")'),
        item: z
          .string()
          .optional()
          .describe('Alternative alias for product name or model'),
        maxPrice: z
          .number()
          .optional()
          .describe('Optional maximum budget / price filter'),
        count: z
          .number()
          .int()
          .min(1)
          .max(20)
          .optional()
          .describe('Optional maximum number of search results (default 5, max 20)'),
        condition: z
          .enum(['new', 'used', 'refurbished'])
          .optional()
          .describe('Optional product condition filter ("new", "used", "refurbished")'),
        region: z
          .string()
          .optional()
          .describe('Optional region code (default "PH")'),
      }).passthrough(),
    }
  );

  const resolveDatePhraseTool = tool(
    async ({ phrase }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      let today = new Date().toISOString().split('T')[0];
      if (userIdStr) {
        try {
          const profile = await getProfileHelper(new Types.ObjectId(userIdStr), usersService, observability);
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
      description:
        'Convert natural language date phrases (such as relative terms like "today", "tomorrow", "in 3 days", period boundaries like "end of this month", "end of this year", or explicit dates like "Nov 15", "15 Nov 2026", "11/15/2026") into standardized YYYY-MM-DD ISO date strings based on the user\'s local date context. Use this tool whenever you need to interpret user-provided date expressions before invoking data retrieval or action tools.',
      schema: z.object({
        phrase: z
          .string()
          .min(1, 'Date phrase cannot be empty')
          .describe('Natural language date phrase to resolve into YYYY-MM-DD format (e.g., "today", "tomorrow", "in 5 days", "end of month", "Nov 15", "2026-11-15")'),
      }),
    }
  );

  const getPaydaysTool = tool(
    async ({ from, to }, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      let salaryDays = [15, 30];
      if (userIdStr) {
        try {
          const profile = await getProfileHelper(new Types.ObjectId(userIdStr), usersService, observability);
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
      description:
        'Compute all scheduled paydays within a given date range (from and to in YYYY-MM-DD format). Automatically retrieves the user\'s salary days from their profile configuration (falling back to days 15 and 30 if not set), handling end-of-month clamping correctly. Returns a list of payday date objects.',
      schema: z.object({
        from: z
          .string()
          .min(1, 'Start date cannot be empty')
          .describe('Start date of the range in YYYY-MM-DD format (e.g., "2026-02-01")'),
        to: z
          .string()
          .min(1, 'End date cannot be empty')
          .describe('End date of the range in YYYY-MM-DD format (e.g., "2026-02-28")'),
      }),
    }
  );

  const fxRateTool = tool(
    async ({ from, to }) => await fxRateHelper(from, to),
    {
      name: 'fx_rate',
      description:
        'Retrieve the exchange rate and conversion factor between two currency codes (e.g., USD to PHP, PHP to USD). Useful when evaluating multi-currency purchase goals, travel budgets, or international pricing comparisons against the user\'s local currency.',
      schema: z.object({
        from: z
          .string()
          .min(3, 'Source currency code must be at least 3 characters')
          .max(3, 'Source currency code must be 3 characters')
          .describe('Source currency code (3-letter ISO 4217 code, e.g., "USD", "PHP")'),
        to: z
          .string()
          .min(3, 'Target currency code must be at least 3 characters')
          .max(3, 'Target currency code must be 3 characters')
          .describe('Target currency code (3-letter ISO 4217 code, e.g., "PHP", "USD")'),
      }).passthrough(),
    }
  );

  return [
    researchProductTool,
    resolveDatePhraseTool,
    getPaydaysTool,
    fxRateTool,
  ];
}
