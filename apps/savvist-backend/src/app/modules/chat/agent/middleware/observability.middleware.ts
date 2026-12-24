import { createMiddleware } from 'langchain';
import type { ObservabilityService } from '../observability/observability.service';
import { translateToolName } from '../observability/tool-name-translator';
import { textOf } from '../utils/message-text.util';

/**
 * Feeds the UI's "thinking" events and the debug log from model and tool
 * calls. Keeps the old node keys ('agent-plan' / 'agent-tools') so existing
 * consumers of ObservabilityService keep working.
 */
export function observabilityMiddleware(observability?: ObservabilityService) {
  return createMiddleware({
    name: 'ObservabilityMiddleware',
    wrapModelCall: async (request, handler) => {
      observability?.setExecutedNode('agent-plan');
      observability?.setThought('Thinking ...');
      const response = await handler(request);
      const content = textOf(response);
      const toolCalls = response.tool_calls ?? [];
      if (toolCalls.length > 0 && content.trim()) {
        observability?.setThought(content.trim());
      }
      observability?.setLLMCall('agent-plan', { responseContent: content, toolCalls });
      return response;
    },
    wrapToolCall: async (request, handler) => {
      observability?.setExecutedNode('agent-tools');
      observability?.setToolCall(request.toolCall.name, request.toolCall.args);
      observability?.setThought(translateToolName(request.toolCall.name));
      return handler(request);
    },
  });
}
