import { ProposalTools } from './proposal.tools';

describe('ProposalTools', () => {
  let proposalTools: ProposalTools;

  beforeEach(() => {
    proposalTools = new ProposalTools();
  });

  it('proposes wishlist batch with correct intent and slots', () => {
    const result = proposalTools.proposeWishlistBatch('AI Workspace', [{ name: 'RTX 4060', amount: 18500 }]);
    expect(result).toEqual({
      intent: 'manage_wishlist_batch',
      slots: {
        contextName: 'AI Workspace',
        items: [{ name: 'RTX 4060', amount: 18500 }],
      },
    });
  });

  it('proposes wishlist update with correct intent and slots', () => {
    const result = proposalTools.proposeWishlistUpdate({
      targetName: 'Sony Headphones',
      amount: 14000,
      action: 'update',
    });
    expect(result).toEqual({
      intent: 'manage_wishlist',
      slots: {
        updateWishlist: {
          targetName: 'Sony Headphones',
          amount: 14000,
          action: 'update',
        },
      },
    });
  });

  it('proposes wishlist purchase with correct intent and slots', () => {
    const result = proposalTools.proposeWishlistPurchase({ targetName: 'Sony Headphones' });
    expect(result).toEqual({
      intent: 'manage_wishlist',
      slots: {
        updateWishlist: {
          targetName: 'Sony Headphones',
          action: 'purchase',
          status: 'purchased',
        },
      },
    });

    const undoResult = proposalTools.proposeWishlistPurchase({ targetName: 'Sony Headphones', undo: true });
    expect(undoResult).toEqual({
      intent: 'manage_wishlist',
      slots: {
        updateWishlist: {
          targetName: 'Sony Headphones',
          action: 'update',
          status: 'pending',
        },
      },
    });
  });

  it('proposes wishlist delete with correct intent and slots', () => {
    const result = proposalTools.proposeWishlistDelete({ targetName: 'Sony Headphones' });
    expect(result).toEqual({
      intent: 'manage_wishlist',
      slots: {
        updateWishlist: {
          targetName: 'Sony Headphones',
          action: 'delete',
        },
      },
    });
  });

  it('proposes wishlist swap with correct intent and slots', () => {
    const result = proposalTools.proposeWishlistSwap('Sony Headphones', 'Nike Shoes');
    expect(result).toEqual({
      intent: 'swap_wishlist_priority',
      slots: {
        swapWishlist: {
          item1Name: 'Sony Headphones',
          item2Name: 'Nike Shoes',
        },
      },
    });
  });

  it('proposes reminder with correct intent and slots', () => {
    const result = proposalTools.proposeReminder('Check prices', '2026-12-10');
    expect(result).toEqual({
      intent: 'manage_reminder',
      slots: {
        message: 'Check prices',
        dueAt: '2026-12-10',
      },
    });
  });

  it('proposes memory with correct intent and slots', () => {
    const result = proposalTools.proposeMemory({
      content: 'Answer concisely in bullet points',
      category: 'style',
    });
    expect(result).toEqual({
      intent: 'manage_memory',
      slots: {
        content: 'Answer concisely in bullet points',
        category: 'style',
      },
    });
  });

  it('proposes wishlist create with correct intent and slots', () => {
    const result = proposalTools.proposeWishlistCreate([{ name: 'Keyboard', amount: 2500 }]);
    expect(result).toEqual({
      intent: 'manage_wishlist',
      slots: {
        wishlistItems: [{ name: 'Keyboard', amount: 2500 }],
      },
    });
  });

  it('proposes forget memory with correct intent and slots', () => {
    const resultKey = proposalTools.proposeForgetMemory({ key: 'habit' });
    expect(resultKey).toEqual({
      intent: 'manage_memory',
      slots: {
        action: 'forget',
        key: 'habit',
        forgetAll: false,
      },
    });

    const resultAll = proposalTools.proposeForgetMemory({ forgetAll: true });
    expect(resultAll).toEqual({
      intent: 'manage_memory',
      slots: {
        action: 'forget',
        forgetAll: true,
      },
    });
  });

  it('proposes reminder update, complete, and delete with correct intent and slots', () => {
    const updateRes = proposalTools.proposeReminderUpdate({ targetTitle: 'Pay Bill', amount: 1500 });
    expect(updateRes).toEqual({
      intent: 'manage_reminder',
      slots: {
        action: 'update',
        targetTitle: 'Pay Bill',
        amount: 1500,
      },
    });

    const completeRes = proposalTools.proposeReminderComplete({ targetTitle: 'Pay Bill' });
    expect(completeRes).toEqual({
      intent: 'manage_reminder',
      slots: {
        action: 'complete',
        status: 'done',
        targetTitle: 'Pay Bill',
      },
    });

    const deleteRes = proposalTools.proposeReminderDelete({ targetTitle: 'Pay Bill' });
    expect(deleteRes).toEqual({
      intent: 'manage_reminder',
      slots: {
        action: 'delete',
        targetTitle: 'Pay Bill',
      },
    });
  });
});
