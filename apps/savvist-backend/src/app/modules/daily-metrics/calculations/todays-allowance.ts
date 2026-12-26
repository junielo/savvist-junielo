export function calculateDaysUntilNextPayday(
  todayStr: string,
  salaryDay1?: number | null,
  salaryDay2?: number | null,
): number {
  if (!salaryDay1 && !salaryDay2) {
    return 1;
  }

  const rawPaydays = [salaryDay1, salaryDay2].filter(
    (d): d is number => d != null && !isNaN(d) && d >= 1 && d <= 31,
  );
  if (rawPaydays.length === 0) {
    return 1;
  }
  rawPaydays.sort((a, b) => a - b);

  const [yearStr, monthStr, dayStr] = todayStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10); // 1-12
  const currentDay = parseInt(dayStr, 10);

  const getMaxDay = (y: number, m: number) => new Date(y, m, 0).getDate();

  const potentialPaydays: Date[] = [];

  for (let mOffset = 0; mOffset <= 2; mOffset++) {
    let targetMonth = month + mOffset;
    let targetYear = year;
    while (targetMonth > 12) {
      targetMonth -= 12;
      targetYear += 1;
    }
    const maxD = getMaxDay(targetYear, targetMonth);
    for (const pd of rawPaydays) {
      const effectiveDay = Math.min(pd, maxD);
      const dateObj = new Date(Date.UTC(targetYear, targetMonth - 1, effectiveDay));
      potentialPaydays.push(dateObj);
    }
  }

  const todayDate = new Date(Date.UTC(year, month - 1, currentDay));

  let nextPayday: Date | null = null;
  for (const pdDate of potentialPaydays) {
    if (pdDate.getTime() > todayDate.getTime()) {
      nextPayday = pdDate;
      break;
    }
  }

  if (!nextPayday) {
    return 1;
  }

  const diffMs = nextPayday.getTime() - todayDate.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays);
}

export interface DailyAllowanceOptions {
  commonShare?: number;
  oldestWeight?: number;
  capMultiplier?: number;
  minWeekdayEntries?: number;
  maxHistory?: number;
  iqrFloorRatio?: number;
  iqrFloorMin?: number;
  closenessFloor?: number;
}

export interface DailyCashSnapshot {
  day: string; // YYYY-MM-DD
  actualCash: number;
}

export interface DailySpendEntry {
  day: string; // YYYY-MM-DD
  weekday: number; // 0 (Sun) - 6 (Sat)
  amount: number;
}

export const DEFAULT_DAILY_ALLOWANCE_OPTIONS: Required<DailyAllowanceOptions> = {
  commonShare: 0.8,
  oldestWeight: 0.8,
  capMultiplier: 2.0,
  minWeekdayEntries: 8,
  maxHistory: 52,
  iqrFloorRatio: 0.1,
  iqrFloorMin: 20,
  closenessFloor: 10,
};

function median(sorted: number[]): number {
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[m]
    : (sorted[m - 1] + sorted[m]) / 2;
}

export function getWeekday(dayStr: string): number {
  return new Date(`${dayStr}T00:00:00.000Z`).getUTCDay();
}

export function getLocalDateString(timeZone = 'Asia/Manila', now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/**
 * Derives daily spending entries from chronological actualCash snapshots.
 * Compares each logged day against the immediately preceding logged day
 * (carrying forward across gaps and assigning the drop to curr.day).
 * Filters out zero-spend days and inflow/income days (delta <= 0).
 */
export function deriveDailySpends(metrics: DailyCashSnapshot[]): DailySpendEntry[] {
  if (metrics.length < 2) {
    return [];
  }

  const sorted = [...metrics].sort((a, b) => a.day.localeCompare(b.day));
  const spends: DailySpendEntry[] = [];

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const delta = Math.round((prev.actualCash - curr.actualCash) * 100) / 100;
    if (delta > 0) {
      spends.push({
        day: curr.day,
        weekday: getWeekday(curr.day),
        amount: delta,
      });
    }
  }

  return spends;
}

/**
 * Computes the suggested daily allowance from historical spending amounts
 * using dynamic IQR capping, Gaussian density ("usual") weighting,
 * linear recency weighting, cold-start pooling, and a rolling window.
 */
