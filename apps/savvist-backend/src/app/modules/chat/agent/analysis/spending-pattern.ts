export interface SpendingPatternInput {
  expenses: { name?: string; amount: number }[];
  recordLogs: { name?: string; amount: number; action?: string }[];
}

export interface SpendingPatternResult {
  totalSpent: number;
  averageExpense: number;
  topCategories: { name: string; amount: number }[];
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

  return {
    totalSpent,
    averageExpense: Math.round(averageExpense * 100) / 100,
    topCategories,
  };
}
