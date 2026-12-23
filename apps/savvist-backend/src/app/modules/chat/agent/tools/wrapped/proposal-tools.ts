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
  proposeReminderRescheduleHelper,
  proposeReminderPaymentHelper,
  proposeReminderNoteHelper,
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
          .describe('Name of the wishlist context or project (e.g. "AI PC Workspace", "Japan Trip")'),
        items: z
          .array(
            z.object({
              name: z.string().trim().min(1),
              amount: z.number().min(0.01),
              priority: z.enum(['asap', 'priority', 'important', 'normal', 'peripheral']).optional(),
              description: z.string().trim().optional(),
            })
          )
          .min(1, 'At least one item is required in the batch'),
      }).passthrough(),
    }
  );

  const proposeWishlistUpdateTool = tool(
    async (args) => proposeWishlistUpdateHelper(args),
    {
      name: 'propose_wishlist_update',
      description: 'Propose updating an existing wishlist item (rename, change amount, priority, or status). Requires user confirmation.',
      schema: z.object({
        targetName: z.string().trim().min(1).describe('Target name of the wishlist item to update'),
        newName: z.string().trim().optional().describe('Optional new name'),
        amount: z.number().min(0.01).optional().describe('Optional new amount'),
        priority: z.enum(['asap', 'priority', 'important', 'normal', 'peripheral']).optional().describe('Optional new priority'),
        status: z.enum(['pending', 'purchased']).optional().describe('Optional new status'),
      }).passthrough(),
    }
  );

  const proposeWishlistPurchaseTool = tool(
    async (args) => proposeWishlistPurchaseHelper(args),
    {
      name: 'propose_wishlist_purchase',
      description: 'Propose marking a wishlist item as purchased (or unpurchased if undo=true). Requires user confirmation.',
      schema: z.object({
        targetName: z.string().trim().min(1).describe('Name of the wishlist item to mark as purchased'),
        undo: z.boolean().optional().describe('Set to true to undo purchase status'),
      }).passthrough(),
    }
  );

  const proposeWishlistDeleteTool = tool(
    async (args) => proposeWishlistDeleteHelper(args),
    {
      name: 'propose_wishlist_delete',
      description: 'Propose deleting an existing wishlist item. Requires user confirmation.',
      schema: z.object({
        targetName: z.string().trim().min(1).describe('Name of the wishlist item to delete'),
      }).passthrough(),
    }
  );

  const proposeWishlistSwapTool = tool(
    async (args) => proposeWishlistSwapHelper(args as any),
    {
      name: 'propose_wishlist_swap',
      description: 'Propose swapping priority order between two wishlist items. Requires user confirmation.',
      schema: z.object({
        item1Name: z.string().trim().min(1).describe('First item name or description'),
        item2Name: z
          .string()
          .trim()
          .min(1, 'Second item name cannot be empty')
          .describe('Name or description of the second wishlist item whose priority is to be swapped'),
      }).passthrough(),
    }
  );

  const proposeReminderTool = tool(
    async (args) => proposeReminderHelper(args as any),
    {
      name: 'propose_reminder',
      description:
        'Propose creating a new reminder, payable, receivable, or task for the user specifying description/message, amount, type ("payable" or "receivable"), scheduled due date, optional counterparty, and optional note. Requires user confirmation before saving.',
      schema: z.object({
        message: z
          .string()
          .min(1, 'Reminder message cannot be empty')
          .describe('The description or message of the reminder (e.g., "Pay John back", "Collect debt from Mark")'),
        dueAt: z
          .string()
          .min(1, 'Due date cannot be empty')
          .describe('The scheduled due date in YYYY-MM-DD format'),
        type: z.enum(['payable', 'receivable']).optional().describe('Optional reminder type ("payable" or "receivable")'),
        amount: z.number().min(0.01).optional().describe('Optional total amount'),
        counterparty: z.string().trim().optional().describe('Optional counterparty name'),
        note: z.string().optional().describe('Optional initial note'),
      }).passthrough(),
    }
  );

  const proposeMemoryTool = tool(
    async (args) => proposeMemoryHelper(args as any),
    {
      name: 'propose_memory',
      description:
        'Propose saving a long-term memory, user preference, communication style rule, or financial habit note. Requires user confirmation.',
      schema: z.object({
        content: z
          .string()
          .min(1, 'Memory content cannot be empty')
          .describe('The core text or preference note to remember'),
        category: z.string().optional().describe('Optional category'),
      }).passthrough(),
    }
  );

  const proposeWishlistCreateTool = tool(
    async (args) => proposeWishlistCreateHelper(args.items),
    {
      name: 'propose_wishlist_create',
      description: 'Propose adding one or more standalone wishlist items for user confirmation.',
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
      description: 'Propose forgetting a specific saved agent memory by key or clearing all memories.',
      schema: z.object({
        key: z.string().trim().min(1).optional().describe('Memory key to forget'),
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
      description: 'Propose updating an existing reminder core details (description, amount, counterparty, type). Requires user confirmation.',
      schema: z.object({
        targetTitle: z.string().trim().min(1).describe('Target reminder title or description'),
        title: z.string().trim().optional().describe('Optional new title/description'),
        amount: z.number().min(0.01).optional().describe('Optional new amount'),
        counterparty: z.string().trim().optional().describe('Optional counterparty'),
        type: z.enum(['payable', 'receivable']).optional().describe('Optional new type'),
      }),
    }
  );

  const proposeReminderRescheduleTool = tool(
    async (args) => proposeReminderRescheduleHelper(args as any),
    {
      name: 'propose_reminder_reschedule',
      description: 'Propose rescheduling an existing reminder to a new due date with an optional note. Requires user confirmation.',
      schema: z.object({
        targetTitle: z.string().trim().min(1).describe('Target reminder title or description'),
        dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').describe('New scheduled date in YYYY-MM-DD format'),
        note: z.string().optional().describe('Optional reason or note explaining the reschedule'),
      }),
    }
  );

  const proposeReminderPaymentTool = tool(
    async (args) => proposeReminderPaymentHelper(args as any),
    {
      name: 'propose_reminder_payment',
      description: 'Propose recording a partial or full payment transaction for a reminder. Requires user confirmation.',
      schema: z.object({
        targetTitle: z.string().trim().min(1).describe('Target reminder title or description'),
        amount: z.number().min(0.01).describe('Payment amount'),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').optional().describe('Optional payment date in YYYY-MM-DD format'),
      }),
    }
  );

  const proposeReminderNoteTool = tool(
    async (args) => proposeReminderNoteHelper(args as any),
    {
      name: 'propose_reminder_note',
      description: 'Propose attaching a note or follow-up comment to an existing reminder. Requires user confirmation.',
      schema: z.object({
        targetTitle: z.string().trim().min(1).describe('Target reminder title or description'),
        note: z.string().trim().min(1).describe('Note text to append'),
      }),
    }
  );

  const proposeReminderCompleteTool = tool(
    async (args) => proposeReminderCompleteHelper(args),
    {
      name: 'propose_reminder_complete',
      description: 'Propose marking a reminder as complete/done or cancelled. Requires user confirmation.',
      schema: z.object({
        targetTitle: z.string().trim().min(1).describe('Target reminder title'),
      }),
    }
  );

  const proposeReminderDeleteTool = tool(
    async (args) => proposeReminderDeleteHelper(args),
    {
      name: 'propose_reminder_delete',
      description: 'Propose deleting an existing reminder. Requires user confirmation.',
      schema: z.object({
        targetTitle: z.string().trim().min(1).describe('Target reminder title'),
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
    proposeReminderRescheduleTool,
    proposeReminderPaymentTool,
    proposeReminderNoteTool,
    proposeReminderCompleteTool,
    proposeReminderDeleteTool,
    proposeMemoryTool,
    proposeForgetMemoryTool,
  ];
}
