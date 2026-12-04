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
});