export function calculateDailyAllowanceFromSpends(
  weekdaySpends: number[],
  allSpends?: number[],
  options?: DailyAllowanceOptions,
): number {
  const {
    commonShare,
    oldestWeight,
    capMultiplier,
    minWeekdayEntries,
    maxHistory,
    iqrFloorRatio,
    iqrFloorMin,
    closenessFloor,
  } = { ...DEFAULT_DAILY_ALLOWANCE_OPTIONS, ...options };

  // 1. Filter out zero-spend / non-positive days
  const wd = weekdaySpends.filter((a) => a > 0);

  // 2. Cold start: pool all weekdays until the target weekday reaches threshold
  const spendsPool =
    wd.length < minWeekdayEntries && allSpends !== undefined
      ? allSpends.filter((a) => a > 0)
      : wd;

  // 3. Rolling window: keep only the most recent maxHistory occurrences
  const spends = spendsPool.slice(-maxHistory);
  const n = spends.length;

  if (n === 0) {
    return 0;
  }
  if (n === 1) {
    return Math.round(spends[0] * 100) / 100;
  }

  // 4. Dynamic cap with IQR floor (prevents zero-IQR trap)
  const rawSorted = [...spends].sort((a, b) => a - b);
  const half = Math.floor(n / 2);
  const q1 = median(rawSorted.slice(0, half));
  const q3 = median(rawSorted.slice(n - half));
  const med = median(rawSorted);
  const iqr = Math.max(q3 - q1, med * iqrFloorRatio, iqrFloorMin);
  const cap = med + capMultiplier * iqr;

  // 5. Apply cap while preserving original chronological order
  const cappedSpends = spends.map((a) => Math.min(a, cap));

  // 6. Closeness radius (h) on the capped data with minimum floor
  const x = [...cappedSpends].sort((a, b) => a - b);
  const h = Math.max(
    (median(x.slice(n - half)) - median(x.slice(0, half))) / 2,
    closenessFloor,
  );

  // 7. Score each entry for usual (density) and recent (recency)
  let cSum = 0;
  let cTotal = 0;
  let rSum = 0;
  let rTotal = 0;
  const denom = n - 1 || 1;
  const twoHSquared = 2 * h * h;

  for (let i = 0; i < n; i++) {
    const a = cappedSpends[i];
    const position = n - 1 - i; // newest = 0, oldest = n - 1
    let density = 0;
    for (let j = 0; j < n; j++) {
      const diff = a - cappedSpends[j];
      density += Math.exp(-(diff * diff) / twoHSquared);
    }
    const recency = 1 - (1 - oldestWeight) * (position / denom);
    cSum += density * a;
    cTotal += density;
    rSum += recency * a;
    rTotal += recency;
  }

  const usual = cSum / cTotal;
  const recent = rSum / rTotal;
  const rawAllowance = commonShare * usual + (1 - commonShare) * recent;
  return Math.max(0, Math.round(rawAllowance * 100) / 100);
}

/**
 * Computes Today's Allowance from dailyMetrics snapshots up to targetDay:
 * - Baseline allowance is derived strictly from historical spending before targetDay (<= yesterday).
 * - If the user has already logged a balance for targetDay, today's spent amount
 *   (max(0, prevActualCash - todayActualCash)) is subtracted from the baseline allowance.
 * - The final allowance is capped by the latest actualCash (and returns 0 if actualCash <= 0).
 */
export function calculateTodaysAllowance(
  metrics: DailyCashSnapshot[],
  targetDay: string,
  options?: DailyAllowanceOptions,
): number {
  const relevant = metrics
    .filter((m) => m.day <= targetDay)
    .sort((a, b) => a.day.localeCompare(b.day));

  if (relevant.length === 0) {
    return 0;
  }

  const pastMetrics = relevant.filter((m) => m.day < targetDay);
  const todayMetric = relevant.find((m) => m.day === targetDay);

  const latestActualCash = todayMetric
    ? todayMetric.actualCash
    : pastMetrics[pastMetrics.length - 1]?.actualCash ?? 0;

  if (latestActualCash <= 0) {
    return 0;
  }

  const pastSpends = deriveDailySpends(pastMetrics);
  const targetWeekday = getWeekday(targetDay);
  const weekdaySpends = pastSpends
    .filter((s) => s.weekday === targetWeekday)
    .map((s) => s.amount);
  const allSpends = pastSpends.map((s) => s.amount);

  const baselineAllowance = calculateDailyAllowanceFromSpends(
    weekdaySpends,
    allSpends,
    options,
  );

  let remainingAllowance = baselineAllowance;
  if (todayMetric && pastMetrics.length > 0) {
    const prevActualCash = pastMetrics[pastMetrics.length - 1].actualCash;
    const spentToday = Math.max(0, prevActualCash - todayMetric.actualCash);
    remainingAllowance = Math.max(0, baselineAllowance - spentToday);
  }

  const cappedByActualCash = Math.min(remainingAllowance, latestActualCash);
  return Math.max(0, Math.round(cappedByActualCash * 100) / 100);
}
