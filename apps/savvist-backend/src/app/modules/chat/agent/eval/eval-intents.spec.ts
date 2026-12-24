/* eslint-disable @typescript-eslint/no-explicit-any */
import { AIMessage, HumanMessage } from '@langchain/core/messages';
import { Command, MemorySaver } from '@langchain/langgraph';
import { fakeModel } from '@langchain/core/testing';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { AssistantEvalHarness } from './eval-intents';
import { buildAgent } from '../graph/agent.graph';

describe('AssistantEvalHarness', () => {
  it('loads cases from cases.jsonl and runs evaluation successfully', () => {
    const harness = new AssistantEvalHarness();
    const cases = harness.loadCases();
    expect(cases.length).toBeGreaterThan(0);

    const report = harness.runEvaluation();
    expect(report.total).toBe(cases.length);
    expect(report.passed).toBe(cases.length);
    expect(report.failed).toBe(0);
  });

  it('confirm-then-verify: database stays unchanged while paused and mutates only after user approves', async () => {
    // In-memory store simulating MongoDB account balances (exact regression for logs.json bug)
    const db = new Map<string, number>([
      ['BDO', 50000],
      ['GCredit', 4000],
    ]);

    const updateBalanceTool = tool(
      async ({ entries }) => {
        for (const e of entries) db.set(e.accountName, e.amount);
        return JSON.stringify({ ok: true, updated: entries });
      },
      {
        name: 'update_account_balance',
        description: 'Update account balances',
        schema: z.object({
          entries: z.array(z.object({ accountName: z.string(), amount: z.number() })),
        }),
      },
    );

    const getBalancesTool = tool(
      async () => JSON.stringify(Object.fromEntries(db.entries())),
      {
        name: 'get_balances',
        description: 'Read current balances from DB',
        schema: z.object({}),
      },
    );

    const model = fakeModel()
      // Turn 1: propose updating BDO & GCredit
      .respondWithTools([
        {
          name: 'update_account_balance',
          args: {
            entries: [
              { accountName: 'BDO', amount: 87123 },
              { accountName: 'GCredit', amount: 6561 },
            ],
          },
          id: 'eval_w1',
        },
      ])
      // After approval: confirm update
      .respond(new AIMessage('Updated BDO to 87,123 and GCredit to 6,561.'))
      // Turn 3: verify via get_balances
      .respondWithTools([{ name: 'get_balances', args: {}, id: 'eval_r1' }])
      .respond(new AIMessage('BDO is 87,123 and GCredit is 6,561.'));

    const agent = buildAgent(
      {
        agentModelService: { getModel: () => model } as any,
        tools: [updateBalanceTool, getBalancesTool],
      },
      new MemorySaver(),
    );

    const config = {
      configurable: { thread_id: 'eval-confirm-verify', userId: 'u1' },
      context: { userId: 'u1' },
    } as any;

    // 1. User requests write -> must pause; DB must NOT have changed yet
    const paused: any = await agent.invoke(
      { messages: [new HumanMessage('my bdo currently is 87,123 and my gcredit is 6561')] },
      config,
    );
    expect(paused.__interrupt__).toHaveLength(1);
    expect(db.get('BDO')).toBe(50000);
    expect(db.get('GCredit')).toBe(4000);

    // 2. User approves -> DB must now reflect new balances
    await agent.invoke(new Command({ resume: { decisions: [{ type: 'approve' }] } }), config);
    expect(db.get('BDO')).toBe(87123);
    expect(db.get('GCredit')).toBe(6561);

    // 3. Follow-up read -> reads the persisted values from DB
    const verify: any = await agent.invoke(
      { messages: [new HumanMessage('what is my current account balances for today?')] },
      config,
    );
    const toolMsg = verify.messages.find((m: any) => m.name === 'get_balances');
    expect(JSON.parse(toolMsg.content)).toEqual({ BDO: 87123, GCredit: 6561 });
  });
});
