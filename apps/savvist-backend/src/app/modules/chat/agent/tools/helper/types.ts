/* eslint-disable @typescript-eslint/no-explicit-any */
import { z } from 'zod';

export interface BalanceUpdateItem {
  accountName: string;
  amount: number;
}

export interface UpdateBalanceParams {
  accountName?: string;
  amount?: number;
  entries?: BalanceUpdateItem[];
  date?: string;
  confirmedReplace?: boolean;
}

export interface UpdateSalaryParams {
  baseSalary?: number;
  isUnemployed?: boolean;
}

export interface CreateExpenseItem {
  name: string;
  amount: number;
  dayOfMonth: number;
  months?: number[];
}

export interface UpdateExpenseParams {
  id?: string;
  targetName: string;
  previousName?: string;
  previousAmount?: number;
  previousDayOfMonth?: number;
  previousMonths?: number[];
  newName?: string;
  amount?: number;
  dayOfMonth?: number;
  months?: number[];
}

export interface CreateExpenseParams {
  expenses?: CreateExpenseItem[];
  name?: string;
  amount?: number;
  dayOfMonth?: number;
  months?: number[];
}

export interface CreateWishlistItem {
  name: string;
  amount: number;
  priority?: string;
  description?: string;
}

export interface CreateWishlistParams {
  items?: CreateWishlistItem[];
  name?: string;
  amount?: number;
  priority?: string;
  description?: string;
}

export interface UpdateWishlistParams {
  id?: string;
  targetName?: string;
  previousName?: string;
  previousAmount?: number;
  previousPriority?: string;
  newName?: string;
  amount?: number;
  priority?: string;
  status?: 'pending' | 'purchased';
  action?: 'update' | 'purchase' | 'delete';
}

export interface SwapWishlistPriorityParams {
  item1Name: string;
  item2Name: string;
}

export interface CreateAccountEntryItem {
  name: string;
  type: string;
  sortOrder?: number;
}

export interface CreateAccountEntryBatchParams {
  entries?: CreateAccountEntryItem[];
  name?: string;
  type?: string;
  sortOrder?: number;
}

export const MarkExpensePaidItemSchema = z.object({
  targetName: z.string().trim().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish().transform((v) => v ?? null),
});

export const MarkExpensePaidSchema = z.object({
  items: z.array(MarkExpensePaidItemSchema).min(1),
});

export interface MarkExpensePaidItem {
  targetName: string;
  date?: string | null;
}

export interface MarkExpensePaidParams {
  items: MarkExpensePaidItem[];
}

export function normalizeWishlistPriority(val?: string | null): string {
  if (!val) return 'normal';
  const lower = val.trim().toLowerCase();
  if (['asap', 'urgent', 'critical'].includes(lower)) return 'asap';
  if (['priority', 'top priority', 'first priority'].includes(lower)) return 'priority';
  if (['important', 'high', 'high priority'].includes(lower)) return 'important';
  if (['peripheral', 'low', 'lowest', 'low priority'].includes(lower)) return 'peripheral';
  if (['normal', 'medium', 'default'].includes(lower)) return 'normal';
  const valid = ['asap', 'priority', 'important', 'normal', 'peripheral'];
  return valid.includes(lower) ? lower : 'normal';
}

export interface ConflictItem {
  existingBalance: number;
  proposedBalance: number;
  accountName: string;
  day: string;
}

export type WriteResult =
  | { success: true; message: string; records: unknown[]; action: 'created' | 'updated' | 'deleted' | 'mixed' }
  | {
      conflict: true;
      conflicts: ConflictItem[];
      existingBalance: number;
      proposedBalance: number;
      accountName: string;
      day: string;
    }
  | { error: string };
