import type { ToolGroupName } from '../middleware/tool-groups';

export interface TurnMemory {
  key: string;
  value: string;
  category?: string | null;
  source?: 'explicit' | 'inferred';
}

export interface TurnContext {
  userId: string | null;
  displayName?: string;
  locale: string;
  timeZone: string;
  today: string;   // 'YYYY-MM-DD' in the user's time zone
  nowIso: string;  // UTC instant
  dueReminderCount?: number;
  user?: {
    baseSalary?: number;
    netIncome?: number;
  };
  selectedMemories?: TurnMemory[];
  /** Selected tool domain groups for this turn; `null` or `undefined` means fail-open (all tools). */
  selectedToolGroups?: ToolGroupName[] | null;
}

export interface UserProfile {
  locale?: string;
  timeZone?: string;
  displayName?: string;
  baseSalary?: number;
  netIncome?: number;
}

export interface UserContextProvider {
  getProfile(userId: string): Promise<UserProfile | null>;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** 'YYYY-MM-DD' for the instant, as seen in the given time zone. */
export function todayIn(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export interface ReminderCounter {
  countDue(userId: string, today: string): Promise<number>;
}