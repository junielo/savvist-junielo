import { safeToSpend } from './safe-to-spend';

describe('safeToSpend', () => {
  it('evaluates a safe purchase now when amount is within half of S', () => {
    const result = safeToSpend({
      amount: 1000,
      cash: 10000,
      netSalaryOrMonthlyIncome: 20000,
      expensesTotal: 5000,
      setAside: 0,
      daysUntilNextPayday: 10,
    });

    expect(result.verdict).toBe('safe');
    expect(result.S).toBe(10000); // min(20000/2, 10000) - 0 = 10000
    expect(result.allowanceBefore).toBe(1000); // 10000 / 10
    expect(result.allowanceAfter).toBe(900); // (10000 - 1000) / 10
  });

  it('evaluates a tight purchase now when amount is between half of S and S', () => {
    const result = safeToSpend({
      amount: 6000,
      cash: 10000,
      netSalaryOrMonthlyIncome: 20000,
      expensesTotal: 5000,
      setAside: 0,
      daysUntilNextPayday: 10,
    });

    expect(result.verdict).toBe('tight');
    expect(result.allowanceAfter).toBe(400); // (10000 - 6000) / 10 = 400 (below half of allowanceBefore 1000)
  });

  it('evaluates a not safe purchase now when amount exceeds S', () => {
    const result = safeToSpend({
      amount: 12000,
      cash: 10000,
      netSalaryOrMonthlyIncome: 20000,
      expensesTotal: 5000,
      setAside: 0,
      daysUntilNextPayday: 10,
    });

    expect(result.verdict).toBe('not_safe');
  });

  it('calculates when an item can be bought (k paydays ahead)', () => {
    // S = 2000, SAFE_SHARE = 0.5 -> S*SAFE_SHARE = 1000.
    // If x = 5000, k=0 pool is 1000 (not enough).
    // u = max(0, 20000/2 - 5000/2 - 0) = 10000 - 2500 = 7500. c = 0.5 * 7500 = 3750.
    // k=1: 1000 + 3750 = 4750 (still < 5000)
    // k=2: 1000 + 2*3750 = 8500 >= 5000 -> earliestPayday = 2
    const result = safeToSpend({
      amount: 5000,
      cash: 2000,
      netSalaryOrMonthlyIncome: 20000,
      expensesTotal: 5000,
      setAside: 0,
      daysUntilNextPayday: 5,
    });

    expect(result.earliestPayday).toBe(2);
  });
});
