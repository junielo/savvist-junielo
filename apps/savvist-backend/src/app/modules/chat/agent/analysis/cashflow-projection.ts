export interface DailyMetricPoint {
  day: string; // YYYY-MM-DD
  actualCash: number;
}

export interface CashflowProjectionInput {
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  openingBalance: number;
  netSalaryMonthly: number;
  salaryDays: number[];
  expenses: { name: string; amount: number; dayOfMonth: number }[];
  setAside?: number;
  whatIfInflows?: { date: string; amount: number; description: string }[];
  livingPerDay?: number;
  historicalMetrics?: DailyMetricPoint[]; // Up to 12 weeks of historical daily metrics
}

export interface ProjectionPoint {
  date: string;
  balance: number;
  inflow?: number;
  outflow?: number;
  note?: string;
}

export interface CashflowProjectionResult {
  series: ProjectionPoint[];
  endPosition: number;
  lowestPoint: { date: string; balance: number };
  assumptions: string[];
}

/**
 * Day-of-Week Seasonal Cash Flow Projection Engine.
 * Uses historical actualCash deltas grouped by day of the week (1=Monday to 7=Sunday)
 * with recency weighting over up to 12 weeks of data, combined with salary and expense schedules.
 */
export function cashflowProjection(input: CashflowProjectionInput): CashflowProjectionResult {
  const {
    fromDate,
    toDate,
    openingBalance,
    netSalaryMonthly,
    salaryDays = [15, 30],
    expenses = [],
    setAside = 0,
    whatIfInflows = [],
    livingPerDay,
    historicalMetrics = [],
  } = input;

  // 1. Process historical metrics to compute day-of-week spent and received profiles
  // Day of week index: 0 = Sunday, 1 = Monday, ..., 6 = Saturday (JS getDay())
  const dowSpentBuckets: number[][] = Array.from({ length: 7 }, () => []);
  const dowReceivedBuckets: number[][] = Array.from({ length: 7 }, () => []);

  // Sort historical metrics chronologically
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
      } else if (totalDelta < 0) {
        dowReceivedBuckets[dow].push(Math.abs(totalDelta));
      }
    } else if (diffDays > 1 && diffDays <= 7) {
      const dailyDelta = totalDelta / diffDays;
      for (let d = 1; d <= diffDays; d++) {
        const intermediateDate = new Date(prevDate.getTime() + d * 86400000);
        const dow = intermediateDate.getDay();
        if (dailyDelta > 0) {
          dowSpentBuckets[dow].push(dailyDelta);
        } else if (dailyDelta < 0) {
          dowReceivedBuckets[dow].push(Math.abs(dailyDelta));
        }
      }
    }
  }

  // Helper to compute weighted average with recency bias (more recent items get higher weight)
  const getWeightedAverage = (values: number[]): number => {
    if (values.length === 0) return 0;
    let weightedSum = 0;
    let weightTotal = 0;
    // Values are ordered oldest to newest; give higher weight to the end of the array
    for (let idx = 0; idx < values.length; idx++) {
      const weight = idx + 1; // linear recency weight
      weightedSum += values[idx] * weight;
      weightTotal += weight;
    }
    return weightedSum / weightTotal;
  };

  // Compute baseline daily spent and received averages per day of week
  const avgSpentByDow: number[] = dowSpentBuckets.map(getWeightedAverage);
  const avgReceivedByDow: number[] = dowReceivedBuckets.map(getWeightedAverage);

  // Fallback defaults if history is empty or sparse
  const fallbackDailySpent = expenses.reduce((sum, e) => sum + e.amount, 0) / 30 + (netSalaryMonthly * 0.5) / 30;
  for (let i = 0; i < 7; i++) {
    if (avgSpentByDow[i] === 0) {
      avgSpentByDow[i] = fallbackDailySpent;
    }
  }

  const series: ProjectionPoint[] = [];
  let currentBalance = openingBalance;
  let lowestPoint = { date: fromDate, balance: openingBalance };

  const startDate = new Date(`${fromDate}T00:00:00Z`);
  const endDate = new Date(`${toDate}T00:00:00Z`);
  const curr = new Date(startDate);

  while (curr <= endDate) {
    const dateStr = curr.toISOString().split('T')[0];
    const dayOfMonth = curr.getDate();
    const dow = curr.getDay(); // 0-6

    let dayInflow = 0;
    let dayOutflow = 0;
    const notes: string[] = [];

    // 1. Check salary days
    if (salaryDays.includes(dayOfMonth)) {
      const salaryPart = netSalaryMonthly / salaryDays.length;
      dayInflow += salaryPart;
      notes.push('Payday');

      if (setAside > 0 && salaryDays.length > 0) {
        const setAsidePart = setAside / salaryDays.length;
        dayOutflow += setAsidePart;
        notes.push('Savings Set-Aside');
      }
    }

    // 2. Check what-if inflows
    const inflowMatch = whatIfInflows.find((i) => i.date === dateStr);
    if (inflowMatch) {
      dayInflow += inflowMatch.amount;
      notes.push(inflowMatch.description);
    }

    // 3. Check scheduled expenses on this day of month
    const matchingExpenses = expenses.filter((e) => e.dayOfMonth === dayOfMonth);
    for (const exp of matchingExpenses) {
      dayOutflow += exp.amount;
      notes.push(`Expense: ${exp.name}`);
    }

    // 4. Apply Day-of-Week seasonal baseline spent & received (or livingPerDay override)
    const seasonalSpent = typeof livingPerDay === 'number' ? livingPerDay : avgSpentByDow[dow];
    const seasonalReceived = avgReceivedByDow[dow];

    dayOutflow += seasonalSpent;
    if (seasonalReceived > 0 && !salaryDays.includes(dayOfMonth)) {
      dayInflow += seasonalReceived;
      notes.push('Seasonal Inflow');
    }

    currentBalance = currentBalance + dayInflow - dayOutflow;

    series.push({
      date: dateStr,
      balance: Math.round(currentBalance * 100) / 100,
      inflow: dayInflow > 0 ? Math.round(dayInflow * 100) / 100 : undefined,
      outflow: dayOutflow > 0 ? Math.round(dayOutflow * 100) / 100 : undefined,
      note: notes.length > 0 ? notes.join(', ') : undefined,
    });

    if (currentBalance < lowestPoint.balance) {
      lowestPoint = { date: dateStr, balance: Math.round(currentBalance * 100) / 100 };
    }

    curr.setUTCDate(curr.getUTCDate() + 1);
  }

  const assumptions = [
    'Projections based on 12-week day-of-week seasonal deltas with recency weighting',
    'Salary distributed across configured paydays',
    'Recurring expenses applied on their respective days of the month',
    'Estimates only, not financial guarantees',
  ];

  return {
    series,
    endPosition: Math.round(currentBalance * 100) / 100,
    lowestPoint,
    assumptions,
  };
}
