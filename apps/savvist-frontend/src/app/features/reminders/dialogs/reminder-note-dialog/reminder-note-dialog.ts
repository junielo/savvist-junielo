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
  selector: 'app-reminder-note-dialog',
  styleUrl: './reminder-note-dialog.scss',
  templateUrl: './reminder-note-dialog.html',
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
export class ReminderNoteDialog {
  private readonly dialogRef = inject(MatDialogRef<ReminderNoteDialog>);
  private readonly remindersService = inject(RemindersService);
  protected readonly reminder = inject<ReminderModel>(MAT_DIALOG_DATA);

  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly noteForm = new FormGroup({
    text: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  protected close(): void {
    this.dialogRef.close();
  }

  protected async save(): Promise<void> {
    if (this.noteForm.invalid || !this.noteForm.value.text?.trim()) {
      this.noteForm.markAllAsTouched();
      this.errorMessage.set('Please enter a non-empty note.');
      return;
    }

    const text = this.noteForm.value.text.trim();

    this.isSaving.set(true);
    this.errorMessage.set(null);

    try {
      const result = await this.remindersService.addNote(this.reminder.id, text);
      this.dialogRef.close(result);
    } catch (err: unknown) {
      const message = err instanceof ApiError ? err.messages.join(' ') : 'Failed to add note.';
      this.errorMessage.set(message);
    } finally {
      this.isSaving.set(false);
    }
  }
}
