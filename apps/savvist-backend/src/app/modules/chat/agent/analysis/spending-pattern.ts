export interface SpendingPatternInput {
  expenses: { name?: string; amount: number; date?: string; createdAt?: string }[];
  recordLogs: { name?: string; amount: number; action?: string; date?: string; createdAt?: string }[];
  groupBy?: 'dayOfWeek' | 'nthWeek' | 'month';
}

export interface SpendingPatternGroup {
  key: string;
  avgSpent: number;
  totalSpent: number;
  days: number;
}

export interface SpendingPatternResult {
  totalSpent: number;
  averageExpense: number;
  topCategories: { name: string; amount: number }[];
  groups?: SpendingPatternGroup[];
  peak?: string;
  quietest?: string;
}

export function spendingPattern(input: SpendingPatternInput): SpendingPatternResult {
  const expenseTotal = input.expenses.reduce((acc, e) => acc + e.amount, 0);
  const logTotal = input.recordLogs.reduce((acc, l) => acc + l.amount, 0);
  const totalSpent = expenseTotal + logTotal;

  const count = input.expenses.length + input.recordLogs.length;
  const averageExpense = count > 0 ? totalSpent / count : 0;

  const categoryMap = new Map<string, number>();
  for (const exp of input.expenses) {
    const name = exp.name ?? 'Expense';
    categoryMap.set(name, (categoryMap.get(name) ?? 0) + exp.amount);
  }
  for (const log of input.recordLogs) {
    const name = log.name ?? 'Log';
    categoryMap.set(name, (categoryMap.get(name) ?? 0) + log.amount);
  }

  const topCategories = Array.from(categoryMap.entries())
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);

  let groups: SpendingPatternGroup[] | undefined;
  let peak: string | undefined;
  let quietest: string | undefined;

  if (input.groupBy) {
    const groupMap = new Map<string, { total: number; daysSet: Set<string> }>();

    const processItem = (item: { amount: number; date?: string; createdAt?: string }) => {
      const dateStr = item.date ?? item.createdAt;
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;

      let key = '';
      if (input.groupBy === 'dayOfWeek') {
        key = d.toLocaleDateString('en-US', { weekday: 'long' });
      } else if (input.groupBy === 'nthWeek') {
        const dayOfMonth = d.getDate();
        const weekNum = Math.ceil(dayOfMonth / 7);
        key = `Week ${weekNum}`;
      } else if (input.groupBy === 'month') {
        key = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      }

      if (key) {
        const dayKey = d.toISOString().split('T')[0];
        const existing = groupMap.get(key) ?? { total: 0, daysSet: new Set<string>() };
        existing.total += item.amount;
        existing.daysSet.add(dayKey);
        groupMap.set(key, existing);
      }
    };

    for (const exp of input.expenses) processItem(exp);
    for (const log of input.recordLogs) processItem(log);

    groups = Array.from(groupMap.entries()).map(([key, val]) => {
      const daysCount = val.daysSet.size || 1;
      return {
        key,
        totalSpent: val.total,
        avgSpent: Math.round((val.total / daysCount) * 100) / 100,
        days: daysCount,
      };
    });

    if (groups.length > 0) {
      groups.sort((a, b) => b.totalSpent - a.totalSpent);
      peak = groups[0].key;
      quietest = groups[groups.length - 1].key;
    }
  }

  return {
    totalSpent,
    averageExpense: Math.round(averageExpense * 100) / 100,
    topCategories,
    ...(groups ? { groups, peak, quietest } : {}),
  };
}
