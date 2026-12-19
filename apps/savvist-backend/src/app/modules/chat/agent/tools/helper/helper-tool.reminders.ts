/* eslint-disable @typescript-eslint/no-explicit-any */
import { Types } from 'mongoose';
import { ObservabilityService } from '../../observability/observability.service';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function listRemindersHelper(
  userId: Types.ObjectId,
  args: { status?: string; dueOnOrBefore?: string; search?: string; limit?: number } | undefined,
  observability?: ObservabilityService,
) {
  const result = plain({ count: 0, reminders: [] });
  observability?.setToolCall('read-tool', { method: 'listReminders', userId: String(userId), args, result });
  return result;
}
