import { cleanAgentResponse } from './response-cleaner.util';

describe('cleanAgentResponse', () => {
  it('should handle empty or non-string inputs', () => {
    expect(cleanAgentResponse('')).toBe('');
    expect(cleanAgentResponse(null as any)).toBe('');
    expect(cleanAgentResponse(undefined as any)).toBe('');
    expect(cleanAgentResponse(123 as any)).toBe('');
  });

  it('should handle exact whole-text repetition (Layer A)', () => {
    const text = 'You have a strong cash position for Christmas?You have a strong cash position for Christmas';
    const cleaned = cleanAgentResponse(text);
    expect(cleaned).toBe('You have a strong cash position for Christmas');
  });

  it('should handle duplicated drafts (Layer B)', () => {
    const text = 'Here is your summary of expenses.\n\nTotal: $500\n\n(Requires further savings)By December 31, review your budget.\n\n(Requires further savings)By December 31, review your budget.';
    const cleaned = cleanAgentResponse(text);
    expect(cleaned).toContain('Here is your summary of expenses.');
    const matches = cleaned.match(/\(Requires further savings\)/g);
    expect(matches?.length).toBe(1);
  });

  it('should handle adjacent repeated sentences within a paragraph (Layer D)', () => {
    const text = 'You have 1 upcoming expense. You have 1 upcoming expense. Please check your wishlist.';
    const cleaned = cleanAgentResponse(text);
    expect(cleaned).toBe('You have 1 upcoming expense. Please check your wishlist.');
  });

  it('should handle glued sentence boundary without space', () => {
    const text = 'Would you like to buy?You have a strong cash position.';
    const cleaned = cleanAgentResponse(text);
    expect(cleaned).toBe('Would you like to buy? You have a strong cash position.');
  });

  it('should not truncate safe non-repeated multi-paragraph response with a Markdown table (Layer C)', () => {
    const text = 'Here is your budget.\n\n| Item | Price |\n| :--- | :--- |\n| Coffee | $5 |\n\nTotal is $5.';
    const cleaned = cleanAgentResponse(text);
    expect(cleaned).toBe(text);
  });

  it('should remove repeated Markdown table blocks (Layer C)', () => {
    const text = 'Here is your budget.\n\n| Item | Price |\n| :--- | :--- |\n| Coffee | $5 |\n\n| Item | Price |\n| :--- | :--- |\n| Coffee | $5 |\n\nConclusion.';
    const cleaned = cleanAgentResponse(text);
    expect(cleaned).toContain('| Item | Price |');
    const matches = cleaned.match(/\| Item \| Price \|/g);
    expect(matches?.length).toBe(1);
    expect(cleaned).toContain('Conclusion.');
  });
});
