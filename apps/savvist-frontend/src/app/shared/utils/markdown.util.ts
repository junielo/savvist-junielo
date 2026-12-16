import { marked } from 'marked';

marked.use({ gfm: true, breaks: true });

/**
 * Safety net: if the text has NO real newlines but contains the literal
 * two characters "\n", convert them. Never touch text that already has real newlines.
 */
export function normalizeNewlines(raw: string): string {
  if (!raw.includes('\n') && raw.includes('\\n')) {
    return raw.replace(/\\n/g, '\n');
  }
  return raw;
}

/**
 * Renders markdown text to HTML synchronously using GFM and line breaks.
 */
export function renderMarkdown(raw: string | null | undefined): string {
  return marked.parse(normalizeNewlines(raw ?? ''), { async: false });
}
