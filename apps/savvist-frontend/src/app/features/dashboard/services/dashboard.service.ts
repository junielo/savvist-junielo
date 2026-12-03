import { inject, Service } from '@angular/core';
import { HttpClient, HttpParams, httpResource } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

export interface DailyMetricDto {
  _id: string;
  userId: string;
  day: string;
  totalFund: number;
  actualCash: number;
  health: number;
  growth: number;
  createdAt?: string | Date;
  updatedAt?: Date;
}

export interface DailyMetricModel {
  id: string;
  userId: string;
  day: string;
  totalFund: number;
  actualCash: number;
  health: number;
  growth: number;
  createdAt?: string | Date;
  updatedAt?: Date;
}

export interface TodaysAllowanceResult {
  allowance: number;
  day: string;
}

export interface PendingPayableDto {
  _id: string;
  userId: string;
  name: string;
  amount: number;
  dayOfMonth: number;
  months?: number[];
  status: 'incoming' | 'past_due';
  dueDate: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface PendingPayableModel {
  id: string;
  userId: string;
  name: string;
  amount: number;
  dayOfMonth: number;
  months?: number[];
  status: 'incoming' | 'past_due';
  dueDate: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export const toDailyMetricModel = (dto: DailyMetricDto): DailyMetricModel => ({
  id: dto._id,
  userId: dto.userId,
  day: dto.day,
  totalFund: dto.totalFund,
  actualCash: dto.actualCash,
  health: dto.health,
  growth: dto.growth,
  createdAt: dto.createdAt,
  updatedAt: dto.updatedAt,
});

export const toPendingPayableModel = (dto: PendingPayableDto): PendingPayableModel => ({
  id: dto._id,
  userId: dto.userId,
  name: dto.name,
  amount: dto.amount,
  dayOfMonth: dto.dayOfMonth,
  months: dto.months,
  status: dto.status,
  dueDate: dto.dueDate,
  createdAt: dto.createdAt,
  updatedAt: dto.updatedAt,
});

@Service()
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  // Summary / Latest metric resource
  private readonly summaryResource = httpResource<DailyMetricModel | null>(
    () => (this.authService.isAuthenticated() ? '/api/dashboard/summary' : undefined),
    {
      defaultValue: null,
      parse: (raw) => (raw ? toDailyMetricModel(raw as DailyMetricDto) : null),
    },
  );

  // Trend resource (last 30 days)
  private readonly trendResource = httpResource<DailyMetricModel[]>(
    () => (this.authService.isAuthenticated() ? '/api/dashboard/trend' : undefined),
    {
      defaultValue: [],
      parse: (raw) => (raw as DailyMetricDto[]).map(toDailyMetricModel),
    },
  );

  // Allowance resource
  private readonly allowanceResource = httpResource<TodaysAllowanceResult | null>(
    () => (this.authService.isAuthenticated() ? '/api/daily-metrics/allowance' : undefined),
    {
      defaultValue: null,
    },
  );

  // Pending payables resource
  private readonly pendingPayablesResource = httpResource<PendingPayableModel[]>(
    () => (this.authService.isAuthenticated() ? '/api/expenses/pending-payables' : undefined),
    {
      defaultValue: [],
      parse: (raw) => (raw as PendingPayableDto[]).map(toPendingPayableModel),
    },
  );

  readonly summary = this.summaryResource.value;
  readonly isLoadingSummary = this.summaryResource.isLoading;
  readonly summaryError = this.summaryResource.error;

  readonly trend = this.trendResource.value;
  readonly isLoadingTrend = this.trendResource.isLoading;
  readonly trendError = this.trendResource.error;

  readonly todaysAllowance = this.allowanceResource.value;

  readonly pendingPayables = this.pendingPayablesResource.value;
  readonly isLoadingPendingPayables = this.pendingPayablesResource.isLoading;
  readonly pendingPayablesError = this.pendingPayablesResource.error;

  reload(): void {
    this.summaryResource.reload();
    this.trendResource.reload();
    this.allowanceResource.reload();
    this.pendingPayablesResource.reload();
  }

  async getTodaysAllowance(day?: string): Promise<TodaysAllowanceResult> {
    let params = new HttpParams();
    if (day) {
      params = params.set('day', day);
    }
    return firstValueFrom(
      this.http.get<TodaysAllowanceResult>('/api/daily-metrics/allowance', { params }),
    );
  }

  async getLatest(): Promise<DailyMetricModel | null> {
    const raw = await firstValueFrom(this.http.get<DailyMetricDto | null>('/api/dashboard/summary'));
    return raw ? toDailyMetricModel(raw) : null;
  }

  async getTrend(limit?: number): Promise<DailyMetricModel[]> {
    let params = new HttpParams();
    if (limit !== undefined) {
      params = params.set('limit', limit);
    }
    const raw = await firstValueFrom(this.http.get<DailyMetricDto[]>('/api/dashboard/trend', { params }));
    return raw.map(toDailyMetricModel);
  }

  async getPendingPayables(): Promise<PendingPayableModel[]> {
    const raw = await firstValueFrom(this.http.get<PendingPayableDto[]>('/api/expenses/pending-payables'));
    return raw.map(toPendingPayableModel);
  }

  async computeAndSaveForDay(day: string): Promise<DailyMetricModel> {
    const raw = await firstValueFrom(
      this.http.post<DailyMetricDto>('/api/daily-metrics/compute', { day }),
    );
    this.reload();
    return toDailyMetricModel(raw);
  }

  // Aliases mirroring DailyMetricsService & Dashboard endpoints
  async computeAndSave(day: string): Promise<DailyMetricModel> {
    return this.computeAndSaveForDay(day);
  }

  async getSummary(): Promise<DailyMetricModel | null> {
    return this.getLatest();
  }
}
