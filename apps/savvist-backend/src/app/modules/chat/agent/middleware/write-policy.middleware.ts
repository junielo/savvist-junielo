/* eslint-disable @typescript-eslint/no-explicit-any */
import { createMiddleware } from 'langchain';
import { AIMessage, ToolMessage } from '@langchain/core/messages';
import type { CapabilityCheckService } from '../capabilities/capability-check.service';
import type { ObservabilityService } from '../observability/observability.service';
import { lastHumanText } from '../utils/message-text.util';
import { turnContextStateSchema } from './turn-context.middleware';
import { isWriteTool, writeIntentFor } from './write-tools';

const toolMessage = (id: string, name: string, payload: unknown) =>
  new ToolMessage({ tool_call_id: id, name, content: JSON.stringify(payload) });

/**
 * Runs the capability policy on EVERY write call the model proposes, before
 * the user is asked to approve anything. If any call is blocked, nothing in
 * that step runs: every call gets an error result and the model is asked to
 * explain/adjust. Must be listed after the approval middleware so its
 * `afterModel` hook runs first.
 */
export function writePolicyMiddleware(
  capabilityService?: CapabilityCheckService,
  observability?: ObservabilityService,
) {
  return createMiddleware({
    name: 'WritePolicyMiddleware',
    stateSchema: turnContextStateSchema,
    afterModel: {
      canJumpTo: ['model'],
      hook: async (state) => {
        if (!capabilityService) return;
        const last = state.messages[state.messages.length - 1];
        if (!AIMessage.isInstance(last)) return;
        const calls = last.tool_calls ?? [];
        const writes = calls.filter((c) => isWriteTool(c.name));
        if (writes.length === 0) return;

        const ctx = (state as any).turnContext ?? {};
        const message = lastHumanText(state.messages);
        const blocked = new Map<string, string>();

        for (const [i, call] of calls.entries()) {
          if (!isWriteTool(call.name)) continue;
          const result = await capabilityService.check({
            intent: writeIntentFor(call.name),
            group: 'write',
            message,
            today: ctx.today ?? '',
            timeZone: ctx.timeZone ?? 'Asia/Manila',
            userId: ctx.userId ?? undefined,
            slots: call.args,
            user: ctx.user,
          });
          if (result?.blocked || result?.invalid) {
            blocked.set(call.id ?? `${call.name}_${i}`, result.reason ?? 'Action blocked by policy');
          }
        }
        if (blocked.size === 0) return;

        observability?.setThought('That change is not allowed, adjusting');
        return {
          jumpTo: 'model' as const,
          messages: calls.map((call, i) => {
            const id = call.id ?? `${call.name}_${i}`;
            const reason = blocked.get(id);
            return reason
              ? toolMessage(id, call.name, { ok: false, error: { code: 'policy_blocked', message: reason } })
              : toolMessage(id, call.name, {
                  ok: false,
                  error: {
                    code: 'skipped',
                    message: 'Not run because another action in the same step was blocked. Retry separately if still wanted.',
                  },
                });
          }),
        };
      },
    },
  });
}
