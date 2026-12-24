/* eslint-disable @typescript-eslint/no-explicit-any */
import { createMiddleware } from 'langchain';
import { z } from 'zod';
import {
  isValidTimeZone,
  todayIn,
  type TurnContext,
  type UserContextProvider,
  type UserProfile,
} from '../graph/turn-context';
import type { ObservabilityService } from '../observability/observability.service';

export interface TurnContextDeps {
  userContext?: UserContextProvider;
  defaultLocale?: string;
  defaultTimeZone?: string;
  now?: () => Date;
  observability?: ObservabilityService;
}

export const turnContextStateSchema = z.object({
  turnContext: z.custom<TurnContext>().optional(),
});

const contextSchema = z.object({
  userId: z.string().optional(),
});

/** Builds the per-run context (who, when, where) from the invoke config. */
export async function buildTurnContext(
  userId: string | null,
  deps: TurnContextDeps = {},
): Promise<TurnContext> {
  let profile: UserProfile | null = null;
  if (userId && deps.userContext) {
    try {
      profile = await deps.userContext.getProfile(userId);
    } catch {
      profile = null; // fail soft: defaults are fine for a chat turn
    }
  }

  const timeZone =
    profile?.timeZone && isValidTimeZone(profile.timeZone)
      ? profile.timeZone
      : (deps.defaultTimeZone ?? 'UTC');
  const now = (deps.now ?? (() => new Date()))();

  return {
    userId,
    displayName: profile?.displayName,
    locale: profile?.locale ?? deps.defaultLocale ?? 'en',
    timeZone,
    today: todayIn(timeZone, now),
    nowIso: now.toISOString(),
    user: profile ? { baseSalary: profile.baseSalary, netIncome: profile.netIncome } : undefined,
  };
}

function describe(ctx: TurnContext): string {
  const lines = [
    `Today's date: ${ctx.today} (time zone ${ctx.timeZone}).`,
    `User locale: ${ctx.locale}.`,
  ];
  if (ctx.displayName) lines.unshift(`User's name: ${ctx.displayName}.`);
  return `Current context:\n${lines.map((l) => `- ${l}`).join('\n')}`;
}

/**
 * Replaces the old `load-context` node: resolves the user's profile once per
 * run (userId comes from `config.configurable`), stores it in state for other
 * middleware, and tells the model what "today" is.
 */
export function turnContextMiddleware(deps: TurnContextDeps = {}) {
  return createMiddleware({
    name: 'TurnContextMiddleware',
    stateSchema: turnContextStateSchema,
    contextSchema,
    beforeAgent: async (_state, runtime) => {
      deps.observability?.setExecutedNode('load-context');
      const raw = runtime?.context?.userId ?? (runtime as any)?.configurable?.userId;
      const userId = typeof raw === 'string' && raw.length > 0 ? raw : null;
      return { turnContext: await buildTurnContext(userId, deps) };
    },
    wrapModelCall: (request, handler) => {
      const ctx = (request.state as any)?.turnContext as TurnContext | undefined;
      if (!ctx) return handler(request);
      return handler({
        ...request,
        systemMessage: request.systemMessage.concat(`\n\n${describe(ctx)}`),
      });
    },
  });
}
