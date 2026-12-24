/* eslint-disable @typescript-eslint/no-explicit-any */
import { Types } from 'mongoose';
import { AgentMemoriesService } from '../../../../agent-memories/agent-memories.service';
import { ObservabilityService } from '../../observability/observability.service';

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
