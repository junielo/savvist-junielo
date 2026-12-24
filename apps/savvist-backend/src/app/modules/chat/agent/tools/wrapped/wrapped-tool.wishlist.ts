/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import {
  queryWishlistHelper,
  listWishlistContextsHelper,
  createWishlistHelper,
  manageWishlistHelper,
} from '../helper';

export function getWrappedWishlistTools(deps: WrappedServiceToolsDeps) {
  const { wishlistService, usersService, jevClient, observability } = deps;

  const listWishlistTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await queryWishlistHelper(userId, args as any, wishlistService, usersService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_wishlist',
      description:
        'Query, filter, and sort the user\'s wishlist items and purchasing commitments. Supports filtering by item name search, context ID or context name, purchase status (including purchased items), price range (unitPriceMin and unitPriceMax), advanced query filters, period tokens, and custom sorting. (Use aggregate_wishlist for totals, counts, or breakdowns by month/priority/status).',
      schema: z.object({
        searchName: z
          .string()
          .optional()
          .describe('Optional search term or name substring to filter wishlist items (e.g., "headset", "laptop", "qatar budget")'),
        contextId: z
          .string()
          .optional()
          .describe('Optional ID of a specific wishlist context / project to filter items'),
        contextName: z
          .string()
          .optional()
          .describe('Optional name of a specific wishlist context / project (e.g., "Local LLM Workspace", "Qatar Trip") to filter items'),
        includePurchased: z
          .boolean()
          .optional()
          .describe('Optional flag to include already purchased items (defaults to pending items only if omitted or false)'),
        unitPriceMin: z
          .number()
          .optional()
          .describe('Optional minimum price / amount filter to find items costing at least this amount'),
        unitPriceMax: z
          .number()
          .optional()
          .describe('Optional maximum price / amount filter to find items costing at most this amount'),
        limit: z
          .number()
          .optional()
          .describe('Optional maximum number of wishlist results to return (defaults to 10 if omitted)'),
        filters: z
          .array(
            z.object({
              field: z.enum(['amount', 'name', 'status', 'priority', 'createdAt', 'purchasedAt', 'contextId']),
              op: z.enum(['eq', 'lt', 'lte', 'gt', 'gte', 'between', 'contains', 'in']),
              value: z.any().optional().describe('Optional filter value'),
              valueTo: z.any().optional().describe('Optional upper filter value for between range'),
              values: z.array(z.string()).optional().describe('Optional array of filter values'),
            })
          )
          .optional()
          .describe('Optional advanced filter criteria array (field, operator, value/valueTo/values)'),
        period: z
          .object({
            field: z.enum(['createdAt', 'purchasedAt']),
            token: z.enum(['today', 'yesterday', 'last_7_days', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year']),
          })
          .optional()
          .describe('Optional time period token filter for item creation or purchase dates'),
        sort: z
          .object({
            field: z.enum(['amount', 'priority', 'name', 'createdAt', 'purchasedAt']),
            direction: z.enum(['asc', 'desc']),
          })
          .optional()
          .describe('Optional sort order configuration specifying field and direction'),
      }),
    }
  );

  const aggregateWishlistTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        const res = (await queryWishlistHelper(userId, { ...args, limit: 1 } as any, wishlistService, usersService, observability)) as any;
        return {
          totalMatched: res.aggregate?.totalMatched ?? res.totalMatched,
          pendingTotal: res.pendingTotal,
          aggregate: res.aggregate,
        };
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'aggregate_wishlist',
      description:
        'Compute aggregations, totals, counts, averages, min/max, or breakdowns by month, year, priority, or status for wishlist items.',
      schema: z.object({
        contextId: z.string().optional().describe('Optional wishlist context ID'),
        contextName: z.string().optional().describe('Optional wishlist context name'),
        includePurchased: z.boolean().optional().describe('Include purchased items (default false)'),
        period: z.object({
          field: z.enum(['createdAt', 'purchasedAt']),
          token: z.enum(['today', 'yesterday', 'last_7_days', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year']),
        }).optional(),
        aggregate: z.object({
          groupBy: z.enum(['month', 'year', 'priority', 'status']).optional(),
          dateField: z.enum(['purchasedAt', 'createdAt']).optional(),
          metric: z.enum(['sum', 'count', 'avg', 'min', 'max']).optional(),
        }).optional(),
      }),
    }
  );

  const listWishlistContextsTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await listWishlistContextsHelper(userId, args as any, wishlistService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_wishlist_contexts',
      description:
        'List, search, and filter the user\'s wishlist contexts, projects, budget categories, trips, or setups with optional search term, contextName filter, includeSummary flag (returning pending/purchased counts, totals, and stale price counts), and limit.',
      schema: z.object({
        searchName: z
          .string()
          .optional()
          .describe('Optional search term or name/description substring to filter wishlist contexts'),
        contextName: z
          .string()
          .optional()
          .describe('Optional specific wishlist context name filter'),
        includeSummary: z
          .boolean()
          .optional()
          .describe('Optional flag to include summary totals, pending/purchased counts, and stale price counts'),
        limit: z
          .number()
          .optional()
          .describe('Optional maximum number of results to return'),
      }),
    }
  );

  const createWishlistTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await createWishlistHelper(userId, args as any, wishlistService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'create_wishlist',
      description:
        'Create one or more wishlist items. Supports standalone item creation or batch creation under a wishlist context/project when contextName is provided.',
      schema: z.object({
        contextName: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe('Optional name of wishlist context/project for batch creation'),
        contextDescription: z
          .string()
          .optional()
          .describe('Optional description for the wishlist context'),
        items: z
          .array(
            z.object({
              name: z.string().trim().min(1).describe('Item name'),
              amount: z.number().min(0).describe('Item amount'),
              priority: z.string().optional().describe('Optional priority'),
              description: z.string().optional().describe('Optional description'),
            })
          )
          .optional()
          .describe('Array of wishlist items to create'),
        name: z.string().trim().min(1).optional().describe('Name of single wishlist item'),
        amount: z.number().min(0).optional().describe('Amount of single wishlist item'),
        priority: z.string().optional().describe('Priority of single wishlist item'),
        description: z.string().optional().describe('Description of single wishlist item'),
      }).refine((v) => (v.items && v.items.length > 0) || (v.name && v.amount !== undefined), {
        message: 'Provide either "items" array or both "name" and "amount"',
      }),
    }
  );

  const manageWishlistTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await manageWishlistHelper(userId, args as any, wishlistService, jevClient, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'manage_wishlist',
      description:
        'Manage wishlist items supporting actions: update, purchase, undo_purchase, swap, or delete.',
      schema: z.object({
        action: z
          .enum(['update', 'purchase', 'undo_purchase', 'swap', 'delete'])
          .describe('Action to perform ("update", "purchase", "undo_purchase", "swap", "delete")'),
        id: z.string().optional().describe('Optional item ID'),
        targetName: z.string().optional().describe('Target item name or search query'),
        newName: z.string().optional().describe('Optional new name for update'),
        amount: z.number().optional().describe('Optional new amount for update'),
        priority: z.string().optional().describe('Optional new priority for update'),
        status: z.enum(['pending', 'purchased']).optional().describe('Optional status update'),
        undo: z.boolean().optional().describe('Optional undo purchase flag'),
        item1Name: z.string().optional().describe('First item name for priority swap'),
        item2Name: z.string().optional().describe('Second item name for priority swap'),
      }).refine((v) => {
        if (v.action === 'swap') return Boolean(v.item1Name) && Boolean(v.item2Name);
        return Boolean(v.id) || Boolean(v.targetName);
      }, {
        message: 'Provide id or targetName (or item1Name and item2Name for swap action)',
      }),
    }
  );

  return [
    listWishlistTool,
    aggregateWishlistTool,
    listWishlistContextsTool,
    createWishlistTool,
    manageWishlistTool,
  ];
}
