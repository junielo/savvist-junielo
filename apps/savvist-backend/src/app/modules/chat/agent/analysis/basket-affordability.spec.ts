import { basketAffordability } from './basket-affordability';

describe('basketAffordability compute function', () => {
  it('determines if a shopping basket is affordable', () => {
    const result = basketAffordability({
      items: [
        { name: 'GPU', amount: 35000 },
        { name: 'RAM', amount: 5000 },
      ],
      safeToSpend: 50000,
      totalFunds: 80000,
    });

    expect(result.totalCost).toBe(40000);
    expect(result.affordable).toBe(true);
    expect(result.remainingAfterPurchase).toBe(40000);
    expect(result.shortfall).toBe(0);
  });
});
