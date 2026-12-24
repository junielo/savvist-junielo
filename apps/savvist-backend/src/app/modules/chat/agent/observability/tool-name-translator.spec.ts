import { translateToolName } from './tool-name-translator';

describe('ToolNameTranslator', () => {
  it('should translate mapped wishlist tools correctly', () => {
    expect(translateToolName('list_wishlist')).toBe('Listing wishlist items');
    expect(translateToolName('create_wishlist')).toBe('Creating wishlist item(s)');
  });

  it('should translate mapped expense tools correctly', () => {
    expect(translateToolName('list_expenses')).toBe('Listing expenses');
    expect(translateToolName('manage_expense')).toBe('Managing expense record');
  });

  it('should translate reminder and memory tools correctly', () => {
    expect(translateToolName('list_reminders')).toBe('Listing reminders');
    expect(translateToolName('create_reminder')).toBe('Creating new reminder');
    expect(translateToolName('manage_reminder')).toBe('Managing reminder');
    expect(translateToolName('list_memories')).toBe('Listing memory notes');
    expect(translateToolName('manage_memory')).toBe('Managing memory note');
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
