/* eslint-disable @typescript-eslint/no-explicit-any */
import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import type { HITLRequest } from 'langchain';
import { ObservabilityService } from '../observability/observability.service';
import { translateToolName } from '../observability/tool-name-translator';
import { textOf } from '../utils/message-text.util';

const MAX_TOOL_CONTEXT_CHARS = 6000;

const CONFIRMATION_SYSTEM_PROMPT = `You are Savvist, a concise and friendly personal finance assistant.
A write action is paused and awaiting the user's approval before anything is saved.

Your job is to write a clear, natural, user-friendly response:
1. If "Completed read results from this turn" are provided (for example, wishlist items, balances, expenses, or reminders fetched to answer another part of the user's message), answer that read request clearly FIRST using ONLY the provided results. Never invent data or mention read items that are not in the results.
2. Then present the pending write action(s) clearly and ask the user to confirm before applying them.
3. Accuracy is critical: include EVERY pending action and EVERY exact detail (account names, item names, amounts, dates, due days, types, and any ⚠️ warnings such as unusually large amounts) from the pending actions. Never omit, alter, or fabricate values.
4. Never claim that the pending write action has already been saved or completed — it has NOT been applied yet.
5. Never output raw JSON, code blocks of arguments, or internal tool/field names (like update_account_balance, create_account_entry, entries, dayOfMonth, targetName).
6. Format cleanly with Markdown (bullet lists for 2-5 items, short tables for 3+ structured items, clear number formatting).
7. End with a short line asking the user to reply **yes** to proceed, **no** to cancel, or tell you what to change.`;

export interface TurnReadContext {
  toolResults: Array<{ name: string; content: string }>;
  assistantNotes: string[];
}

/**
 * Extracts read tool results and any partial assistant text produced during
 * the current turn (after the most recent HumanMessage) before a write interrupt.
 */
export function extractCurrentTurnReadContext(messages: unknown[]): TurnReadContext {
  if (!Array.isArray(messages) || messages.length === 0) {
    return { toolResults: [], assistantNotes: [] };
  }

  let lastHumanIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (HumanMessage.isInstance(messages[i])) {
      lastHumanIdx = i;
      break;
    }
  }

  const turnMessages = lastHumanIdx >= 0 ? messages.slice(lastHumanIdx + 1) : messages;
  const toolResults: Array<{ name: string; content: string }> = [];
  const assistantNotes: string[] = [];
  let totalChars = 0;

  for (const m of turnMessages) {
    if (ToolMessage.isInstance(m)) {
      const raw = textOf(m).trim();
      if (!raw) continue;
      const remaining = MAX_TOOL_CONTEXT_CHARS - totalChars;
      if (remaining <= 0) break;
      const snippet = raw.length > remaining ? `${raw.slice(0, remaining)}... [truncated]` : raw;
      totalChars += snippet.length;
      toolResults.push({ name: m.name ?? 'tool', content: snippet });
    } else if (AIMessage.isInstance(m)) {
      const txt = textOf(m).trim();
      if (txt) assistantNotes.push(txt);
    }
  }

  return { toolResults, assistantNotes };
}

/**
 * Deterministic, human-readable fallback used when no fast LLM is available
 * or when the confirmation LLM call fails.
 */
export function buildFallbackConfirmationReply(interrupt: HITLRequest): string {
  const items = interrupt.actionRequests.map((a) => a.description ?? translateToolName(a.name));
  const list = items.length === 1 ? items[0] : items.map((d, i) => `${i + 1}. ${d}`).join('\n\n');
  return `Please confirm before I make ${items.length === 1 ? 'this change' : 'these changes'}:\n\n${list}\n\nReply **yes** to proceed, **no** to cancel, or tell me what to change.`;
}

export interface GenerateConfirmationReplyParams {
  model?: { invoke: (messages: any[]) => Promise<any> } | null;
  interrupt: HITLRequest;
  messages?: unknown[];
  userMessage?: string;
  observability?: ObservabilityService;
}

/**
 * Uses a fast LLM to turn pending HITL write actions (plus any read tool results
 * already completed in the same turn) into a natural, user-friendly response.
 * Always falls back cleanly to the deterministic formatter on error.
 */
export async function generateConfirmationReply(
  params: GenerateConfirmationReplyParams,
): Promise<string> {
  const { model, interrupt, messages = [], userMessage = '', observability } = params;
  const fallback = buildFallbackConfirmationReply(interrupt);

  if (!model || typeof model.invoke !== 'function') {
    return fallback;
  }

  const readContext = extractCurrentTurnReadContext(messages);
  const actionsPayload = interrupt.actionRequests.map((action, idx) => ({
    index: idx + 1,
    action: translateToolName(action.name),
    summary: action.description ?? translateToolName(action.name),
    args: action.args ?? {},
  }));

  const sections: string[] = [];
  if (userMessage.trim()) {
    sections.push(`User's latest message:\n${userMessage.trim()}`);
  }
  if (readContext.toolResults.length > 0) {
    const formattedTools = readContext.toolResults
      .map((t) => `[${translateToolName(t.name)}]\n${t.content}`)
      .join('\n\n');
    sections.push(`Completed read results from this turn:\n${formattedTools}`);
  }
  if (readContext.assistantNotes.length > 0) {
    sections.push(`Draft notes from this turn:\n${readContext.assistantNotes.join('\n')}`);
  }
  sections.push(`Pending write action(s) awaiting user approval:\n${JSON.stringify(actionsPayload, null, 2)}`);

  try {
    const response = await model.invoke([
      new SystemMessage(CONFIRMATION_SYSTEM_PROMPT),
      new HumanMessage(sections.join('\n\n---\n\n')),
    ]);
    const text = textOf(response).trim();
    if (text) {
      observability?.setLLMCall('confirmation-reply', {
        userMessage,
        actionCount: interrupt.actionRequests.length,
        readToolCount: readContext.toolResults.length,
        responseContent: text,
      });
      return text;
    }
  } catch (err: unknown) {
    observability?.setLLMCall('confirmation-reply', {
      userMessage,
      error: err instanceof Error ? err.message : String(err),
      fallbackUsed: true,
    });
  }

  return fallback;
}
