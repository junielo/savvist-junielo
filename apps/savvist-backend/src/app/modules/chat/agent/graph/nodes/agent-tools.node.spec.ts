import { agentToolsNodeFactory } from './agent-tools.node';
import { AIMessage } from '@langchain/core/messages';

describe('agentToolsNode', () => {
  const mockTool = {
    name: 'test_tool',
    invoke: async () => ({ ok: true }),
  };

  const writeTool = {
    name: 'update_account_balance',
    invoke: async () => ({ ok: true, executed: true }),
  };

  const readTool = {
    name: 'get_balances',
    invoke: async () => ({ ok: true, balances: 1000 }),
  };

  it('allows tool execution when tool calls are present', async () => {
    const node = agentToolsNodeFactory([mockTool]);
    const state = {
      messages: [
        new AIMessage({
          content: '',
          tool_calls: [{ name: 'test_tool', args: { a: 1, b: 2 }, id: 'call_1' }],
        }),
      ],
      recentToolCallKeys: [],
    };

    const result = await node(state as any);
    expect(result.recentToolCallKeys).toBeDefined();
    expect(result.recentToolCallKeys?.length).toBe(1);
  });

  it('intercepts direct write tool calls and stages them as pending proposal instead of executing immediately', async () => {
    const node = agentToolsNodeFactory([writeTool]);
    const state = {
      messages: [
        new AIMessage({
          content: 'Update my BDO balance to 5000',
          tool_calls: [{ name: 'update_account_balance', args: { accountName: 'BDO', amount: 5000 }, id: 'call_w1' }],
        }),
      ],
      context: { today: '2026-12-23', timeZone: 'Asia/Manila', user: { netIncome: 50000 } },
    };

    const result = await node(state as any);
    expect(result.pendingProposal).toBeDefined();
    expect(result.pendingProposal?.intent).toBe('manage_entry_record');
    expect(result.messages).toBeDefined();
  });

  it('enforces server-side policy blocks when capability service blocks write attempt', async () => {
    const mockCapabilityService = {
      check: jest.fn().mockResolvedValue({ blocked: true, reason: 'Deleting records via chat is disabled by configuration policy.' }),
    };
    const manageExpenseTool = {
      name: 'manage_expense',
      invoke: async () => ({ ok: true }),
    };

    const node = agentToolsNodeFactory([manageExpenseTool], undefined, mockCapabilityService as any);
    const state = {
      messages: [
        new AIMessage({
          content: 'delete my rent expense',
          tool_calls: [{ name: 'manage_expense', args: { action: 'delete', targetName: 'Rent' }, id: 'call_d1' }],
        }),
      ],
      context: { today: '2026-12-23', timeZone: 'Asia/Manila', user: { netIncome: 50000 } },
    };

    const result = await node(state as any);
    expect(result.pendingProposal).toBeUndefined();
    expect(result.intentResult?.capabilityCheck?.blocked).toBe(true);
    expect(result.messages?.[0]?.content).toContain('policy_blocked');
  });

  it('flags unusually large monetary amounts with a warning in staging', async () => {
    const node = agentToolsNodeFactory([writeTool]);
    const state = {
      messages: [
        new AIMessage({
          content: 'update balance to 500000',
          tool_calls: [{ name: 'update_account_balance', args: { accountName: 'BDO', amount: 500000 }, id: 'call_l1' }],
        }),
      ],
      context: { today: '2026-12-23', timeZone: 'Asia/Manila', user: { netIncome: 50000 } },
    };

    const result = await node(state as any);
    expect(result.pendingProposal).toBeDefined();
    const msgContent = String(result.messages?.[0]?.content ?? '');
    expect(msgContent).toContain('Warning: Unusually large amount');
  });

  it('executes read-only queries immediately without confirmation prompts', async () => {
    const node = agentToolsNodeFactory([readTool]);
    const state = {
      messages: [
        new AIMessage({
          content: 'what are my balances',
          tool_calls: [{ name: 'get_balances', args: {}, id: 'call_r1' }],
        }),
      ],
      recentToolCallKeys: [],
    };

    const result = await node(state as any);
    expect(result.pendingProposal).toBeUndefined();
    const toolMsg = result.messages?.[0];
    const parsed = JSON.parse(String(toolMsg?.content ?? '{}'));
    expect(parsed.balances).toBe(1000);
  });
});
