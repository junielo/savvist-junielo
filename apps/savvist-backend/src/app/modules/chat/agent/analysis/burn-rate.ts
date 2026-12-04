export interface DailySpendRecord {
  day: string;
  spent: number;
}

export interface BurnRateInput {
  dailyRecords: DailySpendRecord[];
}

export interface BurnRateResult {
  averageBurnRate: number;
  confidence: 'low' | 'medium' | 'high';
  largeDays: DailySpendRecord[];
  assumptions: string[];
}

export function estimateBurnRate(input: BurnRateInput): BurnRateResult {
  const { dailyRecords } = input;
  if (!dailyRecords || dailyRecords.length === 0) {
    return {
      averageBurnRate: 0,
      confidence: 'low',
      largeDays: [],
      assumptions: ['No daily records provided'],
    };
  }

  const totalSpent = dailyRecords.reduce((sum, r) => sum + r.spent, 0);
  const averageBurnRate = totalSpent / dailyRecords.length;

  const confidence = dailyRecords.length >= 14 ? 'high' : dailyRecords.length >= 7 ? 'medium' : 'low';
  const threshold = averageBurnRate * 2.5;
  const largeDays = dailyRecords.filter((r) => r.spent > threshold);

  return {
    averageBurnRate,
    confidence,
    largeDays,
    assumptions: ['Based on historical daily records', 'Unusual spikes flagged as large days'],
  };
}
