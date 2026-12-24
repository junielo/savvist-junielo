/** Tools that change user data. Every call to one of these needs the user's approval. */
export const WRITE_TOOL_NAMES = [
  'update_account_balance',
  'create_account_entry',
  'create_expense',
  'manage_expense',
  'create_wishlist',
  'manage_wishlist',
  'create_reminder',
  'manage_reminder',
  'manage_memory',
  'update_base_salary',
] as const;

const WRITE_TOOLS: ReadonlySet<string> = new Set(WRITE_TOOL_NAMES);

export function isWriteTool(name: string): boolean {
  return WRITE_TOOLS.has(name);
}

/** Maps a write tool to the intent name the capability rules understand. */
export function writeIntentFor(toolName: string): string {
  if (toolName === 'update_base_salary') return 'update_base_salary';
  if (toolName.includes('expense')) return 'manage_expense';
  if (toolName.includes('wishlist')) return 'manage_wishlist';
  if (toolName.includes('reminder')) return 'manage_reminder';
  if (toolName.includes('memory')) return 'manage_memory';
  if (toolName.includes('account') || toolName.includes('balance') || toolName.includes('entry')) {
    return 'manage_entry_record';
  }
  return toolName;
}

/** Stable JSON for a tool call's args: key order does not matter. */
export function canonicalArgs(args: unknown): string {
  const sortKeys = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(sortKeys);
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as object).sort()) {
      sorted[key] = sortKeys((value as Record<string, unknown>)[key]);
    }
    return sorted;
  };
  return JSON.stringify(sortKeys(args));
}
