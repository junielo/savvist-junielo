import { expandExpenseOccurrences } from '../tools/date-utils';

export interface ExpenseCalendarInput {
  expenses: { dayOfMonth: number; months?: number[]; amount: number; name: string }[];
  from: string;
  to: string;
}

export interface ExpenseCalendarResult {
  calendar: { date: string; name: string; amount: number }[];
  totalDue: number;
}

export function expenseCalendar(input: ExpenseCalendarInput): ExpenseCalendarResult {
  const calendar: { date: string; name: string; amount: number }[] = [];

  for (const exp of input.expenses) {
    const occurrences = expandExpenseOccurrences(exp, input.from, input.to);
    for (const occ of occurrences) {
      calendar.push({
        date: occ.date,
        name: exp.name,
        amount: exp.amount,
      });
    }
  }

  calendar.sort((a, b) => a.date.localeCompare(b.date));
  const totalDue = calendar.reduce((sum, item) => sum + item.amount, 0);

  return {
    calendar,
    totalDue,
  };
}
