/* eslint-disable @typescript-eslint/no-explicit-any */
import { Types } from 'mongoose';
import { RecordLogsService } from '../../../../record-logs/record-logs.service';
import { ObservabilityService } from '../../observability/observability.service';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function getRecordLogsHelper(
  userId: Types.ObjectId,
  query: { search?: string; limit?: number } | undefined,
  recordLogsService: RecordLogsService,
  observability?: ObservabilityService,
) {
  const logs = await recordLogsService.search(userId, query);

  const result = plain({
    count: logs.length,
    logs: logs.map((log) => ({
      name: log.name,
      action: log.action,
      amount: log.amount,
      date: log.date,
      source: log.sourceCollection,
    })),
  });
  observability?.setToolCall('read-tool', { method: 'getRecordLogs', userId: String(userId), query, result });
  return result;
}
