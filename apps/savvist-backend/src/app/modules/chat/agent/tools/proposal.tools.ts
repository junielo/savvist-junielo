/* eslint-disable @typescript-eslint/array-type */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable } from '@nestjs/common';

@Injectable()
export class ProposalTools {
  proposeWishlistBatch(contextName: string, items: any[]) {
    return {
      intent: 'manage_wishlist_batch',
      slots: {
        contextName,
        items,
      },
    };
  }

  proposeWishlistCreate(items: Array<{ name: string; amount: number; priority?: string; description?: string }>) {
    return {
      intent: 'manage_wishlist',
      slots: {
        wishlistItems: items,
      },
    };
  }

  proposeWishlistUpdate(update: any) {
    return {
      intent: 'manage_wishlist',
      slots: {
        updateWishlist: update,
      },
    };
  }

  proposeWishlistPurchase(args: { targetName: string; undo?: boolean }) {
    return {
      intent: 'manage_wishlist',
      slots: {
        updateWishlist: {
          targetName: args.targetName,
          action: args.undo ? 'update' : 'purchase',
          status: args.undo ? 'pending' : 'purchased',
        },
      },
    };
  }

  proposeWishlistDelete(args: { targetName: string }) {
    return {
      intent: 'manage_wishlist',
      slots: {
        updateWishlist: {
          targetName: args.targetName,
          action: 'delete',
        },
      },
    };
  }

  proposeWishlistSwap(item1NameOrArgs: string | { item1Name: string; item2Name: string }, item2Name?: string) {
    const item1Name = typeof item1NameOrArgs === 'string' ? item1NameOrArgs : item1NameOrArgs?.item1Name;
    const resolvedItem2 = typeof item1NameOrArgs === 'string' ? item2Name : item1NameOrArgs?.item2Name;
    return {
      intent: 'swap_wishlist_priority',
      slots: {
        swapWishlist: {
          item1Name,
          item2Name: resolvedItem2,
        },
      },
    };
  }

  proposeReminder(message: string, dueAt: string) {
    return {
      intent: 'manage_reminder',
      slots: {
        message,
        dueAt,
      },
    };
  }

  proposeReminderUpdate(args: {
    targetTitle: string;
    title?: string;
    kind?: 'collect_debt' | 'expected_income' | 'custom';
    amount?: number;
    counterparty?: string;
    remindOn?: string;
    note?: string;
  }) {
    return {
      intent: 'manage_reminder',
      slots: { action: 'update', ...args },
    };
  }

  proposeReminderComplete(args: { targetTitle: string }) {
    return {
      intent: 'manage_reminder',
      slots: { action: 'complete', status: 'done', targetTitle: args.targetTitle },
    };
  }

  proposeReminderDelete(args: { targetTitle: string }) {
    return {
      intent: 'manage_reminder',
      slots: { action: 'delete', targetTitle: args.targetTitle },
    };
  }

  proposeMemory(contentOrArgs: string | { content: string; category?: string }) {
    const content = typeof contentOrArgs === 'string' ? contentOrArgs : contentOrArgs?.content;
    const category = typeof contentOrArgs === 'string' ? undefined : contentOrArgs?.category;
    return {
      intent: 'manage_memory',
      slots: {
        content,
        ...(category ? { category } : {}),
      },
    };
  }

  proposeForgetMemory(args: { key?: string; forgetAll?: boolean }) {
    return {
      intent: 'manage_memory',
      slots: {
        action: 'forget',
        ...(args.key ? { key: args.key } : {}),
        forgetAll: Boolean(args.forgetAll),
      },
    };
  }
}
