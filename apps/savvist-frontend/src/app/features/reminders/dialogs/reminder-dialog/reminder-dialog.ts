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
import { AriaSelect } from '../../../../shared/layout/aria-select/aria-select';
import { RemindersService } from '../../services/reminders.service';
import { ReminderModel } from '../../models/reminder.model';
import { ApiError } from '../../../../core/http/api-error';

export interface ReminderDialogData {
  reminder?: ReminderModel;
  initialType?: 'payable' | 'receivable';
}

@Component({
  selector: 'app-reminder-dialog',
  styleUrl: './reminder-dialog.scss',
  templateUrl: './reminder-dialog.html',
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
    AriaSelect,
  ],
})
export class ReminderDialog {
  private readonly dialogRef = inject(MatDialogRef<ReminderDialog>);
  private readonly remindersService = inject(RemindersService);
  private readonly data = inject<ReminderDialogData | null>(MAT_DIALOG_DATA, { optional: true });

  protected readonly isEdit = !!this.data?.reminder;
  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly typeOptions = ['payable', 'receivable'];
  protected readonly todayString = new Date().toISOString().split('T')[0];

  protected readonly reminderForm = new FormGroup({
    type: new FormControl<'payable' | 'receivable'>(
      this.data?.reminder?.type ?? this.data?.initialType ?? 'payable',
      { nonNullable: true, validators: [Validators.required] },
    ),
    description: new FormControl<string>(this.data?.reminder?.description ?? '', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    counterparty: new FormControl<string>(this.data?.reminder?.counterparty ?? '', {
      nonNullable: true,
    }),
    amount: new FormControl<number | null>(this.data?.reminder?.amount ?? null, {
      validators: [Validators.required, Validators.min(0.01)],
    }),
    initialScheduledDate: new FormControl<string>(this.todayString, {
      nonNullable: true,
      validators: this.isEdit ? [] : [Validators.required],
    }),
    initialNote: new FormControl<string>('', {
      nonNullable: true,
    }),
  });

  protected onTypeChange(val: string): void {
    if (val === 'payable' || val === 'receivable') {
      this.reminderForm.controls.type.setValue(val);
    }
  }

  protected close(): void {
    this.dialogRef.close();
  }

  protected async save(): Promise<void> {
    if (this.reminderForm.invalid) {
      this.reminderForm.markAllAsTouched();
      this.errorMessage.set('Please fill in all required fields correctly.');
      return;
    }

    const formValue = this.reminderForm.value;
    const type = formValue.type!;
    const description = formValue.description!.trim();
    const counterparty = formValue.counterparty?.trim() || null;
    const amount = formValue.amount!;

    this.isSaving.set(true);
    this.errorMessage.set(null);

    try {
      let result;
      if (this.isEdit && this.data?.reminder) {
        result = await this.remindersService.update(this.data.reminder.id, {
          type,
          description,
          counterparty,
          amount,
        });
      } else {
        const initialScheduledDate = formValue.initialScheduledDate || this.todayString;
        const initialNote = formValue.initialNote?.trim() || undefined;

        if (new Date(initialScheduledDate).setHours(0, 0, 0, 0) < new Date(this.todayString).setHours(0, 0, 0, 0)) {
          this.errorMessage.set('Scheduled date cannot be in the past.');
          this.isSaving.set(false);
          return;
        }

        result = await this.remindersService.create({
          type,
          description,
          counterparty,
          amount,
          initialScheduledDate,
          initialNote,
        });
      }
      this.dialogRef.close(result);
    } catch (err: unknown) {
      const message =
        err instanceof ApiError
          ? err.messages.join(' ')
          : this.isEdit
            ? 'Failed to update reminder.'
            : 'Failed to create reminder.';
      this.errorMessage.set(message);
    } finally {
      this.isSaving.set(false);
    }
  }
}
