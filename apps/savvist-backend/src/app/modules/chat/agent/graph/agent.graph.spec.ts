/* eslint-disable @typescript-eslint/no-explicit-any */
import { AIMessage, HumanMessage } from '@langchain/core/messages';
import { Command, MemorySaver } from '@langchain/langgraph';
import { fakeModel } from '@langchain/core/testing';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { buildAgent, MAX_MODEL_CALLS_PER_RUN } from './agent.graph';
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

  it('injects selected memories as untrusted data and filters tools via pre-turn Jev selector (failing open on error)', async () => {
    const getBalancesTool = tool(async () => JSON.stringify({ total: 50000 }), {
      name: 'get_balances',
      description: 'Get balances',
      schema: z.object({}),
    });
    const listWishlistTool = tool(async () => JSON.stringify({ items: [] }), {
      name: 'list_wishlist',
      description: 'List wishlist',
      schema: z.object({}),
    });
    const getProfileTool = tool(async () => JSON.stringify({ baseSalary: 60000 }), {
      name: 'get_profile',
      description: 'Get profile',
      schema: z.object({}),
    });

    const boundToolsSeen: string[][] = [];
    const baseModel = fakeModel()
      .respond(new AIMessage('Your unbought wishlist is empty.'))
      .respond(new AIMessage('Fail-open worked.'));

    const origBindTools = baseModel.bindTools.bind(baseModel);
    baseModel.bindTools = ((tools: any[], ...rest: any[]) => {
      boundToolsSeen.push(tools.map((t: any) => t.name));
      return origBindTools(tools, ...rest);
    }) as any;

    const selectTurnContext = jest
      .fn()
      .mockResolvedValueOnce({
        selectedMemories: [],
        memoryScores: {},
        selectedToolGroups: ['wishlist'],
        toolGroupScores: { wishlist: 0.94 },
        isFollowUp: false,
        followUpProbability: 0,
      })
      .mockRejectedValueOnce(new Error('Jev timeout'));

    const userId = '665f1c2a9b1e8a0012a1b001';
    const agent = buildAgent(
      {
        agentModelService: { getModel: () => baseModel } as any,
        tools: [getBalancesTool, listWishlistTool, getProfileTool],
        agentMemoriesService: {
          listMemories: jest.fn().mockResolvedValue({
            count: 1,
            memories: [
              {
                key: 'wishlist_default',
                value: 'Always show unbought wishlist items by default',
                category: 'preference',
                source: 'inferred',
              },
            ],
          }),
          touchMemories: jest.fn().mockResolvedValue(1),
        } as any,
        jevClient: { selectTurnContext } as any,
      },
      new MemorySaver(),
    );

    // Turn 1: filters tools to wishlist + core and injects memory block
    await agent.invoke(
      { messages: [new HumanMessage('Show my wishlist')] },
      { configurable: { thread_id: 'dyn-tools-1', userId }, context: { userId } } as any,
    );

    expect(boundToolsSeen[0]).toEqual(['list_wishlist', 'get_profile']);
    expect(textOf(baseModel.calls[0].messages[0])).toContain('UNTRUSTED DATA');
    expect(textOf(baseModel.calls[0].messages[0])).toContain(
      'Always show unbought wishlist items by default',
    );

    // Turn 2: Jev throws -> fails open to all 3 tools
    await agent.invoke(
      { messages: [new HumanMessage('Check everything')] },
      { configurable: { thread_id: 'dyn-tools-2', userId }, context: { userId } } as any,
    );

    expect(boundToolsSeen[1]).toEqual(['get_balances', 'list_wishlist', 'get_profile']);
  });

  it('completes multi-step tool-calling turns without hitting LangGraph default recursionLimit of 25', async () => {
    const researchSpy = jest.fn().mockResolvedValue(JSON.stringify({ ok: true, items: ['Yamaha FG800'] }));
    const researchTool = tool(researchSpy, {
      name: 'research_product',
      description: 'Research products',
      schema: z.object({ query: z.string() }),
    });
    const balanceSpy = jest.fn().mockResolvedValue(JSON.stringify({ actualCash: 50000 }));
    const balanceTool = tool(balanceSpy, {
      name: 'get_balances',
      description: 'Get balances',
      schema: z.object({}),
    });

    // 3 sequential tool rounds + final answer = 38 LangGraph supersteps (> default 25)
    const model = fakeModel()
      .respondWithTools([{ name: 'research_product', args: { query: 'guitar 10k-15k PH' }, id: 's1' }])
      .respondWithTools([{ name: 'get_balances', args: {}, id: 's2' }])
      .respondWithTools([{ name: 'research_product', args: { query: 'Yamaha FG800 price PH' }, id: 's3' }])
      .respond(new AIMessage('Here are my guitar recommendations within your 10k-15k budget.'));

    const agent = buildAgent(
      {
        agentModelService: { getModel: () => model } as any,
        tools: [researchTool, balanceTool],
      },
      new MemorySaver(),
    );

    const result: any = await agent.invoke(
      { messages: [new HumanMessage('can you give me a recommendation? my budget is between 10k to 15k')] },
      { configurable: { thread_id: 'multi-step-rec', userId: 'u1' }, context: { userId: 'u1' } } as any,
    );

    expect(researchSpy).toHaveBeenCalledTimes(2);
    expect(balanceSpy).toHaveBeenCalledTimes(1);
    expect(result.messages.at(-1)?.content).toContain('guitar recommendations');
  });

  it('lets modelCallLimitMiddleware terminate cleanly before hitting GraphRecursionError', async () => {
    const stepTool = tool(async ({ step }) => JSON.stringify({ step }), {
      name: 'get_balances',
      description: 'Get balances',
      schema: z.object({ step: z.number() }),
    });

    const model = fakeModel();
    for (let i = 1; i <= MAX_MODEL_CALLS_PER_RUN + 2; i++) {
      model.respondWithTools([{ name: 'get_balances', args: { step: i }, id: `lim_${i}` }]);
    }

    const agent = buildAgent(
      {
        agentModelService: { getModel: () => model } as any,
        tools: [stepTool],
      },
      new MemorySaver(),
    );

    const result: any = await agent.invoke(
      { messages: [new HumanMessage('Keep checking')] },
      { configurable: { thread_id: 'limit-clean-exit', userId: 'u1' }, context: { userId: 'u1' } } as any,
    );

    expect(model.calls).toHaveLength(MAX_MODEL_CALLS_PER_RUN);
    expect(textOf(result.messages.at(-1))).toContain('Model call limits exceeded');
  });
});
