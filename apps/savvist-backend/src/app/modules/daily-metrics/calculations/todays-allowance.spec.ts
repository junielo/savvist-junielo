import {
  calculateDailyAllowanceFromSpends,
  calculateDaysUntilNextPayday,
  calculateTodaysAllowance,
  deriveDailySpends,
} from './todays-allowance';

describe('calculateDaysUntilNextPayday', () => {
  it('should find days until next payday correctly', () => {
    // Paydays 15 and 30
    expect(calculateDaysUntilNextPayday('2026-10-10', 15, 30)).toBe(5); // Oct 15
    expect(calculateDaysUntilNextPayday('2026-10-15', 15, 30)).toBe(15); // Next is Oct 30
    expect(calculateDaysUntilNextPayday('2026-10-30', 15, 30)).toBe(16); // Next is Nov 15
  });

  it('should handle month end adjustment (e.g. Feb 30 -> Feb 28)', () => {
    expect(calculateDaysUntilNextPayday('2026-02-20', 15, 30)).toBe(8); // Feb 28
  });

  it('should fallback to 1 if no salary days provided', () => {
    expect(calculateDaysUntilNextPayday('2026-10-10', null, null)).toBe(1);
  });
});

describe('deriveDailySpends', () => {
  it('should derive positive spend deltas, filter out zero and inflow days, and carry across gaps', () => {
    const metrics = [
      { day: '2026-06-03', actualCash: 10000 },
      // June 4 - 6 missing: June 3 is compared against June 7 and assigned to June 7
      { day: '2026-06-07', actualCash: 8800 }, // spent 1200
      { day: '2026-06-08', actualCash: 8800 }, // 0 spent -> filtered out
      { day: '2026-06-09', actualCash: 15000 }, // inflow +6200 -> filtered out
      { day: '2026-06-10', actualCash: 14700 }, // spent 300
    ];

    const spends = deriveDailySpends(metrics);
    expect(spends).toEqual([
      { day: '2026-06-07', weekday: 0, amount: 1200 },
      { day: '2026-06-10', weekday: 3, amount: 300 },
    ]);
  });
});

describe('calculateDailyAllowanceFromSpends', () => {
  it('matches Example A: Ten past Fridays baseline (267.58)', () => {
    const fridays = [274, 150, 306, 512, 210, 252, 490, 186, 270, 250];
    expect(calculateDailyAllowanceFromSpends(fridays, fridays)).toBe(267.58);
  });

  it('matches Example B: 22 past Fridays with extreme spikes (245.28)', () => {
    const fridays = [
      274, 12500, 150, 306, 512, 210, 252, 490, 186, 270, 23468, 250, 261, 194,
      183, 274, 215, 211, 208, 197, 274, 193,
    ];
    expect(calculateDailyAllowanceFromSpends(fridays, fridays)).toBe(245.28);
  });

  it('returns 0 when there are no positive spend entries and returns the single entry when n === 1', () => {
    expect(calculateDailyAllowanceFromSpends([], [])).toBe(0);
    expect(calculateDailyAllowanceFromSpends([0, -50], [0, -10])).toBe(0);
    expect(calculateDailyAllowanceFromSpends([], [350])).toBe(350);
  });

  it('uses cold-start all-weekday pooling when target weekday has fewer than 8 entries', () => {
    const weekdaySpends = [100, 100, 100]; // < 8 entries
    const allSpends = [300, 300, 300, 300, 300];
    expect(calculateDailyAllowanceFromSpends(weekdaySpends, allSpends)).toBe(300);
  });

  it('switches to same-weekday history once target weekday reaches 8 entries', () => {
    const weekdaySpends = [100, 100, 100, 100, 100, 100, 100, 100]; // 8 entries
    const allSpends = [900, 900, 900, 900, 900, 900, 900, 900];
    expect(calculateDailyAllowanceFromSpends(weekdaySpends, allSpends)).toBe(100);
  });

  it('applies rolling 52-occurrence window (older entries age out)', () => {
    const oldEntries = Array(20).fill(1000);
    const recent52 = Array(52).fill(200);
    expect(calculateDailyAllowanceFromSpends([...oldEntries, ...recent52])).toBe(200);
  });

  it('handles zero-IQR identical spending without NaN or collapse', () => {
    const identical = [250, 250, 250, 250, 250, 250, 250, 250];
    expect(calculateDailyAllowanceFromSpends(identical)).toBe(250);
  });
});

describe('calculateTodaysAllowance', () => {
  it('computes baseline from history strictly before today and respects actualCash ceiling', () => {
    const metrics = [
      { day: '2026-10-01', actualCash: 5000 },
      { day: '2026-10-02', actualCash: 4700 }, // spent 300
      { day: '2026-10-03', actualCash: 4400 }, // spent 300
      { day: '2026-10-04', actualCash: 4100 }, // spent 300
    ];

    // No log on 2026-10-05 yet -> baseline = 300, actualCash = 4100 -> 300
    expect(calculateTodaysAllowance(metrics, '2026-10-05')).toBe(300);

    // If latest actualCash is lower than baseline (150 < 300) -> capped at 150
    const lowCashMetrics = [
      { day: '2026-10-01', actualCash: 1050 },
      { day: '2026-10-02', actualCash: 750 }, // spent 300
      { day: '2026-10-03', actualCash: 450 }, // spent 300
      { day: '2026-10-04', actualCash: 150 }, // spent 300
    ];
    expect(calculateTodaysAllowance(lowCashMetrics, '2026-10-05')).toBe(150);
  });

  it('subtracts today spent amount when user has already logged today balance', () => {
    const metrics = [
      { day: '2026-10-01', actualCash: 5000 },
      { day: '2026-10-02', actualCash: 4700 }, // spent 300
      { day: '2026-10-03', actualCash: 4400 }, // spent 300
      { day: '2026-10-04', actualCash: 4100 }, // spent 300
      { day: '2026-10-05', actualCash: 3980 }, // spent 120 today
    ];

    // Baseline 300 - 120 spent today = 180
    expect(calculateTodaysAllowance(metrics, '2026-10-05')).toBe(180);
  });

  it('floors at 0 when today spending exceeds baseline allowance', () => {
    const metrics = [
      { day: '2026-10-01', actualCash: 5000 },
      { day: '2026-10-02', actualCash: 4700 }, // spent 300
      { day: '2026-10-03', actualCash: 4400 }, // spent 300
      { day: '2026-10-05', actualCash: 3900 }, // spent 500 today (> 300)
    ];

    expect(calculateTodaysAllowance(metrics, '2026-10-05')).toBe(0);
  });

  it('does not subtract from allowance when user received money today', () => {
    const metrics = [
      { day: '2026-10-01', actualCash: 5000 },
      { day: '2026-10-02', actualCash: 4700 }, // spent 300
      { day: '2026-10-03', actualCash: 4400 }, // spent 300
      { day: '2026-10-05', actualCash: 14400 }, // received +10000 today
    ];

    expect(calculateTodaysAllowance(metrics, '2026-10-05')).toBe(300);
  });

  it('returns 0 when latest actualCash is 0', () => {
    const metrics = [
      { day: '2026-10-01', actualCash: 600 },
      { day: '2026-10-02', actualCash: 300 },
      { day: '2026-10-03', actualCash: 0 },
    ];

    expect(calculateTodaysAllowance(metrics, '2026-10-04')).toBe(0);
  });
});
