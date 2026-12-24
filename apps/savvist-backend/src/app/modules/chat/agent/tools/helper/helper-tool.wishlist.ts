/* eslint-disable @typescript-eslint/no-explicit-any */
import { Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { WishlistService } from '../../../../wishlist/wishlist.service';
import { UsersService } from '../../../../users/users.service';
import { ObservabilityService } from '../../observability/observability.service';
import { JevClient } from '../../intent/classifiers/jev.client';
import { applyQuery, Row } from '../../../../wishlist/wishlist-query';
import type { WishlistItem } from '../../../../wishlist/schemas/wishlist.schema';
import {
  CreateWishlistParams,
  CreateWishlistItem,
  UpdateWishlistParams,
  SwapWishlistPriorityParams,
  WriteResult,
  normalizeWishlistPriority,
} from './types';

const MAX_ITEMS = 10;
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);

export async function queryWishlistHelper(
  userId: Types.ObjectId,
  args: any,
  wishlistService: WishlistService,
  usersService: UsersService,
  observability?: ObservabilityService,
) {
  const [items, contexts, user] = await Promise.all([
    wishlistService.findAll(userId),
    wishlistService.findAllContexts ? wishlistService.findAllContexts(userId).catch(() => []) : Promise.resolve([]),
    usersService.findById(userId).catch(() => null),
  ]);

  const tz = user?.timeZone ? user.timeZone : 'Asia/Manila';
  const today = new Date().toISOString().slice(0, 10);

  const queryArgs: any = { ...(args ?? {}) };
  const filters = Array.isArray(queryArgs.filters) ? [...queryArgs.filters] : [];

  if (queryArgs.searchName) {
    filters.push({ field: 'name', op: 'contains', value: queryArgs.searchName });
    delete queryArgs.searchName;
  }

  if (queryArgs.contextName && !queryArgs.contextId) {
    const matchCtx = contexts.find(
      (c: any) => c.name?.toLowerCase() === queryArgs.contextName.trim().toLowerCase(),
    );
    if (matchCtx) {
      queryArgs.contextId = String((matchCtx as any)._id);
    }
    delete queryArgs.contextName;
  }

  if (queryArgs.contextId) {
    filters.push({ field: 'contextId', op: 'eq', value: queryArgs.contextId });
    delete queryArgs.contextId;
  }

  if (queryArgs.unitPriceMin !== undefined && queryArgs.unitPriceMax !== undefined) {
    filters.push({ field: 'amount', op: 'between', value: queryArgs.unitPriceMin, valueTo: queryArgs.unitPriceMax });
  } else if (queryArgs.unitPriceMin !== undefined) {
    filters.push({ field: 'amount', op: 'gte', value: queryArgs.unitPriceMin });
  } else if (queryArgs.unitPriceMax !== undefined) {
    filters.push({ field: 'amount', op: 'lte', value: queryArgs.unitPriceMax });
  }
  delete queryArgs.unitPriceMin;
  delete queryArgs.unitPriceMax;

  if (queryArgs.includePurchased) {
    if (!filters.some((f: any) => f.field === 'status')) {
      filters.push({ field: 'status', op: 'in', values: ['pending', 'purchased'] });
    }
    delete queryArgs.includePurchased;
  }

  if (filters.length > 0) {
    queryArgs.filters = filters;
  }

  const rows: Row[] = items.map((i: any) => ({
    id: String(i._id),
    contextId: i.contextId ? String(i.contextId) : null,
    name: i.name,
    description: i.description ?? null,
    amount: i.amount,
    priority: i.priority ?? 'normal',
    status: i.status ?? (i.purchasedAt ? 'purchased' : 'pending'),
    createdAt: i.createdAt ? new Date(i.createdAt).toISOString().split('T')[0] : null,
    purchasedAt: i.purchasedAt ? new Date(i.purchasedAt).toISOString().split('T')[0] : null,
  }));

  const { rows: matched, appliedFilters, aggregateResult } = applyQuery(rows, queryArgs, { today, tz });
  const limit = queryArgs.limit ?? MAX_ITEMS;

  const result = plain({
    found: matched.length > 0,
    appliedFilters,
    totalMatched: matched.length,
    returned: Math.min(matched.length, limit),
    truncated: matched.length > limit,
    count: matched.length,
    sum: sum(matched),
    pendingTotal: sum(rows.filter((r) => r.status === 'pending')),
    items: matched.slice(0, limit),
    aggregate: aggregateResult ?? null,
  });

  observability?.setToolCall('read-tool', { method: 'queryWishlist', userId: String(userId), args, result });
  return result;
}

