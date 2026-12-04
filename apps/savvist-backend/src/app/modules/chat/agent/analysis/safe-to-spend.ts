export const SAFE_SHARE = 0.5;
export const MAX_PAYDAYS_AHEAD = 12;
export const STALE_DAYS = 3;

export interface SafeToSpendInput {
  amount?: number;
  cash: number; // A
  netSalaryOrMonthlyIncome: number; // N
  expensesTotal: number; // E
  setAside: number; // Y
  daysUntilNextPayday: number;
  daysDuration?: number; // d
  latestEntryDay?: string;
  todayStr?: string;
}

export interface SafeToSpendResult {
  verdict: 'safe' | 'tight' | 'not_safe';
  S: number;
  allowanceBefore: number;
  allowanceAfter?: number;
  safeRange?: { min: number; max: number };
  earliestPayday?: number;
  assumptions: string[];
  isStale: boolean;
  daysUntilNextPayday: number;
}

export function safeToSpend(input: SafeToSpendInput): SafeToSpendResult {
  const {
    amount,
    cash,
    netSalaryOrMonthlyIncome,
    expensesTotal,
    setAside,
    daysUntilNextPayday,
    daysDuration,
    latestEntryDay,
    todayStr,
  } = input;

  const N = netSalaryOrMonthlyIncome;
  const A = cash;
  const E = expensesTotal;
  const Y = setAside;

  const S = Math.max(0, Math.min(N / 2, A) - Y);
  const allowanceBefore = daysUntilNextPayday > 0 ? S / daysUntilNextPayday : 0;

  const u = Math.max(0, N / 2 - E / 2 - Y);
  const c = SAFE_SHARE * u;

  let verdict: 'safe' | 'tight' | 'not_safe' = 'safe';
  let allowanceAfter: number | undefined;
  let safeRange: { min: number; max: number } | undefined;
  let earliestPayday: number | undefined;

  if (amount !== undefined && amount > 0) {
    if (amount > S) {
      verdict = 'not_safe';
    } else if (amount <= S * SAFE_SHARE) {
      verdict = 'safe';
    } else {
      verdict = 'tight';
    }
    allowanceAfter = daysUntilNextPayday > 0 ? Math.max(0, S - amount) / daysUntilNextPayday : 0;
  } else if (daysDuration !== undefined && daysDuration > 0) {
    const maxDays = Math.min(daysDuration, daysUntilNextPayday);
    const rangeMax = allowanceBefore * maxDays;
    safeRange = { min: 0, max: rangeMax };
    verdict = 'safe';
  }

  // Calculate earliest payday k if amount exceeds S or to provide when-can-I-buy
  if (amount !== undefined && amount > 0) {
    for (let k = 0; k <= MAX_PAYDAYS_AHEAD; k++) {
      const pool = S * SAFE_SHARE + k * c;
      if (pool >= amount) {
        earliestPayday = k;
        break;
      }
    }
  }

  let isStale = false;
  if (latestEntryDay && todayStr) {
    const latestDate = new Date(latestEntryDay).getTime();
    const todayDate = new Date(todayStr).getTime();
    const diffDays = (todayDate - latestDate) / (1000 * 60 * 60 * 24);
    if (diffDays > STALE_DAYS) {
      isStale = true;
    }
  }

  const assumptions = [
    'Salary stays at net salary / monthly income',
    'Expenses stay as saved',
    'User spends at allowance pace except for amount set aside',
    'No new income or unexpected costs',
    'Estimate from your own entries and not financial advice',
  ];

  return {
    verdict,
    S,
    allowanceBefore,
    allowanceAfter,
    safeRange,
    earliestPayday,
    assumptions,
    isStale,
    daysUntilNextPayday,
  };
}
