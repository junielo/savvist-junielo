/* eslint-disable @typescript-eslint/no-explicit-any */
import { Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { AccountEntriesService } from '../../../../account-entries/account-entries.service';
import { ObservabilityService } from '../../observability/observability.service';
import { CreateAccountEntryBatchParams, WriteResult } from './types';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function listAccountsHelper(
  userId: Types.ObjectId,
  includeArchived = false,
  accountEntriesService: AccountEntriesService,
  observability?: ObservabilityService,
) {
  const accounts = await accountEntriesService.findAll(userId, { includeArchived });
  const result = plain({
    count: accounts.length,
    accounts: accounts.map((acc: any) => ({
      id: String(acc._id),
      name: acc.name,
      type: acc.type,
      archivedAt: acc.archivedAt ?? null,
      sortOrder: acc.sortOrder ?? null,
    })),
  });
  observability?.setToolCall('read-tool', { method: 'listAccounts', userId: String(userId), includeArchived, result });
  return result;
}

export async function createAccountEntryHelper(
  userId: Types.ObjectId,
  params: { name: string; type: string; sortOrder?: number },
  accountEntriesService: AccountEntriesService,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  try {
    const created = await accountEntriesService.create(userId, {
      name: params.name,
      type: params.type as any,
      sortOrder: params.sortOrder,
    });
    const message = `Account "${created.name}" created successfully.`;
    const result: WriteResult = {
      success: true,
      message,
      records: [created],
      action: 'created',
    };
    observability?.setToolCall('write-tool', { method: 'createAccountEntry', userId: String(userId), params, result });
    return result;
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to create account entry', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'createAccountEntry', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function createAccountEntryBatchHelper(
  userId: Types.ObjectId,
  params: CreateAccountEntryBatchParams,
  accountEntriesService: AccountEntriesService,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  const rawItems: any[] =
    params.entries && params.entries.length > 0
      ? params.entries
      : params.name && params.type
        ? [{ name: params.name, type: params.type, sortOrder: params.sortOrder }]
        : [];

  if (rawItems.length === 0) {
    const error = 'No account entry items specified to create.';
    observability?.setToolCall('write-tool', { method: 'createAccountEntryBatch', userId: String(userId), params, error });
    return { error };
  }

  try {
    const created: any[] = [];
    for (const item of rawItems) {
      const res = await accountEntriesService.create(userId, {
        name: item.name,
        type: item.type,
        sortOrder: item.sortOrder,
      });
      created.push(res);
    }

    let message: string;
    if (created.length === 1) {
      message = `Account "${created[0].name}" created successfully.`;
    } else {
      const lines = created.map((acc) => `- ${acc.name} (${acc.type})`);
      message = `Successfully created ${created.length} account entries:\n${lines.join('\n')}`;
    }

    const result: WriteResult = {
      success: true,
      message,
      records: created,
      action: 'created',
    };
    observability?.setToolCall('write-tool', { method: 'createAccountEntryBatch', userId: String(userId), params, result });
    return result;
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to create account entry batch', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'createAccountEntryBatch', userId: String(userId), params, error: msg });
    return errorResult;
  }
}