export async function resolveWishlistItemHelper(
  userId: Types.ObjectId,
  searchName: string,
  wishlistService?: WishlistService,
  jevClient?: JevClient,
  logger?: Logger,
): Promise<WishlistItem | null> {
  if (!searchName || searchName.trim().length === 0 || !wishlistService) {
    return null;
  }
  const all = await wishlistService.findAll(userId);
  if (!all || all.length === 0) {
    return null;
  }

  const trimmed = searchName.trim().toLowerCase();
  const exact = all.find((item) => item.name.trim().toLowerCase() === trimmed);
  if (exact) {
    return exact;
  }

  if (jevClient) {
    try {
      const candidates = all.map((item) => ({ id: String((item as any)._id), name: item.name }));
      const matchRes = await jevClient.resolveEntityMatch(searchName, candidates);
      if (matchRes.matched) {
        const found = all.find(
          (item) => String((item as any)._id) === matchRes.matched?.id || item.name === matchRes.matched?.name,
        );
        if (found) {
          return found;
        }
      }
    } catch (err) {
      logger?.warn(`Failed Jev entity match for wishlist item "${searchName}": ${err}`);
    }
  }

  const sub =
    all.find((item) => item.name.toLowerCase().includes(trimmed)) ??
    all.find((item) => trimmed.includes(item.name.toLowerCase()));

  return sub ?? null;
}

