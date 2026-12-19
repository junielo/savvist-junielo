import { agentToolsNodeFactory } from './agent-tools.node';
import { AIMessage } from '@langchain/core/messages';

describe('agentToolsNode', () => {
  const mockTool = {
    name: 'test_tool',
    invoke: async () => ({ ok: true }),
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

  it('detects repeated tool call with same arguments', async () => {
    const node = agentToolsNodeFactory([mockTool]);
    const state = {
      messages: [
        new AIMessage({
          content: '',
          tool_calls: [{ name: 'test_tool', args: { a: 1, nested: { x: 10, y: 20 } }, id: 'call_2' }],
        }),
      ],
      recentToolCallKeys: ['test_tool:{"a":1,"nested":{"x":10,"y":20}}'],
    };

    const result = await node(state as any);
    expect(result.agentStop).toBe('repeat_tool');
  });

  it('allows retry with different nested argument values even if property order varies', async () => {
    const node = agentToolsNodeFactory([mockTool]);
    const state = {
      messages: [
        new AIMessage({
          content: '',
          tool_calls: [{ name: 'test_tool', args: { nested: { y: 30, x: 10 }, a: 1 }, id: 'call_3' }],
        }),
      ],
      recentToolCallKeys: ['test_tool:{"a":1,"nested":{"x":10,"y":20}}'],
    };

    const result = await node(state as any);
    expect(result.agentStop).toBeUndefined();
    expect(result.recentToolCallKeys).toBeDefined();
  });
});
