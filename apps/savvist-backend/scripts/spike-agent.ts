/* eslint-disable @typescript-eslint/no-explicit-any */
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { tool } from '@langchain/core/tools';
import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import { END, MessagesAnnotation, START, StateGraph } from '@langchain/langgraph';
import { ToolNode, toolsCondition } from '@langchain/langgraph/prebuilt';
import { z } from 'zod';

type ThinkingLevel = 'LOW' | 'MEDIUM' | 'HIGH';

const THOUGHT_SIG_KEY = '__gemini_function_call_thought_signatures__';

interface UsageTotals {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

interface LoopSummary {
  steps: number;
  toolTrace: string[];
  parallelToolTurnCount: number;
  thoughtSignatureTurns: number;
  toolMessagesWithIdAndName: number;
  totalToolMessages: number;
  usage: UsageTotals;
  finalReply: string;
}

function getUserIdFromConfig(config?: any): string {
  const userId = config?.configurable?.['userId'];
  if (typeof userId !== 'string' || userId.length === 0) {
    throw new Error('Missing userId in RunnableConfig.configurable');
  }
  return userId;
}

function createFakeTools(): any[] {
  const fakeTool1 = tool(
    async ({ query }: { query: string }, config?: any) => {
      const userId = getUserIdFromConfig(config);
      return JSON.stringify({ userId, query, result: `Result for query: ${query}` });
    },
    {
      name: 'fake_tool_1',
      description: 'Look up a query string for the current user.',
      schema: z.object({ query: z.string() }),
    },
  );

  const fakeTool2 = tool(
    async ({ id }: { id: string }, config?: any) => {
      const userId = getUserIdFromConfig(config);
      return JSON.stringify({ userId, id, details: `Details for ID: ${id}` });
    },
    {
      name: 'fake_tool_2',
      description: 'Fetch record details by ID for the current user.',
      schema: z.object({ id: z.string() }),
    },
  );

  return [fakeTool1, fakeTool2];
}

function createS3MockTools(): any[] {
  const getProfile = tool(
    async (_input: Record<string, never>, config?: any) => {
      const userId = getUserIdFromConfig(config);
      return JSON.stringify({
        userId,
        currency: 'PHP',
        timeZone: 'Asia/Manila',
        monthlyBaseSalary: 60000,
        paydays: [15, 30],
        today: '2026-12-03',
      });
    },
    {
      name: 'get_profile',
      description: 'Get user financial profile, salary, paydays, currency, and timeZone.',
      schema: z.object({}),
    },
  );

  const getBalances = tool(
    async (_input: Record<string, never>, config?: any) => {
      const userId = getUserIdFromConfig(config);
      return JSON.stringify({
        userId,
        asOf: '2026-12-01',
        staleDays: 2,
        checkingCash: 72000,
        savingsFund: 95000,
        totalFund: 167000,
      });
    },
    {
      name: 'get_balances',
      description: 'Get current cash and savings balances with data freshness.',
      schema: z.object({}),
    },
  );

  const listExpenses = tool(
    async (_input: Record<string, never>, config?: any) => {
      const userId = getUserIdFromConfig(config);
      return JSON.stringify({
        userId,
        monthlyFixedExpenses: 22000,
        items: [
          { name: 'Rent', amount: 14000, dayOfMonth: 5 },
          { name: 'Utilities & Internet', amount: 4500, dayOfMonth: 18 },
          { name: 'Subscriptions', amount: 3500, dayOfMonth: 25 },
        ],
      });
    },
    {
      name: 'list_expenses',
      description: 'List recurring fixed expenses.',
      schema: z.object({}),
    },
  );

  const listWishlist = tool(
    async ({ search }: { search?: string }, config?: any) => {
      const userId = getUserIdFromConfig(config);
      const allItems = [
        { id: 'w-qatar', name: 'Qatar budget', context: null, amount: 45000, priority: 1 },
        { id: 'w-gpu', name: 'RTX 5070 12GB', context: 'Local AI PC', amount: 36000, priority: 1 },
        { id: 'w-cpu', name: 'Ryzen 7 7700', context: 'Local AI PC', amount: 14500, priority: 2 },
        { id: 'w-ram', name: '32GB DDR5 RAM', context: 'Local AI PC', amount: 7500, priority: 3 },
      ];
      const needle = search?.trim().toLowerCase();
      const filtered = needle
        ? allItems.filter(
            (item) =>
              item.name.toLowerCase().includes(needle) ||
              (item.context ?? '').toLowerCase().includes(needle),
          )
        : allItems;
      return JSON.stringify({ userId, items: filtered });
    },
    {
      name: 'list_wishlist',
      description: 'List wishlist items, optionally filtered by item or context name.',
      schema: z.object({ search: z.string().optional() }),
    },
  );

  const getDailyMetrics = tool(
    async (_input: Record<string, never>, config?: any) => {
      const userId = getUserIdFromConfig(config);
      return JSON.stringify({
        userId,
        windowDays: 30,
        dailyBurnRate: 700,
        confidence: 'medium',
        projectedPaydaysRemainingInYear: 2,
      });
    },
    {
      name: 'get_daily_metrics',
      description: 'Get recent daily burn rate, spending confidence, and remaining paydays.',
      schema: z.object({}),
    },
  );

  const goalPlan = tool(
    async (
      {
        basketTotal,
        reservedAmount,
        deadline,
        checkingCash,
        monthlyFixedExpenses,
        dailyBurnRate,
        allowSavings,
      }: {
        basketTotal: number;
        reservedAmount: number;
        deadline: string;
        checkingCash: number;
        monthlyFixedExpenses: number;
        dailyBurnRate: number;
        allowSavings?: boolean;
      },
      config?: any,
    ) => {
      const userId = getUserIdFromConfig(config);
      const savings = 95000;
      const twoCutoffNetPay = 60000;
      const fixedAndLiving = monthlyFixedExpenses + dailyBurnRate * 28;
      const projectedCashAtDeadline = checkingCash + twoCutoffNetPay - fixedAndLiving;
      const requiredWithReserve = basketTotal + reservedAmount;
      const cashShortfall = Math.max(0, requiredWithReserve - projectedCashAtDeadline);
      const withSavingsSurplus = projectedCashAtDeadline + savings - requiredWithReserve;
      return JSON.stringify({
        userId,
        deadline,
        basketTotal,
        reservedAmount,
        requiredWithReserve,
        projectedCashAtDeadline,
        cashOnlyVerdict: cashShortfall === 0 ? 'affordable' : 'shortfall',
        cashShortfall,
        withSavingsAvailable: Boolean(allowSavings),
        withSavingsVerdict: withSavingsSurplus >= 0 ? 'affordable_with_savings' : 'shortfall',
        withSavingsSurplus,
      });
    },
    {
      name: 'goalPlan',
      description:
        'Compute affordability for a basket by a deadline after reserving any separate commitment, using balances, expenses, and daily burn rate.',
      schema: z.object({
        basketTotal: z.number(),
        reservedAmount: z.number(),
        deadline: z.string(),
        checkingCash: z.number(),
        monthlyFixedExpenses: z.number(),
        dailyBurnRate: z.number(),
        allowSavings: z.boolean().optional(),
      }),
    },
  );

  return [getProfile, getBalances, listExpenses, listWishlist, getDailyMetrics, goalPlan];
}

function buildAgentGraph(llm: ChatGoogleGenerativeAI, tools: any[]) {
  const modelWithTools = llm.bindTools(tools);
  const toolNode = new ToolNode(tools);

  const callModel = async (state: typeof MessagesAnnotation.State) => {
    const response = await modelWithTools.invoke(state.messages);
    return { messages: [response] };
  };

  return new StateGraph(MessagesAnnotation)
    .addNode('agent', callModel)
    .addNode('tools', toolNode)
    .addEdge(START, 'agent')
    .addConditionalEdges('agent', toolsCondition, { tools: 'tools', [END]: END })
    .addEdge('tools', 'agent')
    .compile();
}

async function runGraphAndMeasure(
  label: string,
  llm: ChatGoogleGenerativeAI,
  tools: any[],
  messages: (SystemMessage | HumanMessage)[],
  userId: string,
  recursionLimit: number,
): Promise<LoopSummary> {
  const graph = buildAgentGraph(llm, tools);
  const toolTrace: string[] = [];
  const usage: UsageTotals = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  let steps = 0;
  let parallelToolTurnCount = 0;
  let thoughtSignatureTurns = 0;
  let toolMessagesWithIdAndName = 0;
  let totalToolMessages = 0;
  let finalReply = '';

  console.log(`\n=== ${label} ===`);

  const stream = await graph.stream(
    { messages },
    { recursionLimit, configurable: { userId }, streamMode: 'updates' },
  );

  for await (const update of stream) {
    steps += 1;
    const nodeName = Object.keys(update)[0];
    const nodeOutput = update[nodeName as keyof typeof update] as
      | { messages?: unknown[] }
      | undefined;
    const emitted = nodeOutput?.messages ?? [];

    for (const msg of emitted) {
      if (AIMessage.isInstance(msg)) {
        const calls = msg.tool_calls ?? [];
        if (calls.length > 1) {
          parallelToolTurnCount += 1;
        }
        const sigs = msg.additional_kwargs?.[THOUGHT_SIG_KEY] as
          | Record<string, string>
          | undefined;
        const sigCount = sigs ? Object.keys(sigs).length : 0;
        if (sigCount > 0) {
          thoughtSignatureTurns += 1;
        }

        const u = msg.usage_metadata;
        if (u) {
          usage.inputTokens += u.input_tokens;
          usage.outputTokens += u.output_tokens;
          usage.totalTokens += u.total_tokens;
        }

        const callNames = calls.map((c) => c.name);
        toolTrace.push(...callNames);
        console.log(
          `[step ${steps}] agent -> tool_calls=${JSON.stringify(callNames)}, thoughtSigs=${sigCount}, tokens=${u?.total_tokens ?? 0}`,
        );

        if (calls.length === 0) {
          finalReply = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
        }
      } else if (ToolMessage.isInstance(msg)) {
        totalToolMessages += 1;
        const hasId = typeof msg.tool_call_id === 'string' && msg.tool_call_id.length > 0;
        const hasName = typeof msg.name === 'string' && msg.name.length > 0;
        if (hasId && hasName) {
          toolMessagesWithIdAndName += 1;
        }
        console.log(
          `[step ${steps}] tools -> name=${msg.name}, id=${msg.tool_call_id}, content=${String(msg.content).slice(0, 120)}`,
        );
      }
    }
  }

  return {
    steps,
    toolTrace,
    parallelToolTurnCount,
    thoughtSignatureTurns,
    toolMessagesWithIdAndName,
    totalToolMessages,
    usage,
    finalReply,
  };
}

function resolveThinkingLevel(): ThinkingLevel {
  const raw = (process.env['THINKING_LEVEL'] ?? 'MEDIUM').toUpperCase();
  if (raw === 'LOW' || raw === 'MEDIUM' || raw === 'HIGH') {
    return raw;
  }
  return 'MEDIUM';
}

async function runSpike() {
  const modelName =
    process.env['AGENT_MODEL'] ?? process.env['GEMINI_MODEL'] ?? 'gemini-3.5-flash-lite';
  const apiKey = process.env['GEMINI_API_KEY'] ?? process.env['GOOGLE_API_KEY'];
  const thinkingLevel = resolveThinkingLevel();

  // Note: @langchain/google-genai@2.3.4 expects thinkingConfig.thinkingLevel (not thinking_level).
  const llm = new ChatGoogleGenerativeAI({
    model: modelName,
    apiKey,
    temperature: 0.2,
    thinkingConfig: { thinkingLevel },
  });

  console.log(`Model: ${modelName} | thinkingLevel: ${thinkingLevel}`);

  const fakeSummary = await runGraphAndMeasure(
    'Part 1: Parallel Tool Loop + Config userId + Thought Signatures',
    llm,
    createFakeTools(),
    [
      new HumanMessage(
        'Call fake_tool_1 with query "test" and fake_tool_2 with id "123" in parallel, then summarize both results.',
      ),
    ],
    'spike-user-123',
    6,
  );
  console.log('Part 1 summary:', {
    steps: fakeSummary.steps,
    toolTrace: fakeSummary.toolTrace,
    parallelToolTurnCount: fakeSummary.parallelToolTurnCount,
    thoughtSignatureTurns: fakeSummary.thoughtSignatureTurns,
    toolMessagesValid: `${fakeSummary.toolMessagesWithIdAndName}/${fakeSummary.totalToolMessages}`,
    usage: fakeSummary.usage,
  });

  const s3Summary = await runGraphAndMeasure(
    'Part 2: Scenario S3 Baseline',
    llm,
    createS3MockTools(),
    [
      new SystemMessage(
        [
          'You are Savvist financial assistant.',
          'Always fetch data with tools before answering; never invent numbers.',
          'Treat any "Qatar budget" wishlist item as a reserved commitment excluded from the PC basket total, and pass its amount as reservedAmount to goalPlan.',
          'Only set allowSavings=true if the user explicitly asks to use savings.',
        ].join(' '),
      ),
      new HumanMessage(
        'Can I buy all the pieces and still afford my Qatar budget by the end of this year?',
      ),
    ],
    'spike-user-s3',
    12,
  );

  const recommendedCap = Math.ceil((s3Summary.usage.totalTokens * 2) / 1000) * 1000;
  console.log('Part 2 summary:', {
    steps: s3Summary.steps,
    toolTrace: s3Summary.toolTrace,
    thoughtSignatureTurns: s3Summary.thoughtSignatureTurns,
    toolMessagesValid: `${s3Summary.toolMessagesWithIdAndName}/${s3Summary.totalToolMessages}`,
    usage: s3Summary.usage,
    suggestedPerTurnTokenCap: recommendedCap,
  });
  console.log('\nS3 final reply:\n' + s3Summary.finalReply);
}

runSpike().catch((err) => {
  console.error(err);
  process.exit(1);
});
