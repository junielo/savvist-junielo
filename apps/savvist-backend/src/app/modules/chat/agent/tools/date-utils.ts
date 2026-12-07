// agent/tools/date-utils.ts
// Pure date helpers. Dates are plain "YYYY-MM-DD" strings, so there is no time-of-day
// or time-zone drift once "today" has been resolved in the user's time zone.

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function validateTimeZone(tz?: string): string {
  if (tz && isValidTimeZone(tz)) {
    return tz;
  }
  console.warn(`[DateUtils] Invalid or missing timeZone "${tz}", falling back to Asia/Manila`);
  return 'Asia/Manila';
}

export function todayIn(timeZone: string, now: Date = new Date()): string {
  const tz = validateTimeZone(timeZone);
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Returns "YYYY-MM-DD", or null if the combination is not a real calendar date. */
export function toIso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`. Negative when `to` is before `from`. */
export function daysBetween(from: string, to: string): number {
  const utc = (d: string) => {
    const [y, m, day] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function subDays(date: string, n: number): string {
  return addDays(date, -n);
}

/** Returns the number of calendar days in a given year and month (1 = Jan ... 12 = Dec). */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Computes the next calendar date (YYYY-MM-DD) for a recurring expense on or after `today`.
 * Handles month-end clamping (e.g. day 31 in April clamps to 30; in Feb clamps to 28/29).
 * If `months` is provided and non-empty, only those month numbers (1-12) are eligible.
 */
export function computeNextDueDate(
  dayOfMonth: number,
  months: number[] = [],
  timeZone: string,
  now: Date = new Date(),
): string | null {
  if (dayOfMonth < 1 || dayOfMonth > 31) return null;

  const today = todayIn(timeZone, now);
  const [currYear, currMonth] = today.split('-').map(Number);
  if (!currYear || !currMonth) return null;

  // Search forward up to 24 months (two complete annual cycles)
  for (let offset = 0; offset <= 24; offset++) {
    const totalMonthIndex = currMonth - 1 + offset;
    const year = currYear + Math.floor(totalMonthIndex / 12);
    const month = (totalMonthIndex % 12) + 1;

    if (months && months.length > 0 && !months.includes(month)) {
      continue;
    }

    const maxDay = daysInMonth(year, month);
    const day = Math.min(dayOfMonth, maxDay);
    const iso = toIso(year, month, day);

    if (iso && iso >= today) {
      return iso;
    }
  }

  return null;
}

/**
 * Computes the previous calendar date (YYYY-MM-DD) for a recurring expense on or before `today`.
 * Handles month-end clamping (e.g. day 31 in April clamps to 30; in Feb clamps to 28/29).
 * If `months` is provided and non-empty, only those month numbers (1-12) are eligible.
 */
export function computePreviousDueDate(
  dayOfMonth: number,
  months: number[] = [],
  timeZone: string,
  now: Date = new Date(),
): string | null {
  if (dayOfMonth < 1 || dayOfMonth > 31) return null;

  const today = todayIn(timeZone, now);
  const [currYear, currMonth] = today.split('-').map(Number);
  if (!currYear || !currMonth) return null;

  // Search backward up to 24 months (two complete annual cycles)
  for (let offset = 0; offset >= -24; offset--) {
    let year = currYear;
    let month = currMonth + offset;
    while (month < 1) {
      month += 12;
      year -= 1;
    }

    if (months && months.length > 0 && !months.includes(month)) {
      continue;
    }

    const maxDay = daysInMonth(year, month);
    const day = Math.min(dayOfMonth, maxDay);
    const iso = toIso(year, month, day);

    if (iso && iso <= today) {
      return iso;
    }
  }

  return null;
}

export interface DueDateInfo {
  nextDueDate: string | null;
  daysUntilDue: number | null;
  previousDueDate?: string | null;
}

/**
 * Returns nextDueDate, daysUntilDue, and previousDueDate computed relative to `today`.
 */
export function computeExpenseDueDateInfo(
  expense: { dayOfMonth: number; months?: number[] },
  timeZone: string,
  now: Date = new Date(),
): DueDateInfo {
  const today = todayIn(timeZone, now);
  const nextDueDate = computeNextDueDate(expense.dayOfMonth, expense.months, timeZone, now);
  const previousDueDate = computePreviousDueDate(expense.dayOfMonth, expense.months, timeZone, now);
  const daysUntilDue = nextDueDate ? daysBetween(today, nextDueDate) : null;
  return { nextDueDate, daysUntilDue, previousDueDate };
}

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

function monthNumber(word: string): number {
  if (word.length < 3) return 0;
  const i = MONTHS.findIndex((name) => name.startsWith(word));
  return i === -1 ? 0 : i + 1;
}

export type NormalizeResult =
  | { ok: true; date: string; note?: string }
  | { ok: false; error: string };

/**
 * Converts common date phrasings to YYYY-MM-DD.
 * Supports: ISO, "today/tomorrow/yesterday", "in N days", "Nov 15", "15 Nov 2026",
 * "November 15, 2026", and numeric "11/15/2026" (month/day/year unless the first part > 12).
 * When the year is missing, uses the next occurrence on or after `today`.
 */
export function normalizeDate(input: string, today: string): NormalizeResult {
  const s = input.trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ');
  const fail = (): NormalizeResult => ({
    ok: false,
    error: `Could not read "${input}" as a date. Ask the user for a clearer date.`,
  });
  const good = (date: string, note?: string): NormalizeResult => ({ ok: true, date, ...(note ? { note } : {}) });

  if (s === 'today') return good(today);
  if (s === 'tomorrow') return good(addDays(today, 1));
  if (s === 'yesterday') return good(addDays(today, -1));

  if (s === 'end of this year' || s === 'end of the year') {
    const year = Number(today.slice(0, 4));
    return good(`${year}-12-31`);
  }
  if (s === 'end of month' || s === 'end of this month') {
    const [y, m] = today.split('-').map(Number);
    const lastDay = daysInMonth(y, m);
    return good(toIso(y, m, lastDay)!);
  }
  if (s === 'next month') {
    const [y, m] = today.split('-').map(Number);
    let nextY = y;
    let nextM = m + 1;
    if (nextM > 12) {
      nextM = 1;
      nextY++;
    }
    return good(toIso(nextY, nextM, 1)!);
  }

  let m = s.match(/^in (\d{1,4}) days?$/);
  if (m) return good(addDays(today, Number(m[1])));

  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) {
    const iso = toIso(Number(m[1]), Number(m[2]), Number(m[3]));
    return iso ? good(iso) : fail();
  }

  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const [month, day] = a > 12 ? [b, a] : [a, b];
    const iso = toIso(year, month, day);
    if (!iso) return fail();
    return good(iso, a <= 12 && b <= 12 && a !== b ? 'Read as month/day/year.' : undefined);
  }

  const withYear = (year: number | undefined, month: number, day: number): NormalizeResult => {
    if (!month) return fail();
    if (year !== undefined) {
      const iso = toIso(year, month, day);
      return iso ? good(iso) : fail();
    }
    const thisYear = Number(today.slice(0, 4));
    let iso = toIso(thisYear, month, day);
    if (iso && iso < today) iso = toIso(thisYear + 1, month, day);
    return iso ? good(iso, 'Year not given; used the next occurrence on or after today.') : fail();
  };

  // "nov 15", "november 15 2026", "nov 15th"
  m = s.match(/^([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))?$/);
  if (m) return withYear(m[3] ? Number(m[3]) : undefined, monthNumber(m[1]), Number(m[2]));

  // "15 nov", "15th november 2026"
  m = s.match(/^(\d{1,2})(?:st|nd|rd|th)? ([a-z]{3,9})\.?(?: (\d{4}))?$/);
  if (m) return withYear(m[3] ? Number(m[3]) : undefined, monthNumber(m[2]), Number(m[1]));

  return fail();
}

export function getOrdinalSuffix(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}

export function formatOrdinal(n: number): string {
  return `${n}${getOrdinalSuffix(n)}`;
}

export function getPaydays(
  from: string,
  to: string,
  salaryDay1?: number | null,
  salaryDay2?: number | null,
): { date: string; amount?: number }[] {
  const paydays: { date: string; amount?: number }[] = [];
  if (!salaryDay1 && !salaryDay2) return paydays;

  const [fromY, fromM] = from.split('-').map(Number);
  const [toY, toM] = to.split('-').map(Number);
  if (!fromY || !fromM || !toY || !toM) return paydays;

  let currY = fromY;
  let currM = fromM;

  while (currY < toY || (currY === toY && currM <= toM)) {
    const maxDay = daysInMonth(currY, currM);
    const daysToCheck = [salaryDay1, salaryDay2].filter((d): d is number => d != null && d > 0);

    for (const d of daysToCheck) {
      const day = Math.min(d, maxDay);
      const iso = toIso(currY, currM, day);
      if (iso && iso >= from && iso <= to) {
        paydays.push({ date: iso });
      }
    }

    currM++;
    if (currM > 12) {
      currM = 1;
      currY++;
    }
  }

  return paydays.sort((a, b) => a.date.localeCompare(b.date));
}

export function expandExpenseOccurrences(
  expense: { dayOfMonth: number; months?: number[]; amount?: number; name?: string },
  from: string,
  to: string,
): { date: string; name?: string; amount?: number }[] {
  const occurrences: { date: string; name?: string; amount?: number }[] = [];
  const [fromY, fromM] = from.split('-').map(Number);
  const [toY, toM] = to.split('-').map(Number);
  if (!fromY || !fromM || !toY || !toM) return occurrences;

  let currY = fromY;
  let currM = fromM;

  while (currY < toY || (currY === toY && currM <= toM)) {
    if (!expense.months || expense.months.length === 0 || expense.months.includes(currM)) {
      const maxDay = daysInMonth(currY, currM);
      const day = Math.min(expense.dayOfMonth, maxDay);
      const iso = toIso(currY, currM, day);
      if (iso && iso >= from && iso <= to) {
        occurrences.push({
          date: iso,
          ...(expense.name ? { name: expense.name } : {}),
          ...(expense.amount !== undefined ? { amount: expense.amount } : {}),
        });
      }
    }

    currM++;
    if (currM > 12) {
      currM = 1;
      currY++;
    }
  }

  return occurrences.sort((a, b) => a.date.localeCompare(b.date));
}

export function computeDayFacts(day: string, timeZone: string): { dayOfWeek: string; nthWeek: number } {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const daysOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const dayOfWeek = daysOfWeek[dt.getUTCDay()];
  const nthWeek = Math.ceil(d / 7);
  return { dayOfWeek, nthWeek };
}

export function computeDailyDelta(
  prevPosition: { cash: number; savings: number; credit: number },
  currPosition: { cash: number; savings: number; credit: number },
): { spentAmount: number; receivedAmount: number } {
  const prevNet = prevPosition.cash + prevPosition.savings - prevPosition.credit;
  const currNet = currPosition.cash + currPosition.savings - currPosition.credit;
  const delta = currNet - prevNet;
  const spentAmount = Math.max(0, -delta);
  const receivedAmount = Math.max(0, delta);
  return { spentAmount, receivedAmount };
}