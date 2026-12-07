import { spendingPattern } from './spending-pattern';

describe('spendingPattern compute function', () => {
  it('analyzes spending patterns from expenses and logs', () => {
    const result = spendingPattern({
      expenses: [
        { name: 'Rent', amount: 15000 },
        { name: 'Utilities', amount: 3000 },
      ],
      recordLogs: [
        { amount: 500, action: 'spent' },
        { amount: 1200, action: 'spent' },
      ],
    });

    expect(result.totalSpent).toBe(19700);
    expect(result.averageExpense).toBe(4925);
    expect(result.topCategories).toHaveLength(3);
  });
});
