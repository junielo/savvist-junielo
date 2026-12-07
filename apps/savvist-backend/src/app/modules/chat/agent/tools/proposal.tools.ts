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

  proposeReminder(message: string, dueAt: string) {
    return {
      intent: 'manage_reminder',
      slots: {
        message,
        dueAt,
      },
    };
  }

  proposeMemory(content: string) {
    return {
      intent: 'manage_memory',
      slots: {
        content,
      },
    };
  }
}
