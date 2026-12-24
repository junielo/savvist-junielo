import { createMiddleware } from 'langchain';
import { AIMessage, HumanMessage, ToolMessage, type BaseMessage } from '@langchain/core/messages';
import type { ObservabilityService } from '../observability/observability.service';
import { canonicalArgs } from './write-tools';

export const REPEAT_TOOL_REPLY =
  "I noticed I was repeating the same action, so I stopped to avoid getting stuck. Let me know how you'd like to proceed.";

const callKey = (calls: { name: string; args: unknown }[]): string =>
  calls
    .map((c) => `${c.name}:${canonicalArgs(c.args)}`)
    .sort()
    .join('|');

/** Tool-call keys of earlier model steps in the current run (since the last human message). */
function previousKeys(messages: BaseMessage[]): string[] {
  let start = 0;
  for (let i = messages.length - 2; i >= 0; i--) {
    if (HumanMessage.isInstance(messages[i])) {
      start = i + 1;
      break;
    }
  }
  return messages
    .slice(start, messages.length - 1)
    .filter((m): m is AIMessage => AIMessage.isInstance(m) && (m.tool_calls?.length ?? 0) > 0)
    .map((m) => callKey(m.tool_calls ?? []));
}

/**
 * Stops the loop when the model asks for exactly the same tool calls it
 * already made earlier in this run. Must be listed after the approval and
 * policy middleware so it runs first.
 */
export function repeatGuardMiddleware(observability?: ObservabilityService, window = 3) {
  return createMiddleware({
    name: 'RepeatGuardMiddleware',
    afterModel: {
      canJumpTo: ['end'],
      hook: (state) => {
        const last = state.messages[state.messages.length - 1];
        if (!AIMessage.isInstance(last)) return;
        const calls = last.tool_calls ?? [];
        if (calls.length === 0) return;

        if (!previousKeys(state.messages).slice(-window).includes(callKey(calls))) return;

        observability?.setThought('Stopping repeated tool action');
        return {
          jumpTo: 'end' as const,
          messages: [
            ...calls.map(
              (c, i) =>
                new ToolMessage({
                  tool_call_id: c.id ?? `${c.name}_${i}`,
                  name: c.name,
                  content: JSON.stringify({
                    ok: false,
                    error: { code: 'repeat_tool', message: 'Repeated tool call aborted' },
                  }),
                }),
            ),
            new AIMessage(REPEAT_TOOL_REPLY),
          ],
        };
      },
    },
  });
}
