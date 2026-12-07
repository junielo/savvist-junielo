import { goalPlan } from './goal-plan';

describe('goalPlan compute function', () => {
  it('calculates goal achievability and required monthly savings', () => {
    const result = goalPlan({
      currentFunds: 50000,
      targetAmount: 100000,
      targetDate: '2026-12-31',
      monthlyIncome: 40000,
      monthlyBurnRate: 25000,
      today: '2026-06-31',
    });

    expect(result.achievable).toBeDefined();
    expect(result.requiredMonthlySavings).toBeGreaterThanOrEqual(0);
    expect(typeof result.recommendation).toBe('string');
  });
});
