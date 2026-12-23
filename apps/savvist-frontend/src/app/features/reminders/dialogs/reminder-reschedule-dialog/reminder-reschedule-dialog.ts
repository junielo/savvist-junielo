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
  selector: 'app-reminder-reschedule-dialog',
  styleUrl: './reminder-reschedule-dialog.scss',
  templateUrl: './reminder-reschedule-dialog.html',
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
export class ReminderRescheduleDialog {
  private readonly dialogRef = inject(MatDialogRef<ReminderRescheduleDialog>);
  private readonly remindersService = inject(RemindersService);
  protected readonly reminder = inject<ReminderModel>(MAT_DIALOG_DATA);

  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly todayString = new Date().toISOString().split('T')[0];

  protected readonly rescheduleForm = new FormGroup({
    scheduledDate: new FormControl<string>(this.todayString, {
      nonNullable: true,
      validators: [Validators.required],
    }),
    note: new FormControl<string>('', {
      nonNullable: true,
    }),
  });

  protected close(): void {
    this.dialogRef.close();
  }

  protected async save(): Promise<void> {
    if (this.rescheduleForm.invalid) {
      this.rescheduleForm.markAllAsTouched();
      this.errorMessage.set('Please select a valid new scheduled date.');
      return;
    }

    const scheduledDate = this.rescheduleForm.value.scheduledDate!;
    const note = this.rescheduleForm.value.note?.trim() || undefined;

    if (new Date(scheduledDate).setHours(0, 0, 0, 0) < new Date(this.todayString).setHours(0, 0, 0, 0)) {
      this.errorMessage.set('New scheduled date cannot be in the past.');
      return;
    }

    this.isSaving.set(true);
    this.errorMessage.set(null);

    try {
      const result = await this.remindersService.reschedule(this.reminder.id, scheduledDate, note);
      this.dialogRef.close(result);
    } catch (err: unknown) {
      const message = err instanceof ApiError ? err.messages.join(' ') : 'Failed to reschedule reminder.';
      this.errorMessage.set(message);
    } finally {
      this.isSaving.set(false);
    }
  }
}
