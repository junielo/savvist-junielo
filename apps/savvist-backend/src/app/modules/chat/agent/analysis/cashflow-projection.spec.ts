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

  it('incorporates historicalMetrics for day-of-week seasonal forecasting', () => {
    // Construct historical metrics showing consistent spending and inflows over past weeks
    const historicalMetrics = [
      { day: '2026-11-01', actualCash: 20000 },
      { day: '2026-11-02', actualCash: 19000 }, // spent 1000 (Mon)
      { day: '2026-11-03', actualCash: 24000 }, // received 5000 (Tue)
      { day: '2026-11-08', actualCash: 23000 }, // spent 1000 (Mon)
      { day: '2026-11-09', actualCash: 28000 }, // received 5000 (Tue)
    ];

    const result = cashflowProjection({
      fromDate: '2026-12-07', // Monday
      toDate: '2026-12-09',   // Wednesday
      openingBalance: 30000,
      netSalaryMonthly: 0,
      salaryDays: [],
      expenses: [],
      historicalMetrics,
    });

    expect(result.series.length).toBe(3);
    expect(result.assumptions).toContain('Projections based on 12-week day-of-week seasonal deltas with recency weighting');
  });

  it('amortizes multi-day historical gaps (1 < diffDays <= 7)', () => {
    // Nov 2 (Mon) actualCash: 20000
    // Nov 5 (Thu) actualCash: 17000 -> 3-day gap, total delta = +3000 spent (diffDays = 3)
    // Daily delta should be 3000 / 3 = 1000 distributed across Tue (Nov 3), Wed (Nov 4), Thu (Nov 5).
    const historicalMetrics = [
      { day: '2026-11-02', actualCash: 20000 },
      { day: '2026-11-05', actualCash: 17000 },
    ];

    const result = cashflowProjection({
      fromDate: '2026-12-08', // Tuesday
      toDate: '2026-12-08',
      openingBalance: 10000,
      netSalaryMonthly: 0,
      salaryDays: [],
      expenses: [],
      historicalMetrics,
      livingPerDay: undefined,
    });

    expect(result.series.length).toBe(1);
    expect(result.series[0].outflow).toBe(1000);
  });
});
