import { translateToolName } from './tool-name-translator';

describe('ToolNameTranslator', () => {
  it('should translate mapped wishlist tools correctly', () => {
    expect(translateToolName('list_wishlist')).toBe('Listing wishlist items');
    expect(translateToolName('create_wishlist')).toBe('Creating wishlist item');
  });

  it('should translate mapped expense tools correctly', () => {
    expect(translateToolName('list_expenses')).toBe('Listing expenses');
    expect(translateToolName('get_expenses_total')).toBe('Calculating total expenses');
  });

  it('should translate proposal tools correctly', () => {
    expect(translateToolName('propose_wishlist_swap')).toBe('Proposing wishlist priority swap');
    expect(translateToolName('list_reminders')).toBe('Listing reminders');
    expect(translateToolName('propose_reminder')).toBe('Drafting new reminder');
    expect(translateToolName('propose_reminder_reschedule')).toBe('Proposing reminder reschedule');
    expect(translateToolName('propose_reminder_payment')).toBe('Proposing reminder payment recording');
    expect(translateToolName('propose_reminder_note')).toBe('Proposing reminder note addition');
  });

  it('should provide fallback for unmapped tools using snake_case or camelCase', () => {
    expect(translateToolName('custom_unmapped_tool')).toBe('Running custom unmapped tool');
    expect(translateToolName('customToolName')).toBe('Running custom tool name');
  });

  it('should handle empty or null tool names gracefully', () => {
    expect(translateToolName('')).toBe('Running action');
    expect(translateToolName(null as any)).toBe('Running action');
  });
});
