import { evaluateBasketAffordability } from './evaluate-basket-affordability';

describe('evaluateBasketAffordability', () => {
  const mockHistoricalMetrics = [
    { day: '2026-11-01', actualCash: 50000 },
    { day: '2026-11-03', actualCash: 48000 }, // spent 2000
    { day: '2026-11-04', actualCash: 55000 }, // received salary inflow 7000
    { day: '2026-11-10', actualCash: 52000 }, // spent 3000
  ];

  it('evaluates a safe basket purchase correctly', () => {
    const result = evaluateBasketAffordability({
      items: [
        { name: 'Keyboard', amount: 3000 },
        { name: 'Mouse', amount: 1500 },
      ],
      currentCash: 52000,
      today: '2026-11-15',
      historicalMetrics: mockHistoricalMetrics,
    });

    expect(result.verdict).toBe('safe');
    expect(result.totalCost).toBe(4500);
    expect(result.confidence).toBeDefined();
    expect(result.series.length).toBeGreaterThan(0);
    expect(result.lowestPoint).toBeDefined();
  });

  it('evaluates a not-safe basket purchase and provides shortfall, lowestPoint, and maxAffordableBasket', () => {
    const result = evaluateBasketAffordability({
      items: [
        { name: 'Laptop', amount: 48000 },
      ],
      currentCash: 40000,
      today: '2026-11-15',
      historicalMetrics: mockHistoricalMetrics,
    });

    expect(result.verdict).toBe('not_safe');
    expect(result.totalCost).toBe(48000);
    expect(result.shortfall).toBeGreaterThan(0);
    expect(result.lowestPoint.balance).toBeLessThan(0);
    expect(result.maxAffordableBasket).toBeDefined();
    expect(result.series.length).toBeGreaterThan(0);
  });
});
