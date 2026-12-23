import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ReminderDialog } from './reminder-dialog';
import { RemindersService } from '../../services/reminders.service';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';

describe('ReminderDialog', () => {
  let component: ReminderDialog;
  let fixture: ComponentFixture<ReminderDialog>;
  let mockDialogRef: { close: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockDialogRef = { close: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [ReminderDialog],
      providers: [
        { provide: MatDialogRef, useValue: mockDialogRef },
        { provide: MAT_DIALOG_DATA, useValue: null },
        RemindersService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReminderDialog);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize form controls', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const descInput = compiled.querySelector('input[formControlName="description"]');
    const amountInput = compiled.querySelector('input[formControlName="amount"]');

    expect(descInput).toBeTruthy();
    expect(amountInput).toBeTruthy();
  });

  it('should close dialog on close()', () => {
    component['close']();
    expect(mockDialogRef.close).toHaveBeenCalled();
  });
});
