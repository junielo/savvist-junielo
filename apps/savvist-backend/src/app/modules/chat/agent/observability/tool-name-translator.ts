const TOOL_NAME_MAP: Record<string, string> = {
  // Wishlist Tools
  list_wishlist: 'Listing wishlist items',
  aggregate_wishlist: 'Aggregating wishlist summary',
  list_wishlist_contexts: 'Listing wishlist contexts',
  create_wishlist: 'Creating wishlist item(s)',
  manage_wishlist: 'Managing wishlist item',

  // Expense Tools
  list_expenses: 'Listing expenses',
  get_pending_payables: 'Checking pending payables',
  create_expense: 'Recording new expense',
  manage_expense: 'Managing expense record',

  // Balances & Accounts Tools
  get_balances: 'Checking account balances',
  list_accounts: 'Listing accounts',
  get_balance_history: 'Checking account balance history',
  get_financial_health_breakdown: 'Evaluating financial health breakdown',
  update_account_balance: 'Updating account balance',
  create_account_entry: 'Recording account entry',

  // Profile & Allowance Tools
  get_profile: 'Checking user profile',
  get_allowance: 'Calculating available allowance',
  update_base_salary: 'Updating base salary',

  // Reminders, Memories, Metrics & Logs
  list_reminders: 'Listing reminders',
  create_reminder: 'Creating new reminder',
  manage_reminder: 'Managing reminder',
  list_memories: 'Listing memory notes',
  manage_memory: 'Managing memory note',
  get_daily_metrics: 'Checking daily performance metrics',
  get_record_logs: 'Checking record logs',

  // Analytics Tools
  expense_calendar: 'Viewing expense calendar',
  analyze_spending: 'Analyzing spending behavior',
  evaluate_basket_affordability: 'Evaluating basket affordability',
  get_safe_spending_range: 'Calculating safe spending range',
  cashflow_projection: 'Projecting future cashflow',
  compare_scenarios: 'Comparing financial scenarios',

  // Product Research & Utilities
  research_product: 'Researching product and prices',
  resolve_date_phrase: 'Resolving date expression',
  get_paydays: 'Checking upcoming paydays',
  fx_rate: 'Checking exchange rates',
};

export function translateToolName(technicalName: string): string {
  if (!technicalName) {
    return 'Running action';
  }
  if (TOOL_NAME_MAP[technicalName]) {
    return TOOL_NAME_MAP[technicalName];
  }
  const humanized = technicalName
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_]/g, ' ')
    .toLowerCase();
  
  return `Running ${humanized}`;
}
