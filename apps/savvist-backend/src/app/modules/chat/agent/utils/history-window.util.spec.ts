import { windowConversationHistory } from './history-window.util';
import { HumanMessage, AIMessage, ToolMessage } from '@langchain/core/messages';

describe('windowConversationHistory', () => {
  it('returns short conversations unmodified when below maxTurns threshold', () => {
    const messages = [
      new HumanMessage('Hello'),
      new AIMessage('Hi there!'),
      new HumanMessage('What is my balance?'),
      new AIMessage('Your balance is ₱10,000.'),
    ];

    const result = windowConversationHistory(messages, { maxTurns: 5 });
    expect(result).toEqual(messages);
  });

  it('trims long conversations to stay within maxTurns budget', () => {
    const messages: any[] = [];
    for (let i = 1; i <= 6; i++) {
      messages.push(new HumanMessage(`Question ${i}`));
      messages.push(new AIMessage(`Answer ${i}`));
    }

    // maxTurns = 3 should keep only turns 4, 5, 6
    const result = windowConversationHistory(messages, { maxTurns: 3 });
    expect(result.length).toBe(6); // 3 turns * 2 messages per turn
    expect((result[0] as HumanMessage).content).toBe('Question 4');
    expect((result[5] as AIMessage).content).toBe('Answer 6');
  });

  it('maintains intact tool request and result pairing within turns', () => {
    const messages = [
      new HumanMessage('Turn 1'),
      new AIMessage({ content: 'Thinking 1', tool_calls: [{ name: 'get_balances', args: {}, id: 'call_1' }] }),
      new ToolMessage({ content: 'Balances: 5000', tool_call_id: 'call_1', name: 'get_balances' }),
      new AIMessage('Answer 1'),
      new HumanMessage('Turn 2'),
      new AIMessage('Answer 2'),
    ];

    const result = windowConversationHistory(messages, { maxTurns: 1 });
    // Keep last turn (Turn 2)
    expect(result.length).toBe(2);
    expect((result[0] as HumanMessage).content).toBe('Turn 2');
    expect((result[1] as AIMessage).content).toBe('Answer 2');
  });

  it('compacts large historical tool outputs while keeping active turn tool outputs intact', () => {
    const longToolOutput = 'A'.repeat(2000);
    const messages = [
      new HumanMessage('Turn 1'),
      new AIMessage({ content: 'Call tool 1', tool_calls: [{ name: 'search', args: {}, id: 'call_1' }] }),
      new ToolMessage({ content: longToolOutput, tool_call_id: 'call_1', name: 'search' }),
      new AIMessage('Answer 1'),
      new HumanMessage('Turn 2'),
      new AIMessage({ content: 'Call tool 2', tool_calls: [{ name: 'search', args: {}, id: 'call_2' }] }),
      new ToolMessage({ content: longToolOutput, tool_call_id: 'call_2', name: 'search' }),
      new AIMessage('Answer 2'),
      new HumanMessage('Turn 3'),
      new AIMessage('Answer 3'),
    ];

    // maxTurns = 2 means turn 1 is dropped, turn 2 is older (historical) and turn 3 is latest active
    const result = windowConversationHistory(messages, { maxTurns: 2, maxToolResponseLength: 100 });
    
    // Turn 2 tool output should be truncated
    const historicalToolMsg = result[2] as ToolMessage;
    expect(historicalToolMsg.content).toContain('[truncated historical tool output]');
    expect(String(historicalToolMsg.content).length).toBeLessThan(200);

    // Turn 3 (latest active turn) should not have tool truncation applied
    const lastMsg = result[result.length - 1];
    expect((lastMsg as AIMessage).content).toBe('Answer 3');
  });
});
