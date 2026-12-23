const TOOL_NAME_MAP: Record<string, string> = {
  // Wishlist Tools
  list_wishlist: 'Listing wishlist items',
  aggregate_wishlist: 'Aggregating wishlist summary',
  list_wishlist_contexts: 'Listing wishlist contexts',
  get_wishlist_context_summary: 'Checking wishlist context summary',
  delete_wishlist: 'Removing wishlist item',
  create_wishlist: 'Creating wishlist item',
  create_wishlist_batch: 'Creating wishlist batch',
  update_wishlist: 'Updating wishlist item',

  // Expense Tools
  list_expenses: 'Listing expenses',
  get_expenses_total: 'Calculating total expenses',
  get_pending_payables: 'Checking pending payables',
  delete_expense: 'Removing expense record',
  mark_expenses_paid: 'Marking expenses as paid',
  create_expense: 'Recording new expense',
  update_expense: 'Updating expense record',

  // Balances & Accounts Tools
  get_balances: 'Checking account balances',
  get_daily_entry_status: 'Checking daily entry status',
  list_accounts: 'Listing accounts',
  get_account_balance_history: 'Checking account balance history',
  get_daily_deltas: 'Calculating daily balance deltas',
  get_financial_health_breakdown: 'Evaluating financial health breakdown',
  update_account_balance: 'Updating account balance',
  create_account_entry: 'Recording account entry',
  create_account_entry_batch: 'Recording account entry batch',

  // Profile & Allowance Tools
  get_profile: 'Checking user profile',
  get_allowance: 'Calculating available allowance',
  update_base_salary: 'Updating base salary',

  // Reminders, Memories, Metrics & Logs
  list_reminders: 'Listing reminders',
  list_memories: 'Listing memory notes',
  get_daily_metrics: 'Checking daily performance metrics',
  get_record_logs: 'Checking record logs',

  // Analytics Tools
  expense_calendar: 'Viewing expense calendar',
  estimate_burn_rate: 'Estimating financial burn rate',
  spending_pattern: 'Analyzing spending patterns',
  evaluate_basket_affordability: 'Evaluating basket affordability',
  get_safe_spending_range: 'Calculating safe spending range',
  cashflow_projection: 'Projecting future cashflow',
  compare_scenarios: 'Comparing financial scenarios',

  // Product Research & Utilities
  find_products: 'Searching for products',
  price_lookup: 'Looking up product prices',
  resolve_date_phrase: 'Resolving date expression',
  get_paydays: 'Checking upcoming paydays',
  web_search: 'Searching the web',
  web_fetch: 'Fetching web content',
  fx_rate: 'Checking exchange rates',
  check_build_completeness: 'Checking build completeness',

  // Proposal & Action Tools
  propose_wishlist_batch: 'Preparing wishlist batch creation',
  propose_wishlist_update: 'Proposing wishlist item update',
  propose_wishlist_purchase: 'Proposing wishlist purchase action',
  propose_wishlist_delete: 'Proposing wishlist item removal',
  propose_wishlist_swap: 'Proposing wishlist priority swap',
  propose_reminder: 'Drafting new reminder',
  propose_memory: 'Proposing memory note',
  propose_wishlist_create: 'Proposing wishlist item creation',
  propose_forget_memory: 'Proposing memory removal',
  propose_reminder_update: 'Proposing reminder update',
  propose_reminder_reschedule: 'Proposing reminder reschedule',
  propose_reminder_payment: 'Proposing reminder payment recording',
  propose_reminder_note: 'Proposing reminder note addition',
  propose_reminder_complete: 'Proposing reminder completion',
  propose_reminder_delete: 'Proposing reminder removal',
};

export function translateToolName(technicalName: string): string {
  if (!technicalName) {
    return 'Running action';
  }
  if (TOOL_NAME_MAP[technicalName]) {
    return TOOL_NAME_MAP[technicalName];
  }
  // Deterministic fallback: humanize snake_case or camelCase
  const humanized = technicalName
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_]/g, ' ')
    .toLowerCase();
  
  return `Running ${humanized}`;
}
