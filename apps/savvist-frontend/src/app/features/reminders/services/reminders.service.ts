import { inject, Service, computed } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  ReminderModel,
  ReminderDto,
  CreateReminderDto,
  UpdateReminderDto,
  FilterRemindersDto,
  RescheduleReminderDto,
  RecordPartialPaymentDto,
  AddReminderNoteDto,
  UpdateReminderStatusDto,
  toReminderModel,
} from '../models/reminder.model';
import { AuthService } from '../../../core/services/auth.service';

@Service()
export class RemindersService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  private readonly resource = httpResource<ReminderModel[]>(
    () => (this.authService.isAuthenticated() ? '/api/reminders' : undefined),
    {
      defaultValue: [],
      parse: (raw) => (raw as ReminderDto[]).map(toReminderModel),
    },
  );

  readonly reminders = this.resource.value;
  readonly isLoading = this.resource.isLoading;
  readonly error = this.resource.error;

  readonly payables = computed(() =>
    this.reminders().filter((r) => r.type === 'payable'),
  );

  readonly receivables = computed(() =>
    this.reminders().filter((r) => r.type === 'receivable'),
  );

  reload(): void {
    this.resource.reload();
  }

  async findAll(filter?: FilterRemindersDto): Promise<ReminderModel[]> {
    let url = '/api/reminders';
    const params: string[] = [];
    if (filter) {
      if (filter.type) params.push(`type=${encodeURIComponent(filter.type)}`);
      if (filter.status) params.push(`status=${encodeURIComponent(filter.status)}`);
      if (filter.dueOnOrBefore) params.push(`dueOnOrBefore=${encodeURIComponent(new Date(filter.dueOnOrBefore).toISOString())}`);
      if (filter.search) params.push(`search=${encodeURIComponent(filter.search)}`);
      if (filter.limit) params.push(`limit=${filter.limit}`);
    }
    if (params.length > 0) {
      url += `?${params.join('&')}`;
    }
    const raw = await firstValueFrom(this.http.get<ReminderDto[]>(url));
    return raw.map(toReminderModel);
  }

  async findOne(id: string): Promise<ReminderModel> {
    const raw = await firstValueFrom(this.http.get<ReminderDto>(`/api/reminders/${id}`));
    return toReminderModel(raw);
  }

  async create(dto: CreateReminderDto): Promise<ReminderModel> {
    const raw = await firstValueFrom(this.http.post<ReminderDto>('/api/reminders', dto));
    this.reload();
    return toReminderModel(raw);
  }

  async update(id: string, dto: UpdateReminderDto): Promise<ReminderModel> {
    const raw = await firstValueFrom(this.http.patch<ReminderDto>(`/api/reminders/${id}`, dto));
    this.reload();
    return toReminderModel(raw);
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/reminders/${id}`));
    this.reload();
  }

  async updateStatus(id: string, status: 'pending' | 'done' | 'cancelled'): Promise<ReminderModel> {
    const raw = await firstValueFrom(
      this.http.patch<ReminderDto>(`/api/reminders/${id}/status`, { status } as UpdateReminderStatusDto),
    );
    this.reload();
    return toReminderModel(raw);
  }

  async reschedule(id: string, scheduledDate: string | Date, note?: string): Promise<ReminderModel> {
    const raw = await firstValueFrom(
      this.http.post<ReminderDto>(`/api/reminders/${id}/reschedule`, { scheduledDate, note } as RescheduleReminderDto),
    );
    this.reload();
    return toReminderModel(raw);
  }

  async addPartialPayment(id: string, amount: number, date: string | Date): Promise<ReminderModel> {
    const raw = await firstValueFrom(
      this.http.post<ReminderDto>(`/api/reminders/${id}/payments`, { amount, date } as RecordPartialPaymentDto),
    );
    this.reload();
    return toReminderModel(raw);
  }

  async removePartialPayment(id: string, paymentId: string): Promise<ReminderModel> {
    const raw = await firstValueFrom(
      this.http.delete<ReminderDto>(`/api/reminders/${id}/payments/${paymentId}`),
    );
    this.reload();
    return toReminderModel(raw);
  }

  async addNote(id: string, text: string): Promise<ReminderModel> {
    const raw = await firstValueFrom(
      this.http.post<ReminderDto>(`/api/reminders/${id}/notes`, { text } as AddReminderNoteDto),
    );
    this.reload();
    return toReminderModel(raw);
  }

  async removeNote(id: string, noteId: string): Promise<ReminderModel> {
    const raw = await firstValueFrom(
      this.http.delete<ReminderDto>(`/api/reminders/${id}/notes/${noteId}`),
    );
    this.reload();
    return toReminderModel(raw);
  }

  // Aliases for compatibility / convenience
  async createReminder(dto: CreateReminderDto): Promise<ReminderModel> {
    return this.create(dto);
  }

  async updateReminder(id: string, dto: UpdateReminderDto): Promise<ReminderModel> {
    return this.update(id, dto);
  }

  async deleteReminder(id: string): Promise<void> {
    return this.remove(id);
  }
}
