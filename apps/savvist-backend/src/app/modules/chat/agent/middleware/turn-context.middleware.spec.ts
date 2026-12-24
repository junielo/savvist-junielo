/* eslint-disable @typescript-eslint/no-explicit-any */
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { Types } from 'mongoose';
import { textOf } from '../utils/message-text.util';
import { turnContextMiddleware } from './turn-context.middleware';

describe('turnContextMiddleware', () => {
  const userId = new Types.ObjectId('665f1c2a9b1e8a0012a1b001').toHexString();
  const sampleTools = [
    { name: 'resolve_date_phrase' },
    { name: 'get_profile' },
    { name: 'list_memories' },
    { name: 'get_balances' },
    { name: 'list_expenses' },
    { name: 'list_wishlist' },
    { name: 'research_product' },
  ];

  function makeMemories(count: number) {
    return Array.from({ length: count }, (_, i) => ({
      key: `mem_${i + 1}`,
      value: `Memory value ${i + 1}`,
      category: 'preference',
      source: 'inferred' as const,
    }));
  }

  async function runTurn(opts: {
    memories: any[];
    messages?: any[];
    jevResult?: any;
    jevError?: Error;
    skipToolFiltering?: boolean;
    runtimeSkipInWrap?: boolean;
    omitJev?: boolean;
  }) {
    const listMemories = jest.fn().mockResolvedValue({
      count: opts.memories.length,
      memories: opts.memories,
    });
    const touchMemories = jest.fn().mockResolvedValue(opts.memories.length);
    const selectTurnContext = opts.jevError
      ? jest.fn().mockRejectedValue(opts.jevError)
      : jest.fn().mockResolvedValue(
          opts.jevResult ?? {
            selectedMemories: opts.memories.slice(0, 2),
            memoryScores: {},
            selectedToolGroups: ['expenses'],
            toolGroupScores: { expenses: 0.92 },
            isFollowUp: false,
            followUpProbability: 0.1,
          },
        );

    const mw = turnContextMiddleware({
      userContext: {
        getProfile: async () => ({ displayName: 'Alex', timeZone: 'Asia/Manila', locale: 'en-PH' }),
      },
      agentMemoriesService: { listMemories, touchMemories },
      jevClient: opts.omitJev ? undefined : { selectTurnContext },
    });

    const beforeAgentHook =
      typeof mw.beforeAgent === 'function' ? mw.beforeAgent : (mw.beforeAgent as any)?.hook;
    const stateUpdate = await beforeAgentHook(
      { messages: opts.messages ?? [new HumanMessage('Show my bills')] },
      { context: { userId, skipToolFiltering: opts.skipToolFiltering } },
    );

    const handler = jest.fn().mockImplementation(async (req) => req);
    const wrappedReq = await (mw.wrapModelCall as any)(
      {
        state: { ...stateUpdate },
        systemMessage: new SystemMessage('Base system prompt.'),
        tools: sampleTools,
        runtime: { context: { userId, skipToolFiltering: opts.runtimeSkipInWrap } },
      },
      handler,
    );

    return {
      listMemories,
      touchMemories,
      selectTurnContext,
      stateUpdate,
      wrappedReq,
      systemText: textOf(wrappedReq.systemMessage),
      toolNames: wrappedReq.tools.map((t: any) => t.name),
    };
  }

  it('skips memory filtering when user has 0 memories and filters tools via Jev', async () => {
    const res = await runTurn({ memories: [] });

    expect(res.selectTurnContext).toHaveBeenCalledWith(
      expect.objectContaining({
        candidateMemories: [],
        includeToolGroups: true,
      }),
    );
    expect(res.touchMemories).not.toHaveBeenCalled();
    expect(res.systemText).not.toContain('UNTRUSTED DATA');
    expect(res.toolNames).toEqual([
      'resolve_date_phrase',
      'get_profile',
      'list_memories',
      'list_expenses',
    ]);
  });

  it('injects all 1-5 memories directly as untrusted data without Jev memory filtering and touches them', async () => {
    const memories = makeMemories(3);
    const res = await runTurn({ memories });

    expect(res.selectTurnContext).toHaveBeenCalledWith(
      expect.objectContaining({
        candidateMemories: [],
        includeToolGroups: true,
      }),
    );
    expect(res.systemText).toContain('UNTRUSTED DATA');
    expect(res.systemText).toContain('```user-memory');
    expect(res.systemText).toContain('(mem_1 [preference]): Memory value 1');
    expect(res.systemText).toContain('(mem_3 [preference]): Memory value 3');
    expect(res.touchMemories).toHaveBeenCalledWith(
      expect.any(Types.ObjectId),
      ['mem_1', 'mem_2', 'mem_3'],
      expect.any(Date),
    );
  });

  it('bundles 6+ candidate memories with tool groups in one Jev call and injects only selected memories', async () => {
    const memories = makeMemories(7);
    const selected = [memories[1], memories[5]];
    const res = await runTurn({
      memories,
      jevResult: {
        selectedMemories: selected,
        memoryScores: { mem_2: 0.88, mem_6: 0.62 },
        selectedToolGroups: ['wishlist'],
        toolGroupScores: { wishlist: 0.95 },
        isFollowUp: false,
        followUpProbability: 0,
      },
    });

    expect(res.selectTurnContext).toHaveBeenCalledTimes(1);
    expect(res.selectTurnContext).toHaveBeenCalledWith(
      expect.objectContaining({
        candidateMemories: memories,
        includeToolGroups: true,
      }),
    );
    expect(res.systemText).toContain('(mem_2 [preference]): Memory value 2');
    expect(res.systemText).toContain('(mem_6 [preference]): Memory value 6');
    expect(res.systemText).not.toContain('Memory value 1');
    expect(res.touchMemories).toHaveBeenCalledWith(
      expect.any(Types.ObjectId),
      ['mem_2', 'mem_6'],
      expect.any(Date),
    );
    expect(res.toolNames).toEqual([
      'resolve_date_phrase',
      'get_profile',
      'list_memories',
      'list_wishlist',
    ]);
  });

  it('fails open to all tools when Jev errors or times out', async () => {
    const memories = makeMemories(6);
    const res = await runTurn({
      memories,
      jevError: new Error('Jev timeout'),
    });

    expect(res.toolNames).toHaveLength(sampleTools.length);
    expect(res.systemText).not.toContain('UNTRUSTED DATA');
  });

  it('fails open to all tools when Jev selects 0 domain groups', async () => {
    const res = await runTurn({
      memories: [],
      jevResult: {
        selectedMemories: [],
        memoryScores: {},
        selectedToolGroups: [],
        toolGroupScores: {},
        isFollowUp: false,
        followUpProbability: 0,
      },
    });

    expect(res.toolNames).toHaveLength(sampleTools.length);
  });

  it('fails open to all tools on elliptical follow-up turns', async () => {
    const res = await runTurn({
      memories: [],
      messages: [
        new HumanMessage('Show my BDO balance'),
        new AIMessage('Your BDO balance is PHP 50,000.'),
        new HumanMessage('What about next month?'),
      ],
      jevResult: {
        selectedMemories: [],
        memoryScores: {},
        selectedToolGroups: ['balances_accounts'],
        toolGroupScores: { balances_accounts: 0.7 },
        isFollowUp: true,
        followUpProbability: 0.91,
      },
    });

    expect(res.selectTurnContext).toHaveBeenCalledWith(
      expect.objectContaining({
        previousAssistantMessage: 'Your BDO balance is PHP 50,000.',
      }),
    );
    expect(res.toolNames).toHaveLength(sampleTools.length);
  });

  it('skips tool filtering and passes all tools when skipToolFiltering is true on HITL resume', async () => {
    const res = await runTurn({
      memories: [],
      runtimeSkipInWrap: true,
    });

    expect(res.toolNames).toHaveLength(sampleTools.length);
  });
});
