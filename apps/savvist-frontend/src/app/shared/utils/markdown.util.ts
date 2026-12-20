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

const MAX_UNSCROLLED_TABLE_ROWS = 15;

/**
 * Wraps rendered HTML tables in a horizontally scrollable container,
 * adding a vertical scroll class when the body row count exceeds 15.
 */
export function wrapTablesWithScroll(html: string): string {
  return html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tableHtml) => {
    const tbodyMatch = tableHtml.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i);
    const bodyRows = tbodyMatch ? (tbodyMatch[1].match(/<tr\b/gi)?.length ?? 0) : 0;
    const classes =
      bodyRows > MAX_UNSCROLLED_TABLE_ROWS ? 'table-scroll table-scroll--tall' : 'table-scroll';
    return `<div class="${classes}">${tableHtml}</div>`;
  });
}

/**
 * Renders markdown text to HTML synchronously using GFM and line breaks.
 */
export function renderMarkdown(raw: string | null | undefined): string {
  const parsed = marked.parse(normalizeNewlines(raw ?? ''), { async: false });
  return wrapTablesWithScroll(parsed);
}
