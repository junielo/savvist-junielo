import { daysBetween } from '../tools/date-utils';

export interface GoalPlanInput {
  currentFunds: number;
  targetAmount: number;
  targetDate: string;
  monthlyIncome: number;
  monthlyBurnRate: number;
  today: string;
}

export interface GoalPlanResult {
  achievable: boolean;
  projectedSurplus: number;
  requiredMonthlySavings: number;
  monthsRemaining: number;
  recommendation: string;
}

export function goalPlan(input: GoalPlanInput): GoalPlanResult {
  const days = Math.max(1, daysBetween(input.today, input.targetDate));
  const monthsRemaining = Math.max(1, days / 30.44);

  const netMonthlySavings = input.monthlyIncome - input.monthlyBurnRate;
  const needed = input.targetAmount - input.currentFunds;
  const requiredMonthlySavings = Math.max(0, needed / monthsRemaining);
  const projectedSurplus = input.currentFunds + netMonthlySavings * monthsRemaining - input.targetAmount;

  const achievable = projectedSurplus >= 0;

  let recommendation = '';
  if (achievable) {
    recommendation = `Goal is achievable with a projected surplus of ${Math.round(projectedSurplus).toLocaleString()} PHP.`;
  } else {
    recommendation = `Shortfall of ${Math.round(Math.abs(projectedSurplus)).toLocaleString()} PHP. Consider increasing savings or reducing monthly expenses.`;
  }

  return {
    achievable,
    projectedSurplus: Math.round(projectedSurplus * 100) / 100,
    requiredMonthlySavings: Math.round(requiredMonthlySavings * 100) / 100,
    monthsRemaining: Math.round(monthsRemaining * 10) / 10,
    recommendation,
  };
}
