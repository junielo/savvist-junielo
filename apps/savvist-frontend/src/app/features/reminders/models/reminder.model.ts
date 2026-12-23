export interface PartialPaymentModel {
  id: string;
  amount: number;
  date: string | Date;
}

export interface ReminderNoteModel {
  id: string;
  text: string;
  createdAt: string | Date;
}

export interface ReminderModel {
  id: string;
  userId: string;
  description: string;
  counterparty: string | null;
  amount: number;
  type: 'payable' | 'receivable';
  status: 'pending' | 'done' | 'cancelled';
  scheduledDates: (string | Date)[];
  scheduledDate: string | Date;
  partialPayments: PartialPaymentModel[];
  notes: ReminderNoteModel[];
  completedAt: string | Date | null;
  paidTotal: number;
  remainingAmount: number;
  rescheduleCount: number;
  overdue: boolean;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface ReminderDto {
  _id: string;
  userId: string;
  description: string;
  counterparty?: string | null;
  amount: number;
  type: 'payable' | 'receivable';
  status: 'pending' | 'done' | 'cancelled';
  scheduledDates?: (string | Date)[];
  scheduledDate: string | Date;
  partialPayments?: { _id: string; amount: number; date: string | Date }[];
  notes?: { _id: string; text: string; createdAt: string | Date }[];
  completedAt?: string | Date | null;
  paidTotal?: number;
  remainingAmount?: number;
  rescheduleCount?: number;
  overdue?: boolean;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface CreateReminderDto {
  description: string;
  counterparty?: string | null;
  amount: number;
  type: 'payable' | 'receivable';
  initialScheduledDate: string | Date;
  initialNote?: string;
}

export interface UpdateReminderDto {
  description?: string;
  counterparty?: string | null;
  amount?: number;
  type?: 'payable' | 'receivable';
}

export interface FilterRemindersDto {
  type?: 'payable' | 'receivable';
  status?: 'pending' | 'done' | 'cancelled';
  dueOnOrBefore?: string | Date;
  search?: string;
  limit?: number;
}

export interface RescheduleReminderDto {
  scheduledDate: string | Date;
  note?: string;
}

export interface RecordPartialPaymentDto {
  amount: number;
  date: string | Date;
}

export interface AddReminderNoteDto {
  text: string;
}

export interface UpdateReminderStatusDto {
  status: 'pending' | 'done' | 'cancelled';
}

export const toReminderModel = (dto: ReminderDto): ReminderModel => ({
  id: dto._id,
  userId: dto.userId,
  description: dto.description,
  counterparty: dto.counterparty ?? null,
  amount: dto.amount,
  type: dto.type,
  status: dto.status,
  scheduledDates: dto.scheduledDates || [],
  scheduledDate: dto.scheduledDate,
  partialPayments: (dto.partialPayments || []).map((p) => ({
    id: p._id,
    amount: p.amount,
    date: p.date,
  })),
  notes: (dto.notes || []).map((n) => ({
    id: n._id,
    text: n.text,
    createdAt: n.createdAt,
  })),
  completedAt: dto.completedAt ?? null,
  paidTotal: dto.paidTotal ?? 0,
  remainingAmount: dto.remainingAmount ?? dto.amount,
  rescheduleCount: dto.rescheduleCount ?? Math.max(0, (dto.scheduledDates || []).length - 1),
  overdue: dto.overdue ?? false,
  createdAt: dto.createdAt,
  updatedAt: dto.updatedAt,
});
