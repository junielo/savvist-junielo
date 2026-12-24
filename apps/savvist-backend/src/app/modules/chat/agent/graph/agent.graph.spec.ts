/* eslint-disable @typescript-eslint/no-explicit-any */
import { AIMessage, HumanMessage } from '@langchain/core/messages';
import { Command, MemorySaver } from '@langchain/langgraph';
import { fakeModel } from '@langchain/core/testing';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { buildAgent } from './agent.graph';
import { REPEAT_TOOL_REPLY } from '../middleware/repeat-guard.middleware';
import { textOf } from '../utils/message-text.util';
import type { CapabilityCheckService } from '../capabilities/capability-check.service';

describe('buildAgent (createAgent + middleware)', () => {
  it('blocks ALL write tools in a multi-write turn when the second write fails policy, and never passes [object Object]', async () => {
    const createAccountSpy = jest.fn().mockResolvedValue({ ok: true });
    const updateBalanceSpy = jest.fn().mockResolvedValue({ ok: true });

    const createAccountTool = tool(createAccountSpy, {
      name: 'create_account_entry',
      description: 'Create an account',
      schema: z.object({ name: z.string(), type: z.enum(['cash', 'credit', 'savings']) }),
    });
    const updateBalanceTool = tool(updateBalanceSpy, {
      name: 'update_account_balance',
      description: 'Update balance',
      schema: z.object({ accountName: z.string(), amount: z.number(), date: z.string().optional() }),
    });

    const checkMock = jest.fn().mockImplementation(async (ctx: any) => {
      if (ctx.slots?.date === '2099-01-01') {
        return { blocked: true, reason: 'Future balance dates are not allowed.' };
      }
      return { blocked: false, invalid: false };
    });

    const model = fakeModel()
      .respondWithTools([
        { name: 'create_account_entry', args: { name: 'GCash', type: 'cash' }, id: 'c1' },
        {
          name: 'update_account_balance',
          args: { accountName: 'GCash', amount: 5000, date: '2099-01-01' },
          id: 'c2',
        },
      ])
      .respond(new AIMessage('I cannot record a balance for a future date.'));

    const agent = buildAgent(
      {
        agentModelService: { getModel: () => model } as any,
        tools: [createAccountTool, updateBalanceTool],
        capabilityService: { check: checkMock } as unknown as CapabilityCheckService,
        userContext: {
          getProfile: async () => ({ timeZone: 'Asia/Manila', netIncome: 50000 }),
        },
      },
      new MemorySaver(),
    );

    const result: any = await agent.invoke(
      {
        messages: [
          new HumanMessage({
            content: [
              { type: 'text', text: 'Create GCash and set its balance to 5000 on 2099-01-01' },
            ],
          }),
        ],
      },
      {
        configurable: { thread_id: 'policy-multi-write', userId: 'u1' },
        context: { userId: 'u1' },
      } as any,
    );

    // Both write calls were checked (not just the first)
    expect(checkMock).toHaveBeenCalledTimes(2);
    // Message passed to capability check is plain text, never "[object Object]", and includes turnContext
    for (const call of checkMock.mock.calls) {
      expect(call[0].message).toBe('Create GCash and set its balance to 5000 on 2099-01-01');
      expect(call[0].message).not.toContain('[object Object]');
      expect(call[0].userId).toBe('u1');
      expect(call[0].today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(call[0].user?.netIncome).toBe(50000);
    }
    // Neither write executed and no approval interrupt was raised
    expect(createAccountSpy).not.toHaveBeenCalled();
    expect(updateBalanceSpy).not.toHaveBeenCalled();
    expect(result.__interrupt__).toBeUndefined();
    expect(result.messages.at(-1)?.content).toContain('future date');
  });

  it('includes a large-amount warning in the interrupt description and persists mutation only after approve', async () => {
    const db = new Map<string, number>([['BDO', 50000]]);
    const updateBalanceTool = tool(
      async ({ accountName, amount }) => {
        db.set(accountName, amount);
        return JSON.stringify({ ok: true, accountName, amount });
      },
      {
        name: 'update_account_balance',
        description: 'Update balance',
        schema: z.object({ accountName: z.string(), amount: z.number() }),
      },
    );

    const model = fakeModel()
      .respondWithTools([
        { name: 'update_account_balance', args: { accountName: 'BDO', amount: 500000 }, id: 'call_big' },
      ])
      .respond(new AIMessage('Updated BDO to 500,000.'));

    const agent = buildAgent(
      {
        agentModelService: { getModel: () => model } as any,
        tools: [updateBalanceTool],
        userContext: {
          getProfile: async () => ({
            displayName: 'Alex',
            timeZone: 'Asia/Manila',
            locale: 'en-PH',
            netIncome: 50000,
          }),
        },
      },
      new MemorySaver(),
    );

    const config = {
      configurable: { thread_id: 'large-amount-1', userId: 'u1' },
      context: { userId: 'u1' },
    } as any;

    const paused: any = await agent.invoke(
      { messages: [new HumanMessage('Set my BDO balance to 500000')] },
      config,
    );

    // Confirm turnContext was injected into the system message
    const firstCallMessages = model.calls[0].messages;
    expect(textOf(firstCallMessages[0])).toContain("User's name: Alex");
    expect(textOf(firstCallMessages[0])).toContain('Asia/Manila');

    // Interrupt raised with large-amount warning; DB unchanged
    expect(paused.__interrupt__).toHaveLength(1);
    const description = paused.__interrupt__[0].value.actionRequests[0].description;
    expect(description).toContain('Unusually large amount');
    expect(db.get('BDO')).toBe(50000);

    // Approve -> DB actually mutates
    const resumed: any = await agent.invoke(
      new Command({ resume: { decisions: [{ type: 'approve' }] } }),
      config,
    );
    expect(db.get('BDO')).toBe(500000);
    expect(resumed.messages.at(-1)?.content).toContain('500,000');
  });

  it('halts when the model repeats the same tool call with equivalent args', async () => {
    const getBalancesSpy = jest.fn().mockResolvedValue(JSON.stringify({ total: 50000 }));
    const getBalancesTool = tool(getBalancesSpy, {
      name: 'get_balances',
      description: 'Get balances',
      schema: z.object({ a: z.number().optional(), b: z.number().optional() }),
    });

    const model = fakeModel()
      .respondWithTools([{ name: 'get_balances', args: { a: 1, b: 2 }, id: 'r1' }])
      .respondWithTools([{ name: 'get_balances', args: { b: 2, a: 1 }, id: 'r2' }]);

    const agent = buildAgent(
      {
        agentModelService: { getModel: () => model } as any,
        tools: [getBalancesTool],
      },
      new MemorySaver(),
    );

    const result: any = await agent.invoke(
      { messages: [new HumanMessage('Check my balance')] },
      { configurable: { thread_id: 'repeat-1', userId: 'u1' }, context: { userId: 'u1' } } as any,
    );

    expect(getBalancesSpy).toHaveBeenCalledTimes(1);
    expect(result.messages.at(-1)?.content).toBe(REPEAT_TOOL_REPLY);
  });
});
