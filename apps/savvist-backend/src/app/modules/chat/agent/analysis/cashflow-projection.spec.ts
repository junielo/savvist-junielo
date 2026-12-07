import { cashflowProjection } from './cashflow-projection';

describe('cashflowProjection', () => {
  it('projects cashflow over a date range deterministically', () => {
    const result = cashflowProjection({
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
      openingBalance: 15000,
      netSalaryMonthly: 30000,
      salaryDays: [15, 30],
      expenses: [
        { name: 'Rent', amount: 10000, dayOfMonth: 5 },
      ],
      setAside: 2000,
    });

    expect(result.series.length).toBeGreaterThan(0);
    expect(result.endPosition).toBeDefined();
    expect(result.lowestPoint).toBeDefined();
  });

  it('respects livingPerDay override and whatIfInflows', () => {
    const result = cashflowProjection({
      fromDate: '2026-12-01',
      toDate: '2026-12-10',
      openingBalance: 10000,
      netSalaryMonthly: 30000,
      salaryDays: [15, 30],
      expenses: [],
      livingPerDay: 500,
      whatIfInflows: [
        { date: '2026-12-03', amount: 5000, description: 'Bonus' },
      ],
    });

    expect(result.series.length).toBe(10);
    const day3 = result.series.find(s => s.date === '2026-12-03');
    expect(day3?.inflow).toBe(5000);
    expect(day3?.note).toContain('Bonus');
  });
});
