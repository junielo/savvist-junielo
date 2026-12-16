import { expenseCalendar } from './expense-calendar';

describe('expenseCalendar compute function', () => {
  it('generates expense calendar over a date range', () => {
    const result = expenseCalendar({
      expenses: [
        { name: 'Rent', amount: 15000, dayOfMonth: 1, months: [] },
        { name: 'Internet', amount: 2000, dayOfMonth: 15, months: [] },
      ],
      from: '2026-11-01',
      to: '2026-11-30',
    });

    expect(result.calendar).toHaveLength(2);
    expect(result.totalDue).toBe(17000);
  });
});
