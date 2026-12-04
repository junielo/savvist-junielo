/* eslint-disable @typescript-eslint/no-explicit-any */
import { AgentStateType } from '../agent.state';
import { safeToSpend } from '../../analysis/safe-to-spend';

export async function analyzeNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  const accounts = (state as any).accounts || (state.readResult as any)?.accounts || [];
  const profile = (state as any).profile || (state.readResult as any)?.profile || {};
  
  const cash = accounts.reduce((sum: number, acc: any) => sum + (acc.balance || 0), 0) ?? 0;
  const netSalaryMonthly = profile.netSalaryMonthly ?? profile.netIncome ?? 0;
  const expensesTotal = profile.expensesTotal ?? 0;
  const setAside = profile.setAside ?? 0;
  const daysUntilNextPayday = (state as any).daysUntilNextPayday ?? (state.readResult as any)?.daysUntilNextPayday ?? 15;
  const amount = state.slots?.amount as number | undefined;

  const result = safeToSpend({
    amount,
    cash,
    netSalaryOrMonthlyIncome: netSalaryMonthly,
    expensesTotal,
    setAside,
    daysUntilNextPayday,
  });

  return {
    readResult: result,
  };
}
