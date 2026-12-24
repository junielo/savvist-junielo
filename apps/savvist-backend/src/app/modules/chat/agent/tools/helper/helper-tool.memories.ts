/* eslint-disable @typescript-eslint/no-explicit-any */
import { Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { AgentMemoriesService } from '../../../../agent-memories/agent-memories.service';
import { ObservabilityService } from '../../observability/observability.service';
import { WriteResult } from './types';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function listMemoriesHelper(
  userId: Types.ObjectId,
  args: { search?: string; limit?: number } | undefined,
  agentMemoriesService?: AgentMemoriesService,
  observability?: ObservabilityService,
) {
  let result: any;
  if (agentMemoriesService) {
    try {
      result = await agentMemoriesService.listMemories(userId, args);
    } catch (err: any) {
      result = { error: err?.message ?? String(err), count: 0, memories: [] };
    }
  } else {
    result = { count: 0, memories: [] };
  }
  const plainResult = plain(result);
  observability?.setToolCall('read-tool', { method: 'listMemories', userId: String(userId), args, result: plainResult });
  return plainResult;
}

export async function manageMemoryHelper(
  userId: Types.ObjectId,
  params: {
    action: 'save' | 'forget';
    content?: string;
    category?: string;
    key?: string;
    id?: string;
    text?: string;
    forgetAll?: boolean;
  },
  agentMemoriesService?: AgentMemoriesService,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (!agentMemoriesService) {
    const error = 'Agent memories service is not available.';
    observability?.setToolCall('write-tool', { method: 'manageMemory', userId: String(userId), params, error });
    return { error };
  }

  try {
    if (params.action === 'forget') {
      const res = await agentMemoriesService.deleteMemory(userId, {
        id: params.id,
        key: params.key,
        text: params.text,
        forgetAll: params.forgetAll ?? false,
      });
      if ((res as any).ambiguous) {
        return {
          success: true,
          message: (res as any).message,
          records: (res as any).matches,
          action: 'updated',
        };
      }
      const message = params.forgetAll ? 'Successfully forgot all saved memories.' : 'Successfully forgot memory.';
      const result: WriteResult = {
        success: true,
        message,
        records: (res as any).deleted ? [(res as any).deleted] : [],
        action: 'deleted',
      };
      observability?.setToolCall('write-tool', { method: 'manageMemory', userId: String(userId), params, result });
      return result;
    }

    const content = params.content;
    if (!content || content.trim().length === 0) {
      return { error: 'Memory content cannot be empty.' };
    }
    const created = await agentMemoriesService.createMemory(userId, {
      key: params.key,
      content,
      category: params.category,
    });
    const message = `Successfully saved memory note: "${created?.value}" (key: ${created?.key}).`;
    const result: WriteResult = {
      success: true,
      message,
      records: created ? [created] : [],
      action: 'created',
    };
    observability?.setToolCall('write-tool', { method: 'manageMemory', userId: String(userId), params, result });
    return result;
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to manage memory', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'manageMemory', userId: String(userId), params, error: msg });
    return errorResult;
  }
}
