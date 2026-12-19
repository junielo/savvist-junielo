/* eslint-disable @typescript-eslint/no-explicit-any */
import { Types } from 'mongoose';
import { DailyMetricsService } from '../../../../daily-metrics/daily-metrics.service';
import { DashboardService } from '../../../../dashboard/dashboard.service';
import { ObservabilityService } from '../../observability/observability.service';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function getDailyMetricsHelper(
  userId: Types.ObjectId,
  limit = 30,
  dailyMetricsService: DailyMetricsService,
  observability?: ObservabilityService,
) {
  const metrics = await dailyMetricsService.getTrend(userId, limit);
  const result = plain({ count: metrics.length, metrics });
  observability?.setToolCall('read-tool', { method: 'getDailyMetrics', userId: String(userId), limit, result });
  return result;
}

export async function getBalanceSeriesHelper(
  userId: Types.ObjectId,
  limit = 30,
  dashboardService: DashboardService,
  observability?: ObservabilityService,
) {
  const trend = await dashboardService.getTrend(userId, limit);
  const result = plain({ count: trend.length, trend });
  observability?.setToolCall('read-tool', { method: 'getBalanceSeries', userId: String(userId), limit, result });
  return result;
}

export async function getAllowanceHelper(
  userId: Types.ObjectId,
  date: string | undefined,
  dailyMetricsService: DailyMetricsService,
  observability?: ObservabilityService,
) {
  const allowanceResult = await dailyMetricsService.getTodaysAllowance(userId, date);
  const result = plain(allowanceResult);
  observability?.setToolCall('read-tool', { method: 'getAllowance', userId: String(userId), date, result });
  return result;
}
