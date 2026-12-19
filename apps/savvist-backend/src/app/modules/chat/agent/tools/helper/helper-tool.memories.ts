/* eslint-disable @typescript-eslint/no-explicit-any */
import { Types } from 'mongoose';
import { ObservabilityService } from '../../observability/observability.service';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function listMemoriesHelper(
  userId: Types.ObjectId,
  args: { search?: string; limit?: number } | undefined,
  observability?: ObservabilityService,
) {
  const result = plain({ count: 0, memories: [] });
  observability?.setToolCall('read-tool', { method: 'listMemories', userId: String(userId), args, result });
  return result;
}
