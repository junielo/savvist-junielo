import { respondNode, respondNodeFactory } from './respond.node';
import { AgentStateType } from '../agent.state';
import { HumanMessage, AIMessage } from '@langchain/core/messages';

describe('respondNode', () => {
  const baseState: AgentStateType = {
    messages: [new HumanMessage('Hello')],
    intentResult: null,
    slots: null,
    pending_action: null,
    awaiting_clarification: null,
    context: {
      userId: '507f1f77bcf86cd799439011',
      locale: 'en',
      timeZone: 'Asia/Manila',
      today: '2026-03-30',
      nowIso: '2026-03-30T00:00:00.000Z',
    },
    clarification_turns: 0,
  };

  it('should generate clarification response when intent is unknown or null', async () => {
    const result = await respondNode(baseState);
    expect(result.messages).toBeDefined();
    expect(result.messages?.[0]).toBeInstanceOf(AIMessage);
    expect((result.messages?.[0] as AIMessage).content).toContain("I'm not quite sure I caught that");
  });

  it('should include due reminders on new conversation if count > 0', async () => {
    const stateWithReminders: AgentStateType = {
      ...baseState,
      intentResult: {
        intent: 'greeting',
        group: 'non-domain',
        confidence: 0.99,
        runnerUp: null,
        probabilities: {},
        source: 'jev',
      },
      context: {
        ...baseState.context!,
        dueReminderCount: 2,
      },
    };
    const result = await respondNode(stateWithReminders);
    expect((result.messages?.[0] as AIMessage).content).toContain('You have 2 due reminder(s)');
  });

  it('should include estimate note for analysis intents', async () => {
    const analysisState: AgentStateType = {
      ...baseState,
      intentResult: {
        intent: 'check_affordability',
        group: 'analysis',
        confidence: 0.95,
        runnerUp: null,
        probabilities: {},
        source: 'jev',
      },
      readResult: { verdict: 'safe' },
    };
    const result = await respondNode(analysisState);
    expect((result.messages?.[0] as AIMessage).content).toContain('estimate based on your recorded entries');
  });

  it('should handle blocked or unsupported feature intents', async () => {
    const blockedState: AgentStateType = {
      ...baseState,
      intentResult: {
        intent: 'unsupported_feature',
        group: 'unknown',
        confidence: 0.99,
        runnerUp: null,
        probabilities: {},
        source: 'guard',
        capabilityCheck: { blocked: true, reason: 'This request falls outside my scope.' },
      },
    };
    const result = await respondNode(blockedState);
    expect((result.messages?.[0] as AIMessage).content).toContain('falls outside my scope');
  });

  it('should prioritize writeResult over awaiting_clarification and clear awaiting_clarification', async () => {
    const writeState: AgentStateType = {
      ...baseState,
      intentResult: {
        intent: 'manage_expense',
        group: 'write',
        confidence: 0.99,
        runnerUp: null,
        probabilities: {},
        source: 'jev',
      },
      writeResult: {
        success: true,
        message: 'Successfully added expense "Meralco" for ₱4,000.00 (due every 5th).',
      },
      awaiting_clarification: 'You can list one or several expenses with their name, amount, and monthly due day.',
    };
    const result = await respondNode(writeState);
    expect((result.messages?.[0] as AIMessage).content).toBe(
      'Successfully added expense "Meralco" for ₱4,000.00 (due every 5th).',
    );
    expect(result.awaiting_clarification).toBeNull();
  });

  it('should guide user about missing balances and coming payables when asking uncertainty questions', async () => {
    const uncertaintyState: AgentStateType = {
      ...baseState,
      messages: [new HumanMessage('what should I need to do')],
    };

    const mockReadTool = {
      getBalances: jest.fn().mockResolvedValue({
        dailyStatus: { allEntered: false, missingAccounts: [{ name: 'BDO' }] },
      }),
      getPendingPayables: jest.fn().mockResolvedValue([
        { name: 'Electricity', amount: 2500 },
      ]),
    } as any;

    const node = respondNodeFactory({ readTool: mockReadTool });
    const result = await node(uncertaintyState);
    const content = (result.messages?.[0] as AIMessage).content;
    expect(content).toContain("You haven't recorded your account balances for today yet");
    expect(content).toContain('Electricity (2500)');
  });

  it('should give standard response when uncertainty question asked and tasks are already done', async () => {
    const uncertaintyState: AgentStateType = {
      ...baseState,
      messages: [new HumanMessage('what is to do now')],
    };

    const mockReadTool = {
      getBalances: jest.fn().mockResolvedValue({
        dailyStatus: { allEntered: true },
      }),
      getPendingPayables: jest.fn().mockResolvedValue([]),
    } as any;

    const node = respondNodeFactory({ readTool: mockReadTool });
    const result = await node(uncertaintyState);
    const content = (result.messages?.[0] as AIMessage).content;
    expect(content).toContain("That's outside what I can help with");
  });

  it('should clear pending_action when resolution is cancel or deny', async () => {
    const cancelState: AgentStateType = {
      ...baseState,
      pending_action: {
        tool: 'update_balance',
        risk: 'medium',
        args: {},
        description: 'Update balance',
        expiresAt: new Date(Date.now() + 60000).toISOString(),
        resolution: 'cancel',
      },
    };
    const result = await respondNode(cancelState);
    expect(result.pending_action).toBeNull();
    expect((result.messages?.[0] as AIMessage).content).toContain("Okay, I've cancelled that");
  });

  it('should ensure pending_action is explicitly null on successful resolution or write completion', async () => {
    const successState: AgentStateType = {
      ...baseState,
      intentResult: {
        intent: 'manage_expense',
        group: 'write',
        confidence: 0.99,
        runnerUp: null,
        probabilities: {},
        source: 'jev',
      },
      writeResult: {
        success: true,
        message: 'Successfully added expense.',
      },
      pending_action: {
        tool: 'create_expense',
        risk: 'medium',
        args: {},
        description: 'Add expense',
        expiresAt: new Date(Date.now() + 60000).toISOString(),
        resolution: 'confirm',
      },
    };
    const result = await respondNode(successState);
    expect(result.pending_action).toBeNull();
  });

  it('should use agent message text when state.agentSteps > 0', async () => {
    const state = {
      ...baseState,
      agentSteps: 2,
      messages: [
        new HumanMessage('Can I buy a GPU?'),
        new AIMessage('Yes, you can afford a GPU of 45,000 PHP based on your savings and cashflow.'),
      ],
      intentResult: { intent: 'check_affordability', group: 'analysis' },
    } as any;

    const result = await respondNode(state);
    expect((result.messages?.[0] as AIMessage).content).toContain('Yes, you can afford a GPU');
  });

  it('should deduplicate agent message text and preserve message ID when state.agentSteps > 0 and lastMsg has duplicate content', async () => {
    const duplicateText = 'You have a strong cash position. You have a strong cash position.';
    const state = {
      ...baseState,
      agentSteps: 1,
      messages: [
        new HumanMessage('How is my cash position?'),
        new AIMessage({ id: 'msg-123', content: duplicateText }),
      ],
      intentResult: { intent: 'check_balances', group: 'read' },
    } as any;

    const result = await respondNode(state);
    const msg = result.messages?.[0] as AIMessage;
    expect(msg.content).toBe('You have a strong cash position.');
    expect(msg.id).toBe('msg-123');
  });
});
