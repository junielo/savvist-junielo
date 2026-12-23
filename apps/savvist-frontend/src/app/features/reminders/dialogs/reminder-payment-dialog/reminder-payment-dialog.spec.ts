import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ReminderPaymentDialog } from './reminder-payment-dialog';
import { RemindersService } from '../../services/reminders.service';
import { ReminderModel } from '../../models/reminder.model';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';

describe('ReminderPaymentDialog', () => {
  let component: ReminderPaymentDialog;
  let fixture: ComponentFixture<ReminderPaymentDialog>;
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
      imports: [ReminderPaymentDialog],
      providers: [
        { provide: MatDialogRef, useValue: mockDialogRef },
        { provide: MAT_DIALOG_DATA, useValue: mockReminder },
        RemindersService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReminderPaymentDialog);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize with remaining amount', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const amountInput = compiled.querySelector('input[formControlName="amount"]') as HTMLInputElement;
    expect(amountInput).toBeTruthy();
    expect(amountInput.value).toBe('100');
  });

  it('should close dialog on close()', () => {
    component['close']();
    expect(mockDialogRef.close).toHaveBeenCalled();
  });
});
