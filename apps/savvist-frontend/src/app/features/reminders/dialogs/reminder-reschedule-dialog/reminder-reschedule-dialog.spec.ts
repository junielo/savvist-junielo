import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ReminderRescheduleDialog } from './reminder-reschedule-dialog';
import { RemindersService } from '../../services/reminders.service';
import { ReminderModel } from '../../models/reminder.model';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';

describe('ReminderRescheduleDialog', () => {
  let component: ReminderRescheduleDialog;
  let fixture: ComponentFixture<ReminderRescheduleDialog>;
  let mockDialogRef: { close: ReturnType<typeof vi.fn> };
  const mockReminder: ReminderModel = {
    id: 'rem-1',
    userId: 'user-1',
    description: 'Test loan',
    counterparty: 'Alice',
    amount: 100,
    type: 'receivable',
    status: 'pending',
    scheduledDates: [new Date()],
    scheduledDate: new Date(),
    partialPayments: [],
    notes: [],
    completedAt: null,
    paidTotal: 0,
    remainingAmount: 100,
    rescheduleCount: 0,
    overdue: false,
  };

  beforeEach(async () => {
    mockDialogRef = { close: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [ReminderRescheduleDialog],
      providers: [
        { provide: MatDialogRef, useValue: mockDialogRef },
        { provide: MAT_DIALOG_DATA, useValue: mockReminder },
        RemindersService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReminderRescheduleDialog);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize scheduledDate control', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const dateInput = compiled.querySelector('input[formControlName="scheduledDate"]');
    expect(dateInput).toBeTruthy();
  });

  it('should close dialog on close()', () => {
    component['close']();
    expect(mockDialogRef.close).toHaveBeenCalled();
  });
});
