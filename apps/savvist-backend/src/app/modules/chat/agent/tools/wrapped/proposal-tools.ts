/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import {
  proposeWishlistBatchHelper,
  proposeWishlistCreateHelper,
  proposeWishlistUpdateHelper,
  proposeWishlistPurchaseHelper,
  proposeWishlistDeleteHelper,
  proposeWishlistSwapHelper,
  proposeReminderHelper,
  proposeReminderUpdateHelper,
  proposeReminderCompleteHelper,
  proposeReminderDeleteHelper,
  proposeMemoryHelper,
  proposeForgetMemoryHelper,
} from '../helper';
import { WrappedServiceToolsDeps } from './types';

export function getProposalTools(_deps?: WrappedServiceToolsDeps) {
  const proposeWishlistBatchTool = tool(
    async ({ contextName, items }) => proposeWishlistBatchHelper(contextName, items),
    {
      name: 'propose_wishlist_batch',
      description:
        'Propose creating a new wishlist context (e.g., project, PC build, travel trip, or category) and multiple items in a single batch transaction. This generates a structured proposal with a confirmation summary table (item names, quantities/amounts, prices, priorities) before any database write occurs.',
      schema: z.object({
        contextName: z
          .string()
          .min(1, 'Context name cannot be empty')
          .describe('Name of the wishlist context or category (e.g., "AI Workspace PC", "Trip to Japan", "Office Setup")'),
        contextDescription: z
          .string()
          .optional()
          .describe('Optional description or notes for the wishlist context'),
        items: z
          .array(
            z.object({
              name: z
                .string()
                .min(1, 'Item name cannot be empty')
                .describe('Name or description of the wishlist item (e.g., "RTX 4060", "Flight Ticket")'),
              amount: z
                .number()
                .min(0.01, 'Item amount must be positive')
                .describe('Price or budgeted financial amount for the item'),
              description: z
                .string()
                .optional()
                .describe('Optional item description, specifications, or model details'),
              priority: z
                .string()
                .optional()
                .describe('Priority level for the item (e.g., "high", "medium", "low")'),
              type: z
                .string()
                .optional()
                .describe('Optional item category or type'),
            }).passthrough()
          )
          .min(1, 'At least one wishlist item must be provided in the batch')
          .describe('Array of wishlist items to be created in batch under the context'),
      }).passthrough(),
    }
  );

  const proposeWishlistUpdateTool = tool(
    async (args) => proposeWishlistUpdateHelper({ ...args, action: 'update' }),
    {
      name: 'propose_wishlist_update',
      description:
        'Propose updating, renaming, or changing price/amount or priority of an existing wishlist item. Requires user confirmation.',
      schema: z.object({
        targetName: z.string().min(1, 'Target item name cannot be empty').describe('Name of the existing wishlist item to update'),
        newName: z.string().optional().describe('Optional new name'),
        amount: z.number().min(0.01).optional().describe('Optional new amount'),
        priority: z.enum(['asap', 'priority', 'important', 'normal', 'peripheral']).optional().describe('Optional new priority level'),
      }),
    }
  );

  const proposeWishlistPurchaseTool = tool(
    async (args) => proposeWishlistPurchaseHelper(args),
    {
      name: 'propose_wishlist_purchase',
      description:
        'Propose marking a wishlist item as purchased (or undoing to pending). Requires user confirmation.',
      schema: z.object({
        targetName: z.string().min(1, 'Target item name cannot be empty').describe('Name of the wishlist item to purchase'),
        undo: z.boolean().optional().describe('Set to true to undo purchase and return item to pending status'),
      }),
    }
  );

  const proposeWishlistDeleteTool = tool(
    async (args) => proposeWishlistDeleteHelper(args),
    {
      name: 'propose_wishlist_delete',
      description:
        'Propose removing or deleting an item from the wishlist. Requires user confirmation.',
      schema: z.object({
        targetName: z.string().min(1, 'Target item name cannot be empty').describe('Name of the wishlist item to delete'),
      }),
    }
  );

  const proposeWishlistSwapTool = tool(
    async (args) => proposeWishlistSwapHelper(args as any),
    {
      name: 'propose_wishlist_swap',
      description:
        'Propose swapping the priority levels between two existing wishlist items. This generates a structured confirmation proposal requiring user confirmation before executing the priority swap in the database.',
      schema: z.object({
        item1Name: z
          .string()
          .min(1, 'First item name cannot be empty')
          .describe('Name or description of the first wishlist item whose priority is to be swapped (e.g., "Sony Headphones")'),
        item2Name: z
          .string()
          .min(1, 'Second item name cannot be empty')
          .describe('Name or description of the second wishlist item whose priority is to be swapped (e.g., "Nike Shoes")'),
      }).passthrough(),
    }
  );

  const proposeReminderTool = tool(
    async ({ message, dueAt }) => proposeReminderHelper(message, dueAt),
    {
      name: 'propose_reminder',
      description:
        'Propose creating a new reminder, task, or notification for the user with a specified message and due date. This generates a structured confirmation proposal requiring user approval before saving the reminder to the database.',
      schema: z.object({
        message: z
          .string()
          .min(1, 'Reminder message cannot be empty')
          .describe('The text, subject, or description of the reminder or task (e.g., "Pay electricity bill", "Call John back", "Review monthly budget")'),
        dueAt: z
          .string()
          .min(1, 'Due date cannot be empty')
          .describe('The date or time when the reminder is due (in YYYY-MM-DD format, e.g. "2026-12-10", or natural date phrase / ISO string)'),
      }).passthrough(),
    }
  );

  const proposeMemoryTool = tool(
    async (args) => proposeMemoryHelper(args as any),
    {
      name: 'propose_memory',
      description:
        'Propose saving a long-term memory, user preference, communication style rule, or financial habit note (e.g., "Always answer concisely in bullet points", "User prefers spending analyses grouped by weekends", or "Reserve 10% for savings"). This generates a structured confirmation proposal requiring user approval before saving the memory to the user profile or database.',
      schema: z.object({
        content: z
          .string()
          .min(1, 'Memory content cannot be empty')
          .describe('The core text, preference note, instruction, or habit description to remember (e.g., "Answer financial questions concisely", "User prefers peso formatting with comma separators")'),
        category: z
          .string()
          .optional()
          .describe('Optional category or type of memory (e.g., "style", "habit", "preference", "budget_rule")'),
      }).passthrough(),
    }
  );

  const proposeWishlistCreateTool = tool(
    async (args) => proposeWishlistCreateHelper(args.items),
    {
      name: 'propose_wishlist_create',
      description:
        'Propose adding one or more standalone wishlist items (without creating a project context) for user confirmation before writing to the database.',
      schema: z.object({
        items: z.array(
          z.object({
            name: z.string().trim().min(1),
            amount: z.number().min(0.01),
            priority: z.enum(['asap', 'priority', 'important', 'normal', 'peripheral']).optional(),
            description: z.string().trim().optional(),
          })
        ).min(1),
      }),
    }
  );

  const proposeForgetMemoryTool = tool(
    async (args) => proposeForgetMemoryHelper(args),
    {
      name: 'propose_forget_memory',
      description:
        'Propose forgetting a specific saved agent memory by key, or clearing all saved memories, requiring user confirmation before deletion.',
      schema: z.object({
        key: z.string().trim().min(1).optional().describe('Memory key to forget (e.g., "weekend_spending_habit")'),
        forgetAll: z.boolean().optional().describe('Set to true to forget all saved memories'),
      }).refine((v) => Boolean(v.key) || v.forgetAll === true, {
        message: 'Provide either "key" or "forgetAll: true"',
      }),
    }
  );

  const proposeReminderUpdateTool = tool(
    async (args) => proposeReminderUpdateHelper(args as any),
    {
      name: 'propose_reminder_update',
      description:
        'Propose updating an existing reminder or task (title, kind, amount, counterparty, due/remind date, note). Requires user confirmation.',
      schema: z.object({
        targetTitle: z.string().trim().min(1).describe('Target reminder title or message to update'),
        title: z.string().trim().optional().describe('Optional new title/message'),
        kind: z.enum(['collect_debt', 'expected_income', 'custom']).optional().describe('Optional reminder kind'),
        amount: z.number().min(0.01).optional().describe('Optional new amount'),
        counterparty: z.string().trim().optional().describe('Optional counterparty'),
        remindOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').optional().describe('Optional new remind date in YYYY-MM-DD format'),
        note: z.string().optional().describe('Optional note'),
      }),
    }
  );

  const proposeReminderCompleteTool = tool(
    async (args) => proposeReminderCompleteHelper(args),
    {
      name: 'propose_reminder_complete',
      description:
        'Propose marking a reminder or task as complete/done. Requires user confirmation.',
      schema: z.object({
        targetTitle: z.string().trim().min(1).describe('Target reminder title to mark complete'),
      }),
    }
  );

  const proposeReminderDeleteTool = tool(
    async (args) => proposeReminderDeleteHelper(args),
    {
      name: 'propose_reminder_delete',
      description:
        'Propose deleting a reminder or task. Requires user confirmation.',
      schema: z.object({
        targetTitle: z.string().trim().min(1).describe('Target reminder title to delete'),
      }),
    }
  );

  return [
    proposeWishlistBatchTool,
    proposeWishlistCreateTool,
    proposeWishlistUpdateTool,
    proposeWishlistPurchaseTool,
    proposeWishlistDeleteTool,
    proposeWishlistSwapTool,
    proposeReminderTool,
    proposeReminderUpdateTool,
    proposeReminderCompleteTool,
    proposeReminderDeleteTool,
    proposeMemoryTool,
    proposeForgetMemoryTool,
  ];
}