export async function createWishlistHelper(
  userId: Types.ObjectId,
  params: {
    contextName?: string;
    contextDescription?: string;
    items?: CreateWishlistItem[];
    name?: string;
    amount?: number;
    priority?: string;
    description?: string;
  },
  wishlistService?: WishlistService,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (!wishlistService) {
    const error = 'Wishlist service is not available.';
    observability?.setToolCall('write-tool', { method: 'createWishlist', userId: String(userId), params, error });
    return { error };
  }

  if (params.contextName && params.contextName.trim().length > 0) {
    const rawItems: CreateWishlistItem[] =
      params.items && params.items.length > 0
        ? params.items
        : params.name && params.amount !== undefined
          ? [{ name: params.name, amount: params.amount, priority: params.priority, description: params.description }]
          : [];

    if (rawItems.length === 0) {
      const error = 'No items specified to create in wishlist context.';
      observability?.setToolCall('write-tool', { method: 'createWishlist', userId: String(userId), params, error });
      return { error };
    }

    try {
      const res = await wishlistService.createBatch(userId, {
        contextName: params.contextName,
        contextDescription: params.contextDescription,
        items: rawItems.map((item) => ({
          name: item.name,
          amount: item.amount,
          priority: normalizeWishlistPriority(item.priority),
          description: item.description,
        })),
      });

      const lines = res.items.map((item) => {
        const formattedAmount = `₱${item.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        return `- ${item.name}: ${formattedAmount} (${item.priority} priority)`;
      });
      const message = `Successfully created context "${res.context.name}" and added ${res.items.length} items to your wishlist:\n${lines.join('\n')}`;

      const result: WriteResult = {
        success: true,
        message,
        records: res.items,
        action: 'created',
      };
      observability?.setToolCall('write-tool', { method: 'createWishlist', userId: String(userId), params, result });
      return result;
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      logger?.error('Failed to create wishlist batch', msg);
      const errorResult: WriteResult = { error: msg };
      observability?.setToolCall('write-tool', { method: 'createWishlist', userId: String(userId), params, error: msg });
      return errorResult;
    }
  }

  const rawItems: CreateWishlistItem[] =
    params.items && params.items.length > 0
      ? params.items
      : params.name && params.amount !== undefined
        ? [{ name: params.name, amount: params.amount, priority: params.priority, description: params.description }]
        : [];

  if (rawItems.length === 0) {
    const error = 'No wishlist items specified to add.';
    observability?.setToolCall('write-tool', { method: 'createWishlist', userId: String(userId), params, error });
    return { error };
  }

  for (const item of rawItems) {
    if (!item.name || item.name.trim().length === 0) {
      const error = 'Wishlist item name cannot be empty.';
      observability?.setToolCall('write-tool', { method: 'createWishlist', userId: String(userId), params, error });
      return { error };
    }
    if (item.amount === undefined || item.amount <= 0) {
      const error = `Wishlist item amount for "${item.name}" must be greater than 0.`;
      observability?.setToolCall('write-tool', { method: 'createWishlist', userId: String(userId), params, error });
      return { error };
    }
  }

  try {
    const created: WishlistItem[] = [];
    for (const item of rawItems) {
      const priority = normalizeWishlistPriority(item.priority);
      const dto = {
        name: item.name.trim(),
        amount: item.amount,
        priority,
        description: item.description?.trim() || undefined,
      };
      const res = await wishlistService.create(userId, dto);
      created.push(res);
    }

    let message: string;
    if (created.length === 1) {
      const item = created[0];
      const formattedAmount = `₱${item.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      message = `Successfully added wishlist item "${item.name}" for ${formattedAmount} (${item.priority} priority).`;
    } else {
      const lines = created.map((item) => {
        const formattedAmount = `₱${item.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        return `- ${item.name}: ${formattedAmount} (${item.priority} priority)`;
      });
      message = `Successfully added ${created.length} items to your wishlist:\n${lines.join('\n')}`;
    }

    const result: WriteResult = {
      success: true,
      message,
      records: created,
      action: 'created',
    };
    observability?.setToolCall('write-tool', { method: 'createWishlist', userId: String(userId), params, result });
    return result;
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to create wishlist item(s)', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'createWishlist', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function updateWishlistHelper(
  userId: Types.ObjectId,
  params: UpdateWishlistParams,
  wishlistService?: WishlistService,
  jevClient?: JevClient,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (!wishlistService) {
    const error = 'Wishlist service is not available.';
    observability?.setToolCall('write-tool', { method: 'updateWishlist', userId: String(userId), params, error });
    return { error };
  }

  if (!params.targetName && !params.id) {
    const error = 'No target wishlist item specified to update.';
    observability?.setToolCall('write-tool', { method: 'updateWishlist', userId: String(userId), params, error });
    return { error };
  }

  let targetItem: WishlistItem | null = null;
  if (params.id && Types.ObjectId.isValid(params.id)) {
    try {
      targetItem = await wishlistService.findOne(userId, new Types.ObjectId(params.id));
    } catch {
      // Fall back
    }
  }

  if (!targetItem && params.targetName) {
    targetItem = await resolveWishlistItemHelper(userId, params.targetName, wishlistService, jevClient, logger);
  }

  if (!targetItem) {
    const error = `Wishlist item "${params.targetName || params.id}" not found. Please specify an existing wishlist item.`;
    observability?.setToolCall('write-tool', { method: 'updateWishlist', userId: String(userId), params, error });
    return { error };
  }

  const itemId = (targetItem as any)._id as Types.ObjectId;

  if (params.action === 'delete') {
    return deleteWishlistHelper(userId, { id: itemId.toString() }, wishlistService, jevClient, observability, logger);
  }

  if (params.action === 'purchase' || params.status === 'purchased') {
    try {
      const purchased = await wishlistService.purchase(userId, itemId);
      const formattedAmount = `₱${purchased.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const message = `Successfully marked wishlist item "${purchased.name}" (${formattedAmount}) as purchased.`;
      const result: WriteResult = {
        success: true,
        message,
        records: [purchased],
        action: 'updated',
      };
      observability?.setToolCall('write-tool', { method: 'updateWishlist', userId: String(userId), params, result });
      return result;
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      logger?.error('Failed to purchase wishlist item', msg);
      const errorResult: WriteResult = { error: msg };
      observability?.setToolCall('write-tool', { method: 'updateWishlist', userId: String(userId), params, error: msg });
      return errorResult;
    }
  }

  if (params.amount !== undefined && params.amount !== null && params.amount <= 0) {
    const error = 'Wishlist item amount must be greater than 0.';
    observability?.setToolCall('write-tool', { method: 'updateWishlist', userId: String(userId), params, error });
    return { error };
  }
  if (params.newName !== undefined && params.newName !== null && params.newName.trim().length === 0) {
    const error = 'New wishlist item name cannot be empty.';
    observability?.setToolCall('write-tool', { method: 'updateWishlist', userId: String(userId), params, error });
    return { error };
  }

  try {
    const updateDto: { name?: string; amount?: number; priority?: string; status?: string } = {};
    if (params.newName && params.newName.trim().length > 0) updateDto.name = params.newName.trim();
    if (params.amount !== undefined && params.amount !== null) updateDto.amount = params.amount;
    if (params.priority !== undefined && params.priority !== null) {
      updateDto.priority = normalizeWishlistPriority(params.priority);
    }
    if (params.status && ['pending', 'purchased'].includes(params.status)) {
      updateDto.status = params.status;
    }

    const updated = await wishlistService.update(userId, itemId, updateDto);

    const prevName = params.previousName || targetItem.name;
    const prevAmount = params.previousAmount ?? targetItem.amount;
    const prevPriority = params.previousPriority ?? targetItem.priority;

    const changes: string[] = [];
    if (params.newName && params.newName !== prevName) {
      changes.push(`renamed to "${updated.name}"`);
    }
    if (params.amount !== undefined && params.amount !== null && params.amount !== prevAmount) {
      const prevFormatted = `₱${prevAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const newFormatted = `₱${updated.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      changes.push(`amount updated from ${prevFormatted} to ${newFormatted}`);
    }
    if (updateDto.priority && updateDto.priority !== prevPriority) {
      changes.push(`priority updated from "${prevPriority}" to "${updated.priority}"`);
    }

    const summary = changes.length > 0 ? changes.join(', ') : 'updated successfully';
    const formattedAmt = `₱${updated.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const message = `Successfully updated wishlist item "${updated.name}" (${summary}, current amount: ${formattedAmt}, priority: ${updated.priority}).`;

    const result: WriteResult = {
      success: true,
      message,
      records: [updated],
      action: 'updated',
    };
    observability?.setToolCall('write-tool', { method: 'updateWishlist', userId: String(userId), params, result });
    return result;
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to update wishlist item', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'updateWishlist', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function manageWishlistHelper(
  userId: Types.ObjectId,
  params: {
    action: 'update' | 'purchase' | 'undo_purchase' | 'swap' | 'delete';
    id?: string;
    targetName?: string;
    newName?: string;
    amount?: number;
    priority?: string;
    status?: 'pending' | 'purchased';
    undo?: boolean;
    item1Name?: string;
    item2Name?: string;
  },
  wishlistService?: WishlistService,
  jevClient?: JevClient,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (!wishlistService) {
    const error = 'Wishlist service is not available.';
    observability?.setToolCall('write-tool', { method: 'manageWishlist', userId: String(userId), params, error });
    return { error };
  }

  if (params.action === 'swap') {
    if (!params.item1Name || !params.item2Name) {
      const error = 'Provide both item1Name and item2Name for priority swap.';
      observability?.setToolCall('write-tool', { method: 'manageWishlist', userId: String(userId), params, error });
      return { error };
    }
    return swapWishlistPriorityHelper(
      userId,
      { item1Name: params.item1Name, item2Name: params.item2Name },
      wishlistService,
      jevClient,
      observability,
      logger,
    );
  }

  if (!params.targetName && !params.id) {
    const error = 'No target wishlist item specified.';
    observability?.setToolCall('write-tool', { method: 'manageWishlist', userId: String(userId), params, error });
    return { error };
  }

  let targetItem: WishlistItem | null = null;
  if (params.id && Types.ObjectId.isValid(params.id)) {
    try {
      targetItem = await wishlistService.findOne(userId, new Types.ObjectId(params.id));
    } catch {
      // Fall back
    }
  }

  if (!targetItem && params.targetName) {
    targetItem = await resolveWishlistItemHelper(userId, params.targetName, wishlistService, jevClient, logger);
  }

  if (!targetItem) {
    const error = `Wishlist item "${params.targetName || params.id}" not found. Please specify an existing wishlist item.`;
    observability?.setToolCall('write-tool', { method: 'manageWishlist', userId: String(userId), params, error });
    return { error };
  }

  const itemId = (targetItem as any)._id as Types.ObjectId;

  if (params.action === 'delete') {
    return deleteWishlistHelper(userId, { id: itemId.toString() }, wishlistService, jevClient, observability, logger);
  }

  if (params.action === 'purchase' || params.status === 'purchased') {
    try {
      const purchased = await wishlistService.purchase(userId, itemId);
      const formattedAmount = `₱${purchased.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const message = `Successfully marked wishlist item "${purchased.name}" (${formattedAmount}) as purchased.`;
      const result: WriteResult = { success: true, message, records: [purchased], action: 'updated' };
      observability?.setToolCall('write-tool', { method: 'manageWishlist', userId: String(userId), params, result });
      return result;
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      const errorResult: WriteResult = { error: msg };
      observability?.setToolCall('write-tool', { method: 'manageWishlist', userId: String(userId), params, error: msg });
      return errorResult;
    }
  }

  if (params.action === 'undo_purchase' || params.undo) {
    try {
      const unpurchased = await wishlistService.undoPurchase(userId, itemId);
      const formattedAmount = `₱${unpurchased.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const message = `Successfully marked wishlist item "${unpurchased.name}" (${formattedAmount}) as pending (undo purchase).`;
      const result: WriteResult = { success: true, message, records: [unpurchased], action: 'updated' };
      observability?.setToolCall('write-tool', { method: 'manageWishlist', userId: String(userId), params, result });
      return result;
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      const errorResult: WriteResult = { error: msg };
      observability?.setToolCall('write-tool', { method: 'manageWishlist', userId: String(userId), params, error: msg });
      return errorResult;
    }
  }

  return updateWishlistHelper(
    userId,
    {
      id: itemId.toString(),
      newName: params.newName,
      amount: params.amount,
      priority: params.priority,
      status: params.status,
    },
    wishlistService,
    jevClient,
    observability,
    logger,
  );
}

export async function swapWishlistPriorityHelper(
  userId: Types.ObjectId,
  params: SwapWishlistPriorityParams,
  wishlistService?: WishlistService,
  jevClient?: JevClient,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (!wishlistService) {
    const error = 'Wishlist service is not available.';
    observability?.setToolCall('write-tool', { method: 'swapWishlistPriority', userId: String(userId), params, error });
    return { error };
  }

  const item1 = await resolveWishlistItemHelper(userId, params.item1Name, wishlistService, jevClient, logger);
  if (!item1) {
    const error = `Wishlist item "${params.item1Name}" not found.`;
    observability?.setToolCall('write-tool', { method: 'swapWishlistPriority', userId: String(userId), params, error });
    return { error };
  }

  const item2 = await resolveWishlistItemHelper(userId, params.item2Name, wishlistService, jevClient, logger);
  if (!item2) {
    const error = `Wishlist item "${params.item2Name}" not found.`;
    observability?.setToolCall('write-tool', { method: 'swapWishlistPriority', userId: String(userId), params, error });
    return { error };
  }

  const item1Id = (item1 as any)._id as Types.ObjectId;
  const item2Id = (item2 as any)._id as Types.ObjectId;

  if (item1Id.toString() === item2Id.toString()) {
    const error = 'Cannot swap priority with the same item.';
    observability?.setToolCall('write-tool', { method: 'swapWishlistPriority', userId: String(userId), params, error });
    return { error };
  }

  const priority1 = item1.priority;
  const priority2 = item2.priority;

  if (priority1 === priority2) {
    const message = `Both "${item1.name}" and "${item2.name}" already have "${priority1}" priority. No swap needed.`;
    return { success: true, message, records: [item1, item2], action: 'updated' };
  }

  try {
    if (priority1 === 'priority') {
      await wishlistService.updateType(userId, item1Id, 'normal');
      await wishlistService.updateType(userId, item2Id, 'priority');
      await wishlistService.updateType(userId, item1Id, priority2);
    } else if (priority2 === 'priority') {
      await wishlistService.updateType(userId, item2Id, 'normal');
      await wishlistService.updateType(userId, item1Id, 'priority');
      await wishlistService.updateType(userId, item2Id, priority1);
    } else {
      await wishlistService.updateType(userId, item1Id, priority2);
      await wishlistService.updateType(userId, item2Id, priority1);
    }

    const updated1 = await wishlistService.findOne(userId, item1Id);
    const updated2 = await wishlistService.findOne(userId, item2Id);

    const message = `Successfully swapped priorities: "${updated1.name}" is now ${updated1.priority}, and "${updated2.name}" is now ${updated2.priority}.`;
    const result: WriteResult = {
      success: true,
      message,
      records: [updated1, updated2],
      action: 'updated',
    };
    observability?.setToolCall('write-tool', { method: 'swapWishlistPriority', userId: String(userId), params, result });
    return result;
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to swap wishlist priorities', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'swapWishlistPriority', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function deleteWishlistHelper(
  userId: Types.ObjectId,
  params: { id?: string; targetName?: string },
  wishlistService?: WishlistService,
  jevClient?: JevClient,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (!wishlistService) {
    const error = 'Wishlist service is not available.';
    observability?.setToolCall('write-tool', { method: 'deleteWishlist', userId: String(userId), params, error });
    return { error };
  }

  if (!params.targetName && !params.id) {
    const error = 'No target wishlist item specified to delete.';
    observability?.setToolCall('write-tool', { method: 'deleteWishlist', userId: String(userId), params, error });
    return { error };
  }

  let targetItem: WishlistItem | null = null;
  if (params.id && Types.ObjectId.isValid(params.id)) {
    try {
      targetItem = await wishlistService.findOne(userId, new Types.ObjectId(params.id));
    } catch {
      // Fall back
    }
  }

  if (!targetItem && params.targetName) {
    targetItem = await resolveWishlistItemHelper(userId, params.targetName, wishlistService, jevClient, logger);
  }

  if (!targetItem) {
    const error = `Wishlist item "${params.targetName || params.id}" not found. Please specify an existing wishlist item.`;
    observability?.setToolCall('write-tool', { method: 'deleteWishlist', userId: String(userId), params, error });
    return { error };
  }

  const itemId = (targetItem as any)._id as Types.ObjectId;

  try {
    await wishlistService.remove(userId, itemId);
    const message = `Successfully deleted wishlist item "${targetItem.name}".`;
    const result: WriteResult = {
      success: true,
      message,
      records: [targetItem],
      action: 'updated',
    };
    observability?.setToolCall('write-tool', { method: 'deleteWishlist', userId: String(userId), params, result });
    return result;
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to delete wishlist item', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'deleteWishlist', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function listWishlistContextsHelper(
  userId: Types.ObjectId,
  args: { searchName?: string; contextName?: string; includeSummary?: boolean; limit?: number } | undefined,
  wishlistService: WishlistService,
  observability?: ObservabilityService,
) {
  const [contexts, items] = await Promise.all([
    wishlistService.findAllContexts(userId).catch(() => []),
    wishlistService.findAll(userId).catch(() => []),
  ]);

  let targetContexts = contexts;
  if (args?.searchName) {
    const q = args.searchName.toLowerCase();
    targetContexts = targetContexts.filter(
      (c: any) =>
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.description && c.description.toLowerCase().includes(q)),
    );
  }
  if (args?.contextName) {
    const q = args.contextName.toLowerCase();
    targetContexts = targetContexts.filter((c: any) => c.name && c.name.toLowerCase().includes(q));
  }
  if (args?.limit && args.limit > 0) {
    targetContexts = targetContexts.slice(0, args.limit);
  }

  if (args?.includeSummary) {
    const summaries = targetContexts.map((ctx: any) => {
      const ctxId = String(ctx._id);
      const ctxItems = items.filter((item: any) => item.contextId && String(item.contextId) === ctxId);
      let pendingCount = 0;
      let purchasedCount = 0;
      let pendingTotal = 0;
      let purchasedTotal = 0;
      let stalePriceCount = 0;
      const now = new Date().getTime();

      for (const item of ctxItems) {
        const amount = (item.amount ?? 0) * (item.quantity ?? 1);
        const status = item.status ?? (item.purchasedAt ? 'purchased' : 'pending');
        if (status === 'purchased' || item.purchasedAt) {
          purchasedCount++;
          purchasedTotal += amount;
        } else {
          pendingCount++;
          pendingTotal += amount;
          const priceCheckedAt = item.priceCheckedAt ? new Date(item.priceCheckedAt).getTime() : null;
          if (!priceCheckedAt || now - priceCheckedAt > 7 * 24 * 60 * 60 * 1000) {
            stalePriceCount++;
          }
        }
      }

      return {
        id: ctxId,
        name: ctx.name,
        description: ctx.description ?? null,
        pendingCount,
        purchasedCount,
        pendingTotal: Math.round(pendingTotal * 100) / 100,
        purchasedTotal: Math.round(purchasedTotal * 100) / 100,
        stalePriceCount,
      };
    });

    const result = plain({ count: summaries.length, contexts: summaries });
    observability?.setToolCall('read-tool', { method: 'listWishlistContexts', userId: String(userId), args, result });
    return result;
  }

  const result = plain({ count: targetContexts.length, contexts: targetContexts });
  observability?.setToolCall('read-tool', { method: 'listWishlistContexts', userId: String(userId), args, result });
  return result;
}
