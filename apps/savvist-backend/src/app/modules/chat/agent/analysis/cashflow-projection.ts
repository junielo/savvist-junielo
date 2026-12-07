export interface ExpenseItem {
  name: string;
  amount: number;
  dayOfMonth: number;
}

export interface CashflowProjectionInput {
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  openingBalance: number;
  netSalaryMonthly: number;
  salaryDays: number[];
  expenses: ExpenseItem[];
  setAside?: number;
  whatIfInflows?: { date: string; amount: number; description: string }[];
  livingPerDay?: number;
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

export function cashflowProjection(input: CashflowProjectionInput): CashflowProjectionResult {
  const {
    fromDate,
    toDate,
    openingBalance,
    netSalaryMonthly,
    salaryDays,
    expenses,
    setAside = 0,
    whatIfInflows = [],
    livingPerDay,
  } = input;

  const series: ProjectionPoint[] = [];
  let currentBalance = openingBalance;
  let lowestPoint = { date: fromDate, balance: openingBalance };

  const totalMonthlyExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const u = Math.max(0, netSalaryMonthly / 2 - totalMonthlyExpenses / 2 - setAside);
  const dailyLivingSpend = livingPerDay !== undefined ? livingPerDay : u / 15;

  const startDate = new Date(fromDate);
  const endDate = new Date(toDate);
  const curr = new Date(startDate);

  while (curr <= endDate) {
    const dateStr = curr.toISOString().split('T')[0];
    const dayOfMonth = curr.getDate();

    let dayInflow = 0;
    let dayOutflow = 0;
    const notes: string[] = [];

    // Check salary days
    if (salaryDays.includes(dayOfMonth)) {
      const salaryPart = netSalaryMonthly / salaryDays.length;
      dayInflow += salaryPart;
      notes.push('Payday');
    }

    // Check what-if inflows
    const inflowMatch = whatIfInflows.find((i) => i.date === dateStr);
    if (inflowMatch) {
      dayInflow += inflowMatch.amount;
      notes.push(inflowMatch.description);
    }

    // Check expenses
    const matchingExpenses = expenses.filter((e) => e.dayOfMonth === dayOfMonth);
    for (const exp of matchingExpenses) {
      dayOutflow += exp.amount;
      notes.push(`Expense: ${exp.name}`);
    }

    // Daily living spend
    dayOutflow += dailyLivingSpend;

    currentBalance = currentBalance + dayInflow - dayOutflow;

    series.push({
      date: dateStr,
      balance: currentBalance,
      inflow: dayInflow > 0 ? dayInflow : undefined,
      outflow: dayOutflow > 0 ? dayOutflow : undefined,
      note: notes.length > 0 ? notes.join(', ') : undefined,
    });

    if (currentBalance < lowestPoint.balance) {
      lowestPoint = { date: dateStr, balance: currentBalance };
    }

    curr.setDate(curr.getDate() + 1);
  }

  const assumptions = [
    'Net salary remains constant at monthly rate across paydays',
    'Recurring expenses occur on their respective day of each month',
    'Living spend estimated at baseline pace',
    'Estimates only, not financial guarantees',
  ];

  return {
    series,
    endPosition: currentBalance,
    lowestPoint,
    assumptions,
  };
}
