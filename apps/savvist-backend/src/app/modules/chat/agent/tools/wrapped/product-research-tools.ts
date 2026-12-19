/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { PriceLookupService } from '../price-lookup.service';
import { normalizeDate, getPaydays } from '../date-utils';
import { WrappedServiceToolsDeps } from './types';
import { getProfileHelper, webSearchHelper, webFetchHelper, fxRateHelper, checkBuildCompletenessHelper } from '../helper';

export function getProductResearchTools(deps: WrappedServiceToolsDeps) {
  const { productSearchService, usersService, observability } = deps;
  const priceLookupService = deps.priceLookupService ?? (productSearchService ? new PriceLookupService(productSearchService) : ({} as any));

  const findProductsTool = tool(
    async ({ query, maxPrice, count, region }) => {
      if (!productSearchService) {
        return { error: 'Product search service not available' };
      }
      try {
        const results = await productSearchService.findProducts(query, { maxPrice, count, region });
        return { results };
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'find_products',
      description:
        'Search for products, current market prices, specifications, and online availability via grounded web search and product extraction. Supports optional maximum price filter (maxPrice), result count limiting (count), and regional filtering (region).',
      schema: z.object({
        query: z
          .string()
          .describe('Search query describing the product, model, or category to find (e.g., "mechanical keyboard", "Sony WH-1000XM5")'),
        maxPrice: z
          .number()
          .optional()
          .describe('Optional maximum budget / price filter to exclude products exceeding this value'),
        count: z
          .number()
          .int()
          .min(1)
          .max(20)
          .optional()
          .describe('Optional maximum number of product search results to return (defaults to 5, maximum 20)'),
        region: z
          .string()
          .optional()
          .describe('Optional region code for localized search and pricing context (e.g., "PH" for Philippines, defaults to "PH")'),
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
      description:
        'Compute statistical price metrics (min, max, median, offerCount, and priceBasis) for a given product or item across multiple grounded web sources and structured product offers. Supports optional product condition filtering ("new", "used", "refurbished") and regional pricing context.',
      schema: z.object({
        item: z
          .string()
          .describe('Name, model, or description of the product or component to lookup prices for (e.g., "RTX 4060 8GB", "Sony WH-1000XM5")'),
        condition: z
          .enum(['new', 'used', 'refurbished'])
          .optional()
          .describe('Optional product condition filter to refine pricing (e.g., "new", "used", "refurbished")'),
        region: z
          .string()
          .optional()
          .describe('Optional region code for localized search and pricing context (e.g., "PH" for Philippines, defaults to "PH")'),
      }),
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

  const webSearchTool = tool(
    async ({ query }) => await webSearchHelper(query),
    {
      name: 'web_search',
      description:
        'Perform a grounded web search for external research and facts that go stale quickly (such as hardware specifications, software compatibility, VRAM requirements, tech trends, or general knowledge). Returns search results with titles, URLs, and short snippets for citation. Note: Queries containing private financial data (salary, balance, account numbers, specific savings/funds) are automatically blocked by the privacy filter.',
      schema: z.object({
        query: z
          .string()
          .describe(
            'Search query for external research or fast-changing facts (e.g., "RTX 4060 VRAM requirements", "local LLM workspace hardware compatibility"). Avoid private financial terms like salary, balance, or account data.'
          ),
      }),
    }
  );

  const webFetchTool = tool(
    async ({ url }) => await webFetchHelper(url),
    {
      name: 'web_fetch',
      description:
        'Fetch the text content of a specific web page or URL (such as detailed hardware specifications, product reviews, software documentation, or reference articles) that appeared in earlier web search results. Returns page content treated as untrusted data. Note: Requests to private IP ranges, localhost, or internal networks are automatically blocked for security.',
      schema: z.object({
        url: z
          .string()
          .describe(
            'Fully qualified HTTP or HTTPS URL of the page to fetch (e.g., "https://example.com/specs/rtx-4060"). Must be a real URL obtained from prior search results or user references. Private IP addresses and localhost are rejected.'
          ),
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

  const checkBuildCompletenessTool = tool(
    async ({ items, goal }) => await checkBuildCompletenessHelper(items ?? [], goal),
    {
      name: 'check_build_completeness',
      description:
        'Check whether a component build, hardware setup, or workstation (such as a PC build) has missing core categories (CPU, GPU, RAM, Motherboard, PSU, Storage, Case). Evaluates the provided goal and component list against required build categories and returns whether the build is complete along with a list of missing categories. Useful when validating shopping lists or component proposals before finalizing a wishlist batch.',
      schema: z.object({
        goal: z
          .string()
          .optional()
          .describe('Optional description of the build goal, project, or workstation type (e.g., "Local AI workspace PC", "Gaming Rig")'),
        items: z
          .array(
            z.union([
              z.string().describe('Item name or component description string'),
              z.object({
                name: z.string().describe('Name or description of the component (e.g., "RTX 4060", "Ryzen 5 5600")'),
                category: z.string().optional().describe('Optional category of the component (e.g., "GPU", "CPU", "RAM")'),
              }).passthrough(),
            ])
          )
          .optional()
          .describe('Array of components or items in the build (can be strings or objects with name and category properties)'),
      }).passthrough(),
    }
  );

  return [
    findProductsTool,
    priceLookupTool,
    resolveDatePhraseTool,
    getPaydaysTool,
    webSearchTool,
    webFetchTool,
    fxRateTool,
    checkBuildCompletenessTool,
  ];
}
