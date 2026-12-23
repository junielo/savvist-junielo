import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { RemindersService } from '../../services/reminders.service';
import { ReminderModel } from '../../models/reminder.model';
import { ApiError } from '../../../../core/http/api-error';

@Component({
  selector: 'app-reminder-payment-dialog',
  styleUrl: './reminder-payment-dialog.scss',
  templateUrl: './reminder-payment-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
  ],
})
export class ReminderPaymentDialog {
  private readonly dialogRef = inject(MatDialogRef<ReminderPaymentDialog>);
  private readonly remindersService = inject(RemindersService);
  protected readonly reminder = inject<ReminderModel>(MAT_DIALOG_DATA);

  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly todayString = new Date().toISOString().split('T')[0];

  protected readonly paymentForm = new FormGroup({
    amount: new FormControl<number | null>(this.reminder.remainingAmount, {
      validators: [Validators.required, Validators.min(0.01), Validators.max(this.reminder.remainingAmount)],
    }),
    date: new FormControl<string>(this.todayString, {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  protected close(): void {
    this.dialogRef.close();
  }

  protected async save(): Promise<void> {
    if (this.paymentForm.invalid) {
      this.paymentForm.markAllAsTouched();
      this.errorMessage.set('Please enter a valid amount up to the remaining balance.');
      return;
    }

    const amount = this.paymentForm.value.amount!;
    const date = this.paymentForm.value.date || this.todayString;

    if (amount > this.reminder.remainingAmount) {
      this.errorMessage.set('Payment amount cannot exceed remaining balance.');
      return;
    }

    this.isSaving.set(true);
    this.errorMessage.set(null);

    try {
      const result = await this.remindersService.addPartialPayment(this.reminder.id, amount, date);
      this.dialogRef.close(result);
    } catch (err: unknown) {
      const message = err instanceof ApiError ? err.messages.join(' ') : 'Failed to record payment.';
      this.errorMessage.set(message);
    } finally {
      this.isSaving.set(false);
    }
  }
}
