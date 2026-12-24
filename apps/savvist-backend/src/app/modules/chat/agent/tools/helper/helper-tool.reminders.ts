/* eslint-disable @typescript-eslint/no-explicit-any */
import { Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { RemindersService } from '../../../../reminders/reminders.service';
import { ObservabilityService } from '../../observability/observability.service';
import { JevClient } from '../../intent/classifiers/jev.client';
import { WriteResult } from './types';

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

export async function resolveReminderItemHelper(
  userId: Types.ObjectId,
  searchQuery: string,
  remindersService: RemindersService,
  jevClient?: JevClient,
  logger?: Logger,
): Promise<any | null> {
  if (!searchQuery || searchQuery.trim().length === 0 || !remindersService) {
    return null;
  }
  const all = await remindersService.findAll(userId, { status: 'all' } as any);
  if (!all || all.length === 0) {
    return null;
  }

  const trimmed = searchQuery.trim().toLowerCase();
  const exactId = all.find((item: any) => String(item._id) === searchQuery.trim());
  if (exactId) return exactId;

  const exactDesc = all.find((item: any) => item.description?.trim().toLowerCase() === trimmed);
  if (exactDesc) return exactDesc;

  if (jevClient) {
    try {
      const candidates = all.map((item: any) => ({ id: String(item._id), name: item.description }));
      const matchRes = await jevClient.resolveEntityMatch(searchQuery, candidates);
      if (matchRes.matched) {
        const found = all.find(
          (item: any) => String(item._id) === matchRes.matched?.id || item.description === matchRes.matched?.name,
        );
        if (found) return found;
      }
    } catch (err) {
      logger?.warn(`Failed Jev entity match for reminder "${searchQuery}": ${err}`);
    }
  }

  const sub = all.find(
    (item: any) =>
      item.description?.toLowerCase().includes(trimmed) ||
      item.counterparty?.toLowerCase().includes(trimmed),
  );
  return sub ?? null;
}

export async function createReminderHelper(
  userId: Types.ObjectId,
  params: {
    message?: string;
    description?: string;
    dueAt?: string;
    scheduledDate?: string;
    type?: 'payable' | 'receivable';
    amount?: number;
    counterparty?: string;
    note?: string;
  },
  remindersService: RemindersService,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (!remindersService) {
    const error = 'Reminders service is not available.';
    observability?.setToolCall('write-tool', { method: 'createReminder', userId: String(userId), params, error });
    return { error };
  }

  const description = params.message ?? params.description;
  const initialScheduledDate = params.dueAt ?? params.scheduledDate;

  if (!description || description.trim().length === 0) {
    const error = 'Reminder description/message cannot be empty.';
    observability?.setToolCall('write-tool', { method: 'createReminder', userId: String(userId), params, error });
    return { error };
  }
  if (!initialScheduledDate || !/^\d{4}-\d{2}-\d{2}$/.test(initialScheduledDate)) {
    const error = 'Valid scheduled due date in YYYY-MM-DD format is required.';
    observability?.setToolCall('write-tool', { method: 'createReminder', userId: String(userId), params, error });
    return { error };
  }

  try {
    const created = await remindersService.create(userId, {
      description: description.trim(),
      initialScheduledDate,
      type: params.type ?? 'payable',
      amount: params.amount ?? 0,
      counterparty: params.counterparty,
      initialNote: params.note,
    });

    const formattedAmount = `₱${(created.amount ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const message = `Successfully created ${created.type} reminder "${created.description}" (${formattedAmount}) due on ${initialScheduledDate}.`;
    const result: WriteResult = {
      success: true,
      message,
      records: [created],
      action: 'created',
    };
    observability?.setToolCall('write-tool', { method: 'createReminder', userId: String(userId), params, result });
    return result;
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to create reminder', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'createReminder', userId: String(userId), params, error: msg });
    return errorResult;
  }
}

export async function manageReminderHelper(
  userId: Types.ObjectId,
  params: {
    action: 'update' | 'reschedule' | 'payment' | 'note' | 'complete' | 'delete';
    id?: string;
    targetTitle?: string;
    title?: string;
    description?: string;
    amount?: number;
    counterparty?: string;
    type?: 'payable' | 'receivable';
    dueAt?: string;
    scheduledDate?: string;
    date?: string;
    note?: string;
    status?: 'pending' | 'done' | 'cancelled';
  },
  remindersService: RemindersService,
  jevClient?: JevClient,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  if (!remindersService) {
    const error = 'Reminders service is not available.';
    observability?.setToolCall('write-tool', { method: 'manageReminder', userId: String(userId), params, error });
    return { error };
  }

  const searchTarget = params.targetTitle ?? params.title ?? params.description;
  if (!params.id && !searchTarget) {
    const error = 'No target reminder specified (provide id or targetTitle).';
    observability?.setToolCall('write-tool', { method: 'manageReminder', userId: String(userId), params, error });
    return { error };
  }

  let reminder: any = null;
  if (params.id && Types.ObjectId.isValid(params.id)) {
    try {
      reminder = await remindersService.findOne(userId, new Types.ObjectId(params.id));
    } catch {
      // Fall back
    }
  }

  if (!reminder && searchTarget) {
    reminder = await resolveReminderItemHelper(userId, searchTarget, remindersService, jevClient, logger);
  }

  if (!reminder) {
    const error = `Reminder "${searchTarget || params.id}" not found.`;
    observability?.setToolCall('write-tool', { method: 'manageReminder', userId: String(userId), params, error });
    return { error };
  }

  const reminderId = reminder._id;

  try {
    let updated: any;
    let message = '';
    const act = params.action;

    if (act === 'delete') {
      await remindersService.remove(userId, reminderId);
      message = `Successfully deleted reminder "${reminder.description}".`;
      updated = reminder;
    } else if (act === 'complete') {
      const newStatus = params.status ?? 'done';
      updated = await remindersService.updateStatus(userId, reminderId, { status: newStatus });
      message = `Successfully marked reminder "${updated.description}" as ${newStatus}.`;
    } else if (act === 'reschedule') {
      const scheduledDate = params.dueAt ?? params.scheduledDate;
      if (!scheduledDate) {
        return { error: 'Scheduled date (dueAt) is required for reschedule action.' };
      }
      updated = await remindersService.reschedule(userId, reminderId, { scheduledDate, note: params.note });
      message = `Successfully rescheduled reminder "${updated.description}" to ${scheduledDate}.`;
    } else if (act === 'payment') {
      if (params.amount === undefined || params.amount <= 0) {
        return { error: 'Valid payment amount > 0 is required for payment action.' };
      }
      updated = await remindersService.addPartialPayment(userId, reminderId, { amount: params.amount, date: params.date });
      message = `Successfully recorded payment of ₱${params.amount.toLocaleString()} for reminder "${updated.description}".`;
    } else if (act === 'note') {
      if (!params.note || params.note.trim().length === 0) {
        return { error: 'Note text is required for note action.' };
      }
      updated = await remindersService.addNote(userId, reminderId, { text: params.note });
      message = `Successfully added note to reminder "${updated.description}".`;
    } else {
      updated = await remindersService.update(userId, reminderId, {
        description: params.title ?? params.description ?? params.targetTitle,
        counterparty: params.counterparty,
        type: params.type,
        amount: params.amount,
      });
      message = `Successfully updated reminder "${updated.description}".`;
    }

    const result: WriteResult = {
      success: true,
      message,
      records: [updated],
      action: act === 'delete' ? 'deleted' : 'updated',
    };
    observability?.setToolCall('write-tool', { method: 'manageReminder', userId: String(userId), params, result });
    return result;
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to manage reminder', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'manageReminder', userId: String(userId), params, error: msg });
    return errorResult;
  }
}
