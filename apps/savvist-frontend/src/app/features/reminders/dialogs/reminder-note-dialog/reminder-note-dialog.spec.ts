import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ReminderNoteDialog } from './reminder-note-dialog';
import { RemindersService } from '../../services/reminders.service';
import { ReminderModel } from '../../models/reminder.model';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';

describe('ReminderNoteDialog', () => {
  let component: ReminderNoteDialog;
  let fixture: ComponentFixture<ReminderNoteDialog>;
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
      imports: [ReminderNoteDialog],
      providers: [
        { provide: MatDialogRef, useValue: mockDialogRef },
        { provide: MAT_DIALOG_DATA, useValue: mockReminder },
        RemindersService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReminderNoteDialog);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize text control', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const textInput = compiled.querySelector('textarea[formControlName="text"]');
    expect(textInput).toBeTruthy();
  });

  it('should close dialog on close()', () => {
    component['close']();
    expect(mockDialogRef.close).toHaveBeenCalled();
  });
});
