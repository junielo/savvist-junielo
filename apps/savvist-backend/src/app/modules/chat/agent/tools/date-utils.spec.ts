import {
  daysInMonth,
  computeNextDueDate,
  computePreviousDueDate,
  computeExpenseDueDateInfo,
  daysBetween,
  addDays,
  subDays,
  getOrdinalSuffix,
  formatOrdinal,
  validateTimeZone,
} from './date-utils';

describe('date-utils with timeZone', () => {
  describe('ordinal helpers', () => {
    it('returns correct ordinal suffixes and formatted strings', () => {
      expect(getOrdinalSuffix(1)).toBe('st');
      expect(getOrdinalSuffix(2)).toBe('nd');
      expect(getOrdinalSuffix(3)).toBe('rd');
      expect(getOrdinalSuffix(4)).toBe('th');
      expect(getOrdinalSuffix(11)).toBe('th');
      expect(getOrdinalSuffix(12)).toBe('th');
      expect(getOrdinalSuffix(13)).toBe('th');
      expect(getOrdinalSuffix(21)).toBe('st');
      expect(getOrdinalSuffix(22)).toBe('nd');
      expect(getOrdinalSuffix(23)).toBe('rd');
      expect(getOrdinalSuffix(31)).toBe('st');

      expect(formatOrdinal(1)).toBe('1st');
      expect(formatOrdinal(5)).toBe('5th');
      expect(formatOrdinal(20)).toBe('20th');
      expect(formatOrdinal(22)).toBe('22nd');
    });
  });

  describe('validateTimeZone', () => {
    it('accepts valid IANA timezones and falls back to Asia/Manila for invalid ones', () => {
      expect(validateTimeZone('Asia/Manila')).toBe('Asia/Manila');
      expect(validateTimeZone('UTC')).toBe('UTC');
      expect(validateTimeZone('Invalid/Zone')).toBe('Asia/Manila');
    });
  });

  describe('Manila midnight timezone handling (E1/N3)', () => {
    it('resolves correct date in Manila when UTC is still the previous day', () => {
      // 2026-03-01T00:30:00+08:00 is 2026-02-28T16:30:00Z
      const now = new Date('2026-02-28T16:30:00.000Z');
      const next = computeNextDueDate(1, [], 'Asia/Manila', now);
      // In Manila (UTC+8), it is March 1, 2026. Day 1 is due today (2026-03-01).
      // In UTC, it would be Feb 28, and day 1 would be Mar 1 as well, but let's test a date where UTC vs Manila differ:
      // Say 2026-02-28T23:30:00Z -> Manila is 2026-03-01T07:30:00+08:00.
      const now2 = new Date('2026-02-28T23:30:00.000Z');
      const next2 = computeNextDueDate(1, [], 'Asia/Manila', now2);
      expect(next2).toBe('2026-03-01');
    });
  });

  describe('computeNextDueDate', () => {
    it('computes next due date in the current month when today is before the day', () => {
      const now = new Date('2026-11-05T10:00:00+08:00');
      const next = computeNextDueDate(15, [], 'Asia/Manila', now);
      expect(next).toBe('2026-11-15');
    });

    it('returns today if expense is due today', () => {
      const now = new Date('2026-11-09T10:00:00+08:00');
      const next = computeNextDueDate(9, [], 'Asia/Manila', now);
      expect(next).toBe('2026-11-09');
    });

    it('rolls over to next month if today is after the day of the current month', () => {
      const now = new Date('2026-11-09T10:00:00+08:00');
      const next = computeNextDueDate(1, [], 'Asia/Manila', now);
      expect(next).toBe('2026-12-01');
    });

    it('clamps day of month to last day of month if day exceeds month length', () => {
      const now = new Date('2026-02-10T10:00:00+08:00');
      const next = computeNextDueDate(31, [], 'Asia/Manila', now);
      expect(next).toBe('2026-02-28');
    });

    it('respects restricted months array', () => {
      const now = new Date('2026-04-01T10:00:00+08:00');
      const next = computeNextDueDate(15, [3, 9], 'Asia/Manila', now);
      expect(next).toBe('2026-09-15');
    });

    it('rolls over into the next year if all matching months in current year have passed', () => {
      const now = new Date('2026-11-09T10:00:00+08:00');
      const next = computeNextDueDate(1, [1], 'Asia/Manila', now);
      expect(next).toBe('2027-01-01');
    });

    it('returns null for invalid dayOfMonth', () => {
      const now = new Date('2026-11-09T10:00:00+08:00');
      expect(computeNextDueDate(0, [], 'Asia/Manila', now)).toBeNull();
      expect(computeNextDueDate(32, [], 'Asia/Manila', now)).toBeNull();
    });
  });

  describe('computePreviousDueDate', () => {
    it('computes previous due date in the current month when today is after the day', () => {
      const now = new Date('2026-11-09T10:00:00+08:00');
      const prev = computePreviousDueDate(5, [], 'Asia/Manila', now);
      expect(prev).toBe('2026-11-05');
    });

    it('returns today if expense is due today', () => {
      const now = new Date('2026-11-09T10:00:00+08:00');
      const prev = computePreviousDueDate(9, [], 'Asia/Manila', now);
      expect(prev).toBe('2026-11-09');
    });

    it('rolls back to previous month if today is before the day of the current month', () => {
      const now = new Date('2026-11-09T10:00:00+08:00');
      const prev = computePreviousDueDate(15, [], 'Asia/Manila', now);
      expect(prev).toBe('2026-10-15');
    });

    it('respects restricted months array', () => {
      const now = new Date('2026-11-09T10:00:00+08:00');
      const prev = computePreviousDueDate(15, [3, 9], 'Asia/Manila', now);
      expect(prev).toBe('2026-09-15');
    });
  });

  describe('computeExpenseDueDateInfo', () => {
    it('computes nextDueDate and daysUntilDue properly', () => {
      const now = new Date('2026-11-09T10:00:00+08:00');
      const info = computeExpenseDueDateInfo({ dayOfMonth: 1, months: [] }, 'Asia/Manila', now);
      expect(info.nextDueDate).toBe('2026-12-01');
      expect(info.daysUntilDue).toBe(22);
    });

    it('computes daysUntilDue = 0 when due today', () => {
      const now = new Date('2026-11-09T10:00:00+08:00');
      const info = computeExpenseDueDateInfo({ dayOfMonth: 9, months: [] }, 'Asia/Manila', now);
      expect(info.nextDueDate).toBe('2026-11-09');
      expect(info.daysUntilDue).toBe(0);
    });
  });

  describe('daysBetween and addDays', () => {
    it('computes difference between two ISO dates', () => {
      expect(daysBetween('2026-11-09', '2026-12-01')).toBe(22);
      expect(daysBetween('2026-12-01', '2026-11-09')).toBe(-22);
      expect(daysBetween('2026-11-09', '2026-11-09')).toBe(0);
    });

    it('adds days to date', () => {
      expect(addDays('2026-11-09', 5)).toBe('2026-11-14');
      expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    });

    it('subtracts days from date', () => {
      expect(subDays('2026-11-09', 5)).toBe('2026-11-04');
      expect(subDays('2026-12-01', 1)).toBe('2026-11-30');
    });
  });
});
