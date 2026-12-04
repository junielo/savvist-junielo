import { estimateBurnRate } from './burn-rate';

describe('estimateBurnRate', () => {
  it('calculates average daily burn rate and confidence', () => {
    const result = estimateBurnRate({
      dailyRecords: [
        { day: '2026-11-01', spent: 500 },
        { day: '2026-11-02', spent: 600 },
        { day: '2026-11-03', spent: 400 },
      ],
    });

    expect(result.averageBurnRate).toBe(500);
    expect(result.confidence).toBeDefined();
  });
});
