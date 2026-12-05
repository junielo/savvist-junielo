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
});
