/* eslint-disable @typescript-eslint/no-explicit-any */
import { Types } from 'mongoose';
import { RemindersService } from '../../../../reminders/reminders.service';
import { ObservabilityService } from '../../observability/observability.service';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function listRemindersHelper(
  userId: Types.ObjectId,
  args: { type?: 'payable' | 'receivable'; status?: string; dueOnOrBefore?: string; search?: string; limit?: number } | undefined,
  remindersService: RemindersService,
  observability?: ObservabilityService,
) {
  const reminders = remindersService ? await remindersService.findAll(userId, args as any) : [];
  const totalPayableRemaining = reminders
    .filter((r: any) => r.type === 'payable' && r.status === 'pending')
    .reduce((sum: number, r: any) => sum + (r.remainingAmount ?? 0), 0);
  const totalReceivableRemaining = reminders
    .filter((r: any) => r.type === 'receivable' && r.status === 'pending')
    .reduce((sum: number, r: any) => sum + (r.remainingAmount ?? 0), 0);

  const result = plain({
    count: reminders.length,
    reminders,
    totalPayableRemaining,
    totalReceivableRemaining,
  });
  observability?.setToolCall('read-tool', { method: 'listReminders', userId: String(userId), args, result });
  return result;
}
