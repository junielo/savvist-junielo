import { createMiddleware } from 'langchain';
import { cleanAgentResponse } from '../utils/response-cleaner.util';

/** Cleans the model's final text before it is stored in the thread history. */
export function responseCleanerMiddleware() {
  return createMiddleware({
    name: 'ResponseCleanerMiddleware',
    wrapModelCall: async (request, handler) => {
      const response = await handler(request);
      if (!response.tool_calls?.length && typeof response.content === 'string' && response.content) {
        response.content = cleanAgentResponse(response.content);
      }
      return response;
    },
  });
}
