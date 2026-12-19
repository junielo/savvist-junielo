/* eslint-disable @typescript-eslint/no-explicit-any */
import { AgentStateType } from '../agent.state';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { AIMessage, ToolMessage } from '@langchain/core/messages';
import { Logger } from '@nestjs/common';
import { ObservabilityService } from '../../observability/observability.service';

const logger = new Logger('AgentToolsNode');
const MAX_WEB_CALLS = 6;

export function agentToolsNodeFactory(tools: any[], observability?: ObservabilityService) {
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
      observability?.setThought(`Executing tool call: ${c.name} with args ${JSON.stringify(c.args)}`);
    }

    // Intercept propose_* calls
    const proposalCall = toolCalls.find((c: any) => c.name.startsWith('propose_'));
    if (proposalCall) {
      logger.log(`Proposal tool call intercepted: ${proposalCall.name}`);
      observability?.setThought(`Proposal tool call intercepted: ${proposalCall.name}`);
      const intentName = proposalCall.name.replace('propose_', '');
      const toolMessages = toolCalls.map(
        (c: any) =>
          new ToolMessage({
            tool_call_id: c.id ?? `${c.name}_proposed`,
            name: c.name,
            content: JSON.stringify({ ok: true, status: 'staged', proposal: c.args }),
          }),
      );
      return {
        messages: toolMessages,
        pendingProposal: { intent: intentName, slots: proposalCall.args },
        intentResult: { intent: intentName, group: 'write', capabilityCheck: { blocked: false, invalid: false } },
        slots: proposalCall.args,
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
      observability?.setThought(`Repeated tool call detected: ${currentKey}. Stopping agent loop.`);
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
      observability?.setThought(`Max web calls (${MAX_WEB_CALLS}) exceeded. Stopping agent loop.`);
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
