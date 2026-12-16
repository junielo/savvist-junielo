export interface BasketItem {
  name: string;
  amount: number;
}

export interface DailyMetricPoint {
  day: string; // YYYY-MM-DD
  actualCash: number;
}

export interface EvaluateBasketAffordabilityInput {
  items: BasketItem[];
  currentCash: number;
  today: string; // YYYY-MM-DD
  historicalMetrics?: DailyMetricPoint[];
}

export interface ProjectionPoint {
  date: string;
  balance: number;
  inflow?: number;
  outflow?: number;
  note?: string;
}

export interface EvaluateBasketAffordabilityResult {
  verdict: 'safe' | 'tight' | 'not_safe';
  totalCost: number;
  lowestPoint: { date: string; balance: number };
  shortfall: number;
  earliestSafeDate?: string;
  maxAffordableBasket: { items: BasketItem[]; totalCost: number };
  confidence: 'low' | 'medium' | 'high';
  series: ProjectionPoint[];
  assumptions: string[];
}

/**
 * Cashflow-Aware Historical Trend-Driven Basket Affordability Evaluation Engine.
 */
export function evaluateBasketAffordability(
  input: EvaluateBasketAffordabilityInput
): EvaluateBasketAffordabilityResult {
  const { items = [], currentCash, today, historicalMetrics = [] } = input;

  const totalCost = items.reduce((sum, i) => sum + i.amount, 0);

  // 1. Process historical metrics with gap-amortization ($1 < deltaDays <= 7$)
  const dowSpentBuckets: number[][] = Array.from({ length: 7 }, () => []);
  const dowReceivedBuckets: number[][] = Array.from({ length: 7 }, () => []);
  const spentAmounts: number[] = [];

  const sortedHistory = [...historicalMetrics].sort((a, b) => a.day.localeCompare(b.day));

  for (let i = 1; i < sortedHistory.length; i++) {
    const prev = sortedHistory[i - 1];
    const curr = sortedHistory[i];

    const prevDate = new Date(`${prev.day}T00:00:00Z`);
    const currDate = new Date(`${curr.day}T00:00:00Z`);
    if (isNaN(prevDate.getTime()) || isNaN(currDate.getTime())) continue;

    const diffDays = Math.round((currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
    const totalDelta = prev.actualCash - curr.actualCash; // positive = spent, negative = received

    if (diffDays === 1) {
      const dow = currDate.getDay();
      if (totalDelta > 0) {
        dowSpentBuckets[dow].push(totalDelta);
        spentAmounts.push(totalDelta);
      } else if (totalDelta < 0) {
        dowReceivedBuckets[dow].push(Math.abs(totalDelta));
      }
    } else if (diffDays > 1 && diffDays <= 7) {
      const dailyDelta = totalDelta / diffDays;
      // distribute across elapsed days
      for (let d = 1; d <= diffDays; d++) {
        const intermediateDate = new Date(prevDate.getTime() + d * 86400000);
        const dow = intermediateDate.getDay();
        if (dailyDelta > 0) {
          dowSpentBuckets[dow].push(dailyDelta);
          spentAmounts.push(dailyDelta);
        } else if (dailyDelta < 0) {
          dowReceivedBuckets[dow].push(Math.abs(dailyDelta));
        }
      }
    }
  }

  // Safety buffer floor: lowest spent amount in history (fallback to 0 if none)
  const safetyBufferFloor = spentAmounts.length > 0 ? Math.min(...spentAmounts) : 0;

  // Confidence score based on historical data point count
  const dataPointsCount = sortedHistory.length;
  let confidence: 'low' | 'medium' | 'high' = 'low';
  if (dataPointsCount >= 21) {
    confidence = 'high';
  } else if (dataPointsCount >= 7) {
    confidence = 'medium';
  }

  // Recency-weighted DOW averages
  const getWeightedAverage = (values: number[]): number => {
    if (values.length === 0) return 0;
    let weightedSum = 0;
    let weightTotal = 0;
    for (let idx = 0; idx < values.length; idx++) {
      const weight = idx + 1;
      weightedSum += values[idx] * weight;
      weightTotal += weight;
    }
    return weightedSum / weightTotal;
  };

  const avgSpentByDow = dowSpentBuckets.map(getWeightedAverage);
  const avgReceivedByDow = dowReceivedBuckets.map(getWeightedAverage);

  const fallbackSpent = totalCost > 0 ? totalCost / 30 : 500;
  for (let i = 0; i < 7; i++) {
    if (avgSpentByDow[i] === 0) {
      avgSpentByDow[i] = fallbackSpent;
    }
  }

  // 2. Dynamic Forward Simulation
  const series: ProjectionPoint[] = [];
  let balance = currentCash - totalCost;
  let lowestPoint = { date: today, balance };

  const startDate = new Date(`${today}T00:00:00Z`);
  const currDate = new Date(startDate);

  const maxHorizonDays = 180;
  let recoveryBufferCount = 0;
  const REQUIRED_RECOVERY_BUFFER = 6;
  let earliestSafeDate: string | undefined;

  for (let dayStep = 0; dayStep < maxHorizonDays; dayStep++) {
    const dateStr = currDate.toISOString().split('T')[0];
    const dow = currDate.getDay();

    const spent = avgSpentByDow[dow];
    const received = avgReceivedByDow[dow];

    const dayOutflow = spent;
    const dayInflow = received;

    balance = balance + dayInflow - dayOutflow;

    if (balance < lowestPoint.balance) {
      lowestPoint = { date: dateStr, balance: Math.round(balance * 100) / 100 };
    }

    series.push({
      date: dateStr,
      balance: Math.round(balance * 100) / 100,
      inflow: dayInflow > 0 ? Math.round(dayInflow * 100) / 100 : undefined,
      outflow: dayOutflow > 0 ? Math.round(dayOutflow * 100) / 100 : undefined,
    });

    // Check recovery
    if (balance >= safetyBufferFloor) {
      if (!earliestSafeDate) {
        earliestSafeDate = dateStr;
      }
      recoveryBufferCount++;
    } else {
      recoveryBufferCount = 0;
    }

    // Dynamic termination: stop if balance is safe and recovery buffer is met, or if past min horizon
    const prevBalance = dayStep > 0 ? series[dayStep - 1].balance : balance;
    const isTrendingUpOrStable = balance >= prevBalance;

    if (dayStep >= 7 && balance >= safetyBufferFloor && isTrendingUpOrStable && recoveryBufferCount >= REQUIRED_RECOVERY_BUFFER) {
      break;
    }

    currDate.setDate(currDate.getDate() + 1);
  }

  // Verdict evaluation
  let verdict: 'safe' | 'tight' | 'not_safe' = 'safe';
  if (lowestPoint.balance < 0) {
    verdict = 'not_safe';
  } else if (lowestPoint.balance < safetyBufferFloor) {
    verdict = 'tight';
  }

  const shortfall = verdict === 'not_safe' ? Math.round(Math.abs(lowestPoint.balance) * 100) / 100 : 0;

  // Max affordable basket calculation
  const affordableItems: BasketItem[] = [];
  let cumulativeCost = 0;
  const maxSpendable = Math.max(0, currentCash - safetyBufferFloor);
  for (const item of items) {
    if (cumulativeCost + item.amount <= maxSpendable) {
      affordableItems.push(item);
      cumulativeCost += item.amount;
    } else {
      break;
    }
  }

  const assumptions = [
    `Projections based on historical daily metrics with gap amortization and recency weighting`,
    `Safety buffer floor set to lowest historical daily spent amount (${Math.round(safetyBufferFloor)} PHP)`,
    `Confidence rating: ${confidence} (${dataPointsCount} historical points)`,
  ];

  return {
    verdict,
    totalCost: Math.round(totalCost * 100) / 100,
    lowestPoint,
    shortfall,
    earliestSafeDate: verdict !== 'safe' ? earliestSafeDate : undefined,
    maxAffordableBasket: {
      items: affordableItems,
      totalCost: Math.round(cumulativeCost * 100) / 100,
    },
    confidence,
    series,
    assumptions,
  };
}
