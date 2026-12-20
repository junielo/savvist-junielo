import { agentPlanNodeFactory } from './agent-plan.node';
import { AIMessage } from '@langchain/core/messages';

describe('agentPlanNode', () => {
  it('does not log final answers as thoughts when there are no tool calls', async () => {
    const mockModel = {
      bindTools: () => mockModel,
      invoke: async () => new AIMessage('This is the final answer response.'),
    };
    const mockObservability = {
      setExecutedNode: jest.fn(),
      setThought: jest.fn(),
      setLLMCall: jest.fn(),
    };

    const node = agentPlanNodeFactory({
      agentModelService: mockModel as any,
      tools: [],
      observability: mockObservability as any,
    });

    const state = {
      messages: [],
      agentSteps: 0,
    };

    await node(state as any);

    // Should emit 'Thinking ...' while planning and not record final answer content as thought
    expect(mockObservability.setThought).toHaveBeenCalledWith('Thinking ...');
    expect(mockObservability.setThought).not.toHaveBeenCalledWith('This is the final answer response.');
  });

  it('logs thoughts when tool calls and content reasoning are present', async () => {
    const mockModel = {
      bindTools: () => mockModel,
      invoke: async () =>
        new AIMessage({
          content: 'I need to check your balances first.',
          tool_calls: [{ name: 'get_balances', args: {} }],
        }),
    };
    const mockObservability = {
      setExecutedNode: jest.fn(),
      setThought: jest.fn(),
      setLLMCall: jest.fn(),
    };

    const node = agentPlanNodeFactory({
      agentModelService: mockModel as any,
      tools: [],
      observability: mockObservability as any,
    });

    const state = {
      messages: [],
      agentSteps: 0,
    };

    await node(state as any);

    expect(mockObservability.setThought).toHaveBeenCalledWith('I need to check your balances first.');
  });
});
