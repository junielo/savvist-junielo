/* eslint-disable @typescript-eslint/no-explicit-any */
import { Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { UsersService } from '../../../../users/users.service';
import { ObservabilityService } from '../../observability/observability.service';
import { todayIn } from '../../graph/turn-context';
import { UpdateSalaryParams, WriteResult } from './types';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function getProfileHelper(
  userId: Types.ObjectId,
  usersService: UsersService,
  observability?: ObservabilityService,
) {
  const user = await usersService.findById(userId);
  const tz = user?.timeZone ? user.timeZone : 'Asia/Manila';
  const today = todayIn(tz, new Date());

  const result = plain({
    displayName: user.displayName,
    baseSalary: user.baseSalary,
    salaryDay1: user.salaryDay1,
    salaryDay2: user.salaryDay2,
    isUnemployed: user.isUnemployed,
    netIncome: (user as any).netIncome ?? user.baseSalary ?? 0,
    currency: (user as any).currency ?? 'PHP',
    timeZone: tz,
    today,
  });
  observability?.setToolCall('read-tool', { method: 'getProfile', userId: String(userId), result });
  return result;
}

export async function updateSalaryHelper(
  userId: Types.ObjectId,
  params: UpdateSalaryParams,
  usersService: UsersService,
  observability?: ObservabilityService,
  logger?: Logger,
): Promise<WriteResult> {
  const user = await usersService.findById(userId).catch(() => null);
  const isUnemployed = params.isUnemployed ?? user?.isUnemployed ?? false;
  const baseSalary = isUnemployed ? 0 : (params.baseSalary ?? user?.baseSalary ?? 0);

  try {
    const updated = await usersService.updateUser(userId, {
      baseSalary,
      isUnemployed,
    });

    let message: string;
    if (isUnemployed) {
      message = 'Successfully updated your status to unemployed (base salary set to ₱0.00).';
    } else {
      const formatted = `₱${baseSalary.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      message = `Successfully updated your base salary to ${formatted}.`;
    }

    const result: WriteResult = {
      success: true,
      message,
      records: [updated],
      action: 'updated',
    };
    observability?.setToolCall('write-tool', { method: 'updateSalary', userId: String(userId), params, result });
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger?.error('Failed to update base salary / employment status', msg);
    const errorResult: WriteResult = { error: msg };
    observability?.setToolCall('write-tool', { method: 'updateSalary', userId: String(userId), params, error: msg });
    return errorResult;
  }
}
