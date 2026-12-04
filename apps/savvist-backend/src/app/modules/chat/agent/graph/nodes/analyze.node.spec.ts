import { analyzeNode } from './analyze.node';
import { AgentStateType } from '../agent.state';

describe('analyzeNode', () => {
  it('performs analysis and populates readResult with SafeToSpendResult', async () => {
    const state: AgentStateType = {
      messages: [],
      userId: 'test-user',
      threadId: 'test-thread',
      intent: 'safe_to_spend',
      slots: { amount: 1000 },
      profile: { netSalaryMonthly: 20000, expensesTotal: 5000, setAside: 0, timeZone: 'Asia/Manila' },
      accounts: [{ balance: 10000 }],
      daysUntilNextPayday: 10,
    } as unknown as AgentStateType;

    const result = await analyzeNode(state);
    expect(result.readResult).toBeDefined();
    expect((result.readResult as any).verdict).toBeDefined();
  });
});
