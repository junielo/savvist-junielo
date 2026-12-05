/* eslint-disable @typescript-eslint/no-explicit-any */
import { Types } from 'mongoose';
import { AgentStateType } from '../agent.state';
import { ObservabilityService } from '../../observability/observability.service';
import { WriteTool } from '../../tools/write.tool';
import type { PendingAction } from '../pending-action.schema';

export interface ExecuteWriteDeps {
  writeTool?: WriteTool;
  observability?: ObservabilityService;
}

const dispatchMap: Record<string, (wt: WriteTool, userId: Types.ObjectId, args: any, confirmedReplace: boolean) => Promise<any>> = {
  update_salary: (wt, uid, args) => wt.updateSalary(uid, {
    baseSalary: args.baseSalary !== undefined ? Number(args.baseSalary) : undefined,
    isUnemployed: args.isUnemployed,
  }),
  update_base_salary: (wt, uid, args) => wt.updateSalary(uid, {
    baseSalary: args.baseSalary !== undefined ? Number(args.baseSalary) : undefined,
    isUnemployed: args.isUnemployed,
  }),
  mark_expenses_paid: (wt, uid, args) => wt.markExpensesPaid(uid, { items: args.items }),
  update_expense: (wt, uid, args) => wt.updateExpense(uid, {
    id: args.id,
    targetName: args.targetName,
    previousName: args.previousName,
    previousAmount: args.previousAmount,
    previousDayOfMonth: args.previousDayOfMonth,
    previousMonths: args.previousMonths,
    newName: args.newName,
    amount: args.amount != null ? Number(args.amount) : undefined,
    dayOfMonth: args.dayOfMonth != null ? Number(args.dayOfMonth) : undefined,
    months: args.months && args.months.length > 0 ? args.months : undefined,
  }),
  create_expense: (wt, uid, args) => wt.createExpense(uid, {
    expenses: args.expenses,
    name: args.name,
    amount: args.amount !== undefined ? Number(args.amount) : undefined,
    dayOfMonth: args.dayOfMonth !== undefined ? Number(args.dayOfMonth) : undefined,
    months: args.months,
  }),
  create_wishlist: (wt, uid, args) => wt.createWishlist(uid, {
    items: args.items ?? args.wishlistItems,
    name: args.name,
    amount: args.amount !== undefined ? Number(args.amount) : undefined,
    priority: args.priority,
  }),
  create_wishlist_batch: (wt, uid, args) => wt.createWishlistBatch(uid, {
    contextName: args.contextName,
    contextDescription: args.contextDescription,
    items: args.items,
  }),
  manage_wishlist_batch: (wt, uid, args) => wt.createWishlistBatch(uid, {
    contextName: args.contextName,
    contextDescription: args.contextDescription,
    items: args.items,
  }),
  update_wishlist: (wt, uid, args) => wt.updateWishlist(uid, {
    id: args.id,
    targetName: args.targetName,
    previousName: args.previousName,
    previousAmount: args.previousAmount,
    previousPriority: args.previousPriority,
    newName: args.newName,
    amount: args.amount != null ? Number(args.amount) : undefined,
    priority: args.priority,
    status: args.status,
    action: args.action,
  }),
  purchase_wishlist: (wt, uid, args) => wt.updateWishlist(uid, args),
  delete_wishlist: (wt, uid, args) => wt.updateWishlist(uid, args),
  swap_wishlist_priority: (wt, uid, args) => wt.swapWishlistPriority(uid, {
    item1Name: args.item1Name,
    item2Name: args.item2Name,
  }),
  create_account_entry: (wt, uid, args) => wt.createAccountEntry(uid, {
    name: args.name,
    type: args.type,
    sortOrder: args.sortOrder,
  }),
  update_balance: (wt, uid, args, confirmedReplace) => wt.updateBalance(uid, {
    accountName: args.accountName,
    amount: args.amount !== undefined ? Number(args.amount) : undefined,
    entries: args.entries,
    date: args.date,
    confirmedReplace,
  }),
};

export function executeWriteNodeFactory(deps: ExecuteWriteDeps = {}) {
  return async function executeWriteNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
    deps.observability?.SetExecutedNode('execute-write');

    const userIdStr = state.context?.userId;
    if (!userIdStr) {
      throw new Error('User ID missing in state context');
    }
    const userId = new Types.ObjectId(userIdStr);

    const pending = state.pending_action as PendingAction | null;
    if (!pending || !pending.args) {
      return {
        writeResult: { success: false, error: 'No valid action to execute.' },
        pending_action: null,
      };
    }

    if (!deps.writeTool) {
      return {
        writeResult: { success: false, error: 'WriteTool is not available.' },
        pending_action: null,
      };
    }

    const toolKey = pending.tool ?? pending.intent ?? 'update_balance';
    const handler = dispatchMap[toolKey] ?? dispatchMap['update_balance'];

    const args = pending.args;
    const confirmedReplace = pending.confirmedReplace ?? false;

    const result = await handler(deps.writeTool, userId, args, confirmedReplace);

    // Check if a 409 conflict was detected
    if (result && typeof result === 'object' && 'conflict' in result && result.conflict) {
      return {
        pending_action: {
          ...pending,
          conflict: result.conflicts ?? {
            existingBalance: result.existingBalance,
            proposedBalance: result.proposedBalance,
            accountName: result.accountName,
            day: result.day,
          },
        },
      };
    }

    if (result && typeof result === 'object' && 'error' in result && result.error) {
      return {
        writeResult: { success: false, error: result.error },
        pending_action: null,
        awaiting_clarification: null,
      };
    }

    return {
      writeResult: {
        success: true,
        message: result && typeof result === 'object' && 'message' in result ? result.message : 'Action executed successfully.',
        record: result && typeof result === 'object' && 'records' in result ? result.records : null,
      },
      pending_action: null,
      awaiting_clarification: null,
    };
  };
}

export const executeWriteNode = executeWriteNodeFactory();
