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

  it('analyzes grouped spending patterns by dayOfWeek', () => {
    const result = spendingPattern({
      expenses: [],
      recordLogs: [
        { amount: 1000, date: '2026-12-04' }, // Friday
        { amount: 5000, date: '2026-12-05' }, // Saturday
        { amount: 200, date: '2026-12-07' },  // Monday
      ],
      groupBy: 'dayOfWeek',
    });

    expect(result.totalSpent).toBe(6200);
    expect(result.groups).toBeDefined();
    expect(result.peak).toBe('Saturday');
    expect(result.quietest).toBe('Monday');
  });
});
