/* eslint-disable @typescript-eslint/no-explicit-any */
import { AgentStateType } from '../agent.state';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { AIMessage, ToolMessage } from '@langchain/core/messages';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ObservabilityService } from '../../observability/observability.service';
import { CapabilityCheckService } from '../../capabilities/capability-check.service';

import { translateToolName } from '../../observability/tool-name-translator';

const logger = new Logger('AgentToolsNode');
const MAX_WEB_CALLS = 6;

const WRITE_TOOLS = new Set([
  'update_account_balance',
  'create_account_entry',
  'create_expense',
  'manage_expense',
  'create_wishlist',
  'manage_wishlist',
  'create_reminder',
  'manage_reminder',
  'manage_memory',
  'update_base_salary',
]);

export function agentToolsNodeFactory(
  tools: any[],
  observability?: ObservabilityService,
  capabilityService?: CapabilityCheckService,
  config?: ConfigService,
) {
  const toolNode = new ToolNode(tools);

  return async function agentToolsNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
    observability?.setExecutedNode('agent-tools');
    const lastMessage = state.messages[state.messages.length - 1];
    if (!AIMessage.isInstance(lastMessage)) {
      return {};
    }

    const toolCalls = lastMessage.tool_calls ?? [];
    if (toolCalls.length === 0) {
      return {};
    }

    for (const c of toolCalls) {
      observability?.setToolCall(c.name, c.args);
      observability?.setThought(translateToolName(c.name));
    }

    // Intercept direct write tool calls
    const writeCall = toolCalls.find(
      (c: any) => WRITE_TOOLS.has(c.name),
    );
    if (writeCall) {
      logger.log(`Write tool call intercepted: ${writeCall.name}`);
      const intentName = writeCall.name === 'update_base_salary'
        ? 'update_base_salary'
        : writeCall.name.includes('expense')
        ? 'manage_expense'
        : writeCall.name.includes('wishlist')
        ? 'manage_wishlist'
        : writeCall.name.includes('reminder')
        ? 'manage_reminder'
        : writeCall.name.includes('memory')
        ? 'manage_memory'
        : writeCall.name.includes('account') || writeCall.name.includes('balance') || writeCall.name.includes('entry')
        ? 'manage_entry_record'
        : writeCall.name;

      if (capabilityService) {
        const checkResult = await capabilityService.check({
          intent: intentName,
          group: 'write',
          message: lastMessage.content ? String(lastMessage.content) : '',
          today: state.context?.today ?? '',
          timeZone: state.context?.timeZone ?? 'Asia/Manila',
          userId: state.context?.userId ?? undefined,
          slots: writeCall.args,
          user: state.context?.user,
        });

        if (checkResult?.blocked || checkResult?.invalid) {
          logger.warn(`Write call blocked by capability policy: ${checkResult.reason}`);
          const toolMessages = toolCalls.map(
            (c: any) =>
              new ToolMessage({
                tool_call_id: c.id ?? `${c.name}_blocked`,
                name: c.name,
                content: JSON.stringify({
                  ok: false,
                  error: { code: 'policy_blocked', message: checkResult.reason ?? 'Action blocked by policy' },
                }),
              }),
          );
          return {
            messages: toolMessages,
            intentResult: { intent: intentName, group: 'write', capabilityCheck: checkResult },
          };
        }
      }

      // Check large amount threshold
      const netIncome = state.context?.user?.netIncome ?? state.context?.user?.baseSalary ?? 0;
      const multiple = config?.get<number>('LARGE_AMOUNT_MULTIPLE', 6) ?? 6;
      const args = (writeCall.args ?? {}) as Record<string, any>;
      const amount =
        args['amount'] ??
        args['value'] ??
        (Array.isArray(args['items'])
          ? args['items'].reduce((s: number, i: any) => s + (i['amount'] || i.amount || 0), 0)
          : 0);
      const isLarge = typeof amount === 'number' && netIncome > 0 && amount > multiple * netIncome;
      const largeWarning = isLarge ? `Amount (${amount}) exceeds threshold (${multiple}x monthly income)` : null;

      const toolMessages = toolCalls.map(
        (c: any) =>
          new ToolMessage({
            tool_call_id: c.id ?? `${c.name}_staged`,
            name: c.name,
            content: JSON.stringify({
              ok: true,
              status: 'staged',
              proposal: c.args,
              message: largeWarning
                ? `Warning: Unusually large amount. ${largeWarning}. Please confirm if you want to proceed with this change.`
                : 'Please confirm if you want to proceed with this change.',
            }),
          }),
      );

      return {
        messages: toolMessages,
        pendingProposal: { intent: intentName, slots: writeCall.args },
        intentResult: { intent: intentName, group: 'write', capabilityCheck: { blocked: false, invalid: false } },
        slots: writeCall.args,
      };
    }

    function canonicalArgs(args: unknown): string {
      function sortKeys(value: unknown): unknown {
        if (value === null || typeof value !== 'object') {
          return value;
        }
        if (Array.isArray(value)) {
          return value.map(sortKeys);
        }
        const sortedObj: Record<string, unknown> = {};
        for (const key of Object.keys(value as object).sort()) {
          sortedObj[key] = sortKeys((value as Record<string, unknown>)[key]);
        }
        return sortedObj;
      }

      return JSON.stringify(sortKeys(args));
    }

    const currentKey = toolCalls.map((c) => `${c.name}:${canonicalArgs(c.args)}`).sort().join('|');
    const recentKeys = state.recentToolCallKeys ?? [];

    if (recentKeys.includes(currentKey)) {
      logger.warn(`Repeated tool call detected: ${currentKey}. Stopping agent loop.`);
      observability?.setThought('Stopping repeated tool action');
      return {
        agentStop: 'repeat_tool',
        messages: toolCalls.map(
          (c: any) =>
            new ToolMessage({
              tool_call_id: c.id ?? `${c.name}_aborted`,
              name: c.name,
              content: JSON.stringify({ ok: false, error: { code: 'repeat_tool', message: 'Repeated tool call aborted' } }),
            }),
        ),
      };
    }

    const newRecentKeys = [...recentKeys.slice(-3), currentKey];

    const isWebTool = toolCalls.some((c) => c.name === 'web_search' || c.name === 'web_fetch');
    const webCallsCount = toolCalls.filter((c) => c.name === 'web_search' || c.name === 'web_fetch').length;
    const currentWebCalls = (state.agentWebCalls ?? 0) + webCallsCount;

    if (isWebTool && currentWebCalls > MAX_WEB_CALLS) {
      logger.warn(`Max web calls (${MAX_WEB_CALLS}) exceeded. Stopping agent loop.`);
      observability?.setThought('Reached web lookup limit, finalizing response');
      return {
        agentStop: 'max_web_calls',
        agentWebCalls: currentWebCalls,
        messages: toolCalls.map(
          (c: any) =>
            new ToolMessage({
              tool_call_id: c.id ?? `${c.name}_aborted`,
              name: c.name,
              content: JSON.stringify({ ok: false, error: { code: 'max_web_calls', message: 'Max web calls exceeded' } }),
            }),
        ),
      };
    }

    const result = await toolNode.invoke(state);
    return {
      ...(result as any),
      agentWebCalls: currentWebCalls,
      recentToolCallKeys: newRecentKeys,
    };
  };
}
