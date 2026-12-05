import { AgentStateType } from '../agent.state';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { AIMessage } from '@langchain/core/messages';
import { Logger } from '@nestjs/common';

const logger = new Logger('AgentToolsNode');
const MAX_WEB_CALLS = 6;

export function agentToolsNodeFactory(tools: any[]) {
  const toolNode = new ToolNode(tools);
  let consecutiveWebCalls = 0;
  let lastToolCallKey: string | null = null;

  return async function agentToolsNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
    const lastMessage = state.messages[state.messages.length - 1];
    if (!AIMessage.isInstance(lastMessage)) {
      return {};
    }

    const toolCalls = lastMessage.tool_calls ?? [];
    if (toolCalls.length === 0) {
      return {};
    }

    // Check repeat detection
    const currentKey = toolCalls.map((c) => `${c.name}:${JSON.stringify(c.args)}`).sort().join('|');
    if (lastToolCallKey && lastToolCallKey === currentKey) {
      logger.warn(`Repeated identical tool call detected: ${currentKey}. Stopping agent loop.`);
      return { agentStop: 'repeat_tool' };
    }
    lastToolCallKey = currentKey;

    // Check web call limits
    const isWebTool = toolCalls.some((c) => c.name === 'web_search' || c.name === 'web_fetch');
    if (isWebTool) {
      consecutiveWebCalls += toolCalls.filter((c) => c.name === 'web_search' || c.name === 'web_fetch').length;
      if (consecutiveWebCalls > MAX_WEB_CALLS) {
        logger.warn(`Max web calls (${MAX_WEB_CALLS}) exceeded. Stopping agent loop.`);
        return { agentStop: 'max_web_calls' };
      }
    }

    // Execute via standard ToolNode
    return toolNode.invoke(state);
  };
}
