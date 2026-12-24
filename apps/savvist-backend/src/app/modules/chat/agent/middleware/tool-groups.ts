/**
 * Domain partition of all 35 tools registered by `getWrappedServiceTools`.
 * Used by the pre-turn Jev selector to prune irrelevant tools before model calls
 * while failing open to all tools whenever Jev errors, times out, or selects 0 groups.
 */

export const CORE_TOOL_NAMES = [
  'resolve_date_phrase',
  'get_profile',
  'list_memories',
] as const;

export const TOOL_GROUPS = {
  balances_accounts: [
    'get_balances',
    'list_accounts',
    'get_balance_history',
    'get_financial_health_breakdown',
    'update_account_balance',
    'create_account_entry',
  ],
  expenses: [
    'list_expenses',
    'get_pending_payables',
    'create_expense',
    'manage_expense',
  ],
  wishlist: [
    'list_wishlist',
    'aggregate_wishlist',
    'list_wishlist_contexts',
    'create_wishlist',
    'manage_wishlist',
  ],
  reminders: [
    'list_reminders',
    'create_reminder',
    'manage_reminder',
  ],
  analytics_projections: [
    'expense_calendar',
    'analyze_spending',
    'evaluate_basket_affordability',
    'get_safe_spending_range',
    'cashflow_projection',
    'compare_scenarios',
    'get_paydays',
  ],
  product_research: [
    'research_product',
    'fx_rate',
  ],
  memories: [
    'manage_memory',
  ],
  profile_metrics_logs: [
    'get_allowance',
    'update_base_salary',
    'get_daily_metrics',
    'get_record_logs',
  ],
} as const;

export type ToolGroupName = keyof typeof TOOL_GROUPS;

export const TOOL_GROUP_NAMES = Object.keys(TOOL_GROUPS) as ToolGroupName[];

export const ALL_GROUPED_TOOL_NAMES: readonly string[] = [
  ...CORE_TOOL_NAMES,
  ...TOOL_GROUP_NAMES.flatMap((group) => TOOL_GROUPS[group]),
];

/** Returns the set of allowed tool names for the selected domain groups plus core tools. */
export function resolveToolNamesForGroups(groups: readonly ToolGroupName[]): Set<string> {
  const allowed = new Set<string>(CORE_TOOL_NAMES);
  for (const group of groups) {
    const names = TOOL_GROUPS[group];
    if (names) {
      for (const name of names) {
        allowed.add(name);
      }
    }
  }
  return allowed;
}

/**
 * Filters `allTools` to the selected domain groups + core tools.
 * Fail-open: returns `allTools` unchanged if `selectedGroups` is null/undefined/empty
 * or if filtering would leave 0 tools.
 */
export function filterToolsForGroups<T extends { name?: string }>(
  allTools: readonly T[],
  selectedGroups: readonly ToolGroupName[] | null | undefined,
): T[] {
  if (!selectedGroups || selectedGroups.length === 0) {
    return [...allTools];
  }
  const allowed = resolveToolNamesForGroups(selectedGroups);
  const filtered = allTools.filter((t) => typeof t?.name === 'string' && allowed.has(t.name));
  return filtered.length > 0 ? filtered : [...allTools];
}
