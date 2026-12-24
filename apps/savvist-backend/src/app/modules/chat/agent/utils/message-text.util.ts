import { HumanMessage, type BaseMessage } from '@langchain/core/messages';

/**
 * Flattens a message's content to plain text. Gemini can return an array of
 * content parts (text, thinking, ...) instead of a string, so a plain
 * `String(message.content)` would produce "[object Object]".
 */
export function textOf(message: Pick<BaseMessage, 'content'> | null | undefined): string {
  const content = message?.content;
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part) => {
      if (typeof part === 'string') return part;
      const p = part as { type?: string; text?: unknown };
      return p.type === 'text' || p.type === undefined ? String(p.text ?? '') : '';
    })
    .join('')
    .trim();
}

/** Text of the most recent human message, or '' when there is none. */
export function lastHumanText(messages: BaseMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (HumanMessage.isInstance(messages[i])) return textOf(messages[i]);
  }
  return '';
}
