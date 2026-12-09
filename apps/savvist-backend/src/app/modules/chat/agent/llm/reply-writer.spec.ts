/* eslint-disable @typescript-eslint/no-explicit-any */
import { ReplyWriter } from './reply-writer';
import { buildAgentSystemPrompt } from './prompts/agent.prompt';

describe('ReplyWriter', () => {
  let replyWriter: ReplyWriter;
  let mockGeminiService: any;
  let mockObservability: any;

  beforeEach(() => {
    mockObservability = {
      setLLMCall: jest.fn(),
    };
    mockGeminiService = {
      getModel: jest.fn(),
    };
    replyWriter = new ReplyWriter(mockGeminiService, mockObservability);
  });

  it.each([
    [
      'read_wishlist',
      'show pending',
      'Hello, I\'m Savvist. Based on your pending items, you have 1 item: "Qatar Budget" with an amount of 120000.',
      'Based on your pending items, you have 1 item: "Qatar Budget" with an amount of 120000.',
    ],
    [
      'read_expenses',
      'show expenses',
      'Hi, I am Savvist. You have 3 expenses due this month.',
      'You have 3 expenses due this month.',
    ],
  ])('strips leading Savvist greeting for %s', async (intent, query, rawContent, expected) => {
    const mockInvoke = jest.fn().mockResolvedValue({ content: rawContent });
    mockGeminiService.getModel.mockReturnValue({ invoke: mockInvoke });

    const reply = await replyWriter.writeReply(intent, {}, query);

    expect(reply).toBe(expected);
  });

  it('formats wishlist aggregation reply accurately', async () => {
    const aggregateData = {
      found: true,
      aggregate: {
        groupBy: 'month',
        metric: 'sum',
        overallTotal: 12500,
        groups: [
          { key: '2026-09', value: 8000, count: 1, items: ['Headphones'] },
          { key: '2026-10', value: 4500, count: 1, items: ['Keyboard'] },
        ],
      },
    };

    const mockInvoke = jest.fn().mockResolvedValue({
      content:
        'You purchased 1 item in September 2026 totaling 8,000, and 1 item in October 2026 totaling 4,500, for an overall total of 12,500.',
    });
    mockGeminiService.getModel.mockReturnValue({ invoke: mockInvoke });

    const reply = await replyWriter.writeReply(
      'read_wishlist',
      aggregateData,
      'what is the total purchased wishlist item that I purchased each month?',
    );

    expect(reply).toContain('September 2026');
    expect(reply).toContain('October 2026');
    expect(reply).toContain('12,500');
  });

  it('formats search_products reply with product listings and wishlist prompt', async () => {
    const productData = {
      query: 'keyboard 2000 to 4000',
      items: [
        { name: 'Keychron K2', brand: 'Keychron', price: { value: 3800, currency: 'PHP' } },
        { name: 'Royal Kludge RK61', brand: 'Royal Kludge', price: { value: 2500, currency: 'PHP' } },
      ],
      summary: 'Here are mechanical keyboards within your budget.',
    };

    const mockInvoke = jest.fn().mockResolvedValue({
      content:
        'Here are mechanical keyboards within your budget:\n1. Keychron K2 - ₱3,800.00\n2. Royal Kludge RK61 - ₱2,500.00\n\nWould you like me to save any of these items to your wishlist?',
    });
    mockGeminiService.getModel.mockReturnValue({ invoke: mockInvoke });

    const reply = await replyWriter.writeReply(
      'search_products',
      productData,
      'show me keyboard with a price of 2000 to 4000',
    );

    expect(reply).toContain('Keychron K2');
    expect(reply).toContain('Royal Kludge RK61');
    expect(reply).toContain('Would you like me to save any of these items to your wishlist?');
  });

  it('formats wishlist reply with item emojis', async () => {
    const wishlistData = {
      found: true,
      items: [
        { name: 'ASUS TUF Gaming K3', amount: 3100, status: 'pending', priority: 'normal' },
      ],
      pendingTotal: 3100,
    };

    const mockInvoke = jest.fn().mockResolvedValue({
      content: 'Here are your pending wishlist items:\n\n1. ⌨️ **ASUS TUF Gaming K3** — ₱3,100.00 (Priority: normal)\n\n**Total Pending:** ₱3,100.00 across 1 item.',
    });
    mockGeminiService.getModel.mockReturnValue({ invoke: mockInvoke });

    const reply = await replyWriter.writeReply(
      'read_wishlist',
      wishlistData,
      'show me my wishlist',
    );

    expect(reply).toContain('⌨️');
    expect(reply).toContain('ASUS TUF Gaming K3');
  });
});

describe('Agent Prompt', () => {
  it('includes confirmation and deletion guardrails for write/delete operations', () => {
    const prompt = buildAgentSystemPrompt();
    expect(prompt).toContain('modification, update, create, or delete operation');
    expect(prompt).toContain('Do you want me to proceed?');
  });
});
