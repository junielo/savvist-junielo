/* eslint-disable @typescript-eslint/no-explicit-any */
import { humanInTheLoopMiddleware } from 'langchain';
import type { TurnContext } from '../graph/turn-context';
import { translateToolName } from '../observability/tool-name-translator';
import { turnContextStateSchema } from './turn-context.middleware';
import { WRITE_TOOL_NAMES } from './write-tools';

const DEFAULT_LARGE_AMOUNT_MULTIPLE = 6;

function totalAmount(args: Record<string, any>): number {
  const direct = args['amount'] ?? args['value'];
  if (typeof direct === 'number') return direct;
  for (const key of ['items', 'expenses', 'entries']) {
    const list = args[key];
    if (Array.isArray(list)) {
      const sum = list.reduce((s: number, i: any) => s + (typeof i?.amount === 'number' ? i.amount : 0), 0);
      if (sum > 0) return sum;
    }
  }
  return 0;
}

const FIELD_LABELS: Record<string, string> = {
  accountName: 'Account',
  dayOfMonth: 'Day of month',
  targetName: 'Item',
  targetTitle: 'Reminder',
  newName: 'New name',
  contextName: 'Context',
  contextDescription: 'Context description',
  dueAt: 'Due date',
  baseSalary: 'Base salary',
  isUnemployed: 'Unemployed',
  confirmedReplace: 'Replace existing',
  sortOrder: 'Sort order',
  item1Name: 'First item',
  item2Name: 'Second item',
  forgetAll: 'Forget all',
};

function formatFieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase() : key;
}

function formatNumber(n: number): string {
  return Number.isFinite(n) ? n.toLocaleString('en-US') : String(n);
}

function formatObjectSummary(obj: Record<string, unknown>): string {
  const entries = Object.entries(obj).filter(
    ([, v]) => v !== undefined && v !== null && v !== '',
  );
  if (entries.length === 0) return '';

  // Common compact patterns: { accountName, amount } or { name, amount, ... } or { name, type }
  const accountName = typeof obj['accountName'] === 'string' ? obj['accountName'] : undefined;
  const name = typeof obj['name'] === 'string' ? obj['name'] : undefined;
  const amount = typeof obj['amount'] === 'number' ? obj['amount'] : undefined;
  const type = typeof obj['type'] === 'string' ? obj['type'] : undefined;

  if (accountName && amount !== undefined && entries.length === 2) {
    return `${accountName}: ${formatNumber(amount)}`;
  }
  if (name && type && entries.length === 2) {
    return `${name} (${type})`;
  }

  return entries
    .map(([k, v]) => {
      if (typeof v === 'number' && /amount|salary|price|balance/i.test(k)) {
        return `${formatFieldLabel(k)}: ${formatNumber(v)}`;
      }
      if (typeof v === 'boolean') {
        return `${formatFieldLabel(k)}: ${v ? 'Yes' : 'No'}`;
      }
      if (Array.isArray(v)) {
        return `${formatFieldLabel(k)}: ${v.map((el) => (typeof el === 'object' && el !== null ? formatObjectSummary(el as Record<string, unknown>) : String(el))).join(', ')}`;
      }
      if (typeof v === 'object' && v !== null) {
        return `${formatFieldLabel(k)}: ${formatObjectSummary(v as Record<string, unknown>)}`;
      }
      return `${formatFieldLabel(k)}: ${String(v)}`;
    })
    .join(', ');
}

function formatArgLines(args: Record<string, unknown>, indent = '  '): string[] {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null || v === '') continue;
    const label = formatFieldLabel(k);

    if (Array.isArray(v)) {
      if (v.length === 0) continue;
      const allPrimitives = v.every((item) => item === null || typeof item !== 'object');
      if (allPrimitives) {
        lines.push(`${indent}- ${label}: ${v.map(String).join(', ')}`);
      } else {
        lines.push(`${indent}- ${label}:`);
        for (const item of v) {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            const summary = formatObjectSummary(item as Record<string, unknown>);
            if (summary) lines.push(`${indent}  - ${summary}`);
          } else if (item !== undefined && item !== null && item !== '') {
            lines.push(`${indent}  - ${String(item)}`);
          }
        }
      }
    } else if (typeof v === 'object') {
      const nested = formatArgLines(v as Record<string, unknown>, `${indent}  `);
      if (nested.length > 0) {
        lines.push(`${indent}- ${label}:`);
        lines.push(...nested);
      }
    } else if (typeof v === 'boolean') {
      lines.push(`${indent}- ${label}: ${v ? 'Yes' : 'No'}`);
    } else {
      lines.push(`${indent}- ${label}: ${String(v)}`);
    }
  }
  return lines;
}

/**
 * The text the user sees when we ask them to approve a write (and the grounded
 * fallback/summary passed to the confirmation writer & classifier). Includes a
 * warning when the amount is unusually large compared with their income.
 */
export function describeWriteAction(
  toolCall: { name: string; args: Record<string, any> },
  turnContext?: TurnContext | null,
  largeAmountMultiple = DEFAULT_LARGE_AMOUNT_MULTIPLE,
): string {
  const args = toolCall.args ?? {};
  const lines = formatArgLines(args);
  const parts = [`**${translateToolName(toolCall.name)}**`, ...lines];

  const netIncome = turnContext?.user?.netIncome ?? turnContext?.user?.baseSalary ?? 0;
  const amount = totalAmount(args);
  if (netIncome > 0 && amount > largeAmountMultiple * netIncome) {
    parts.push(
      `⚠️ Unusually large amount (${formatNumber(amount)} is more than ${largeAmountMultiple}x your monthly income).`,
    );
  }
  return parts.join('\n');
}

/**
 * Real human-in-the-loop: the run pauses (LangGraph `interrupt`) before any
 * write tool runs, and only continues once the caller resumes it with a
 * decision. Requires a checkpointer and a thread_id.
 */
export function writeApprovalMiddleware(options: { largeAmountMultiple?: number } = {}) {
  const interruptOn = Object.fromEntries(
    WRITE_TOOL_NAMES.map((name) => [
      name,
      {
        allowedDecisions: ['approve', 'reject'] as ('approve' | 'reject')[],
        description: (toolCall: any, state: any) =>
          describeWriteAction(toolCall, state?.turnContext, options.largeAmountMultiple),
      },
    ]),
  );
  const middleware = humanInTheLoopMiddleware({ interruptOn });
  // Subscribe to turnContext so `description(toolCall, state)` receives user income for large-amount warnings.
  return { ...middleware, stateSchema: turnContextStateSchema };
}
