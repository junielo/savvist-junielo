import { Component, ChangeDetectionStrategy, input, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ReminderModel } from '../../models/reminder.model';
import { RemindersService } from '../../services/reminders.service';
import { ReminderDialog } from '../../dialogs/reminder-dialog/reminder-dialog';
import { ReminderPaymentDialog } from '../../dialogs/reminder-payment-dialog/reminder-payment-dialog';
import { ReminderRescheduleDialog } from '../../dialogs/reminder-reschedule-dialog/reminder-reschedule-dialog';
import { ReminderNoteDialog } from '../../dialogs/reminder-note-dialog/reminder-note-dialog';
import { SharedDialog } from '../../../../shared/layout/shared-dialog/shared-dialog';
import { ApiError } from '../../../../core/http/api-error';

@Component({
  selector: 'app-reminder-card',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatProgressBarModule,
    MatExpansionModule,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
  ],
  templateUrl: './reminder-card.html',
  styleUrl: './reminder-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReminderCard {
  readonly reminder = input.required<ReminderModel>();

  private readonly dialog = inject(MatDialog);
  private readonly remindersService = inject(RemindersService);

  protected readonly errorMessage = signal<string | null>(null);

  protected get progressPercent(): number {
    const r = this.reminder();
    if (!r.amount || r.amount <= 0) return 0;
    return Math.min(100, Math.max(0, (r.paidTotal / r.amount) * 100));
  }

  protected openEdit(): void {
    this.dialog.open(ReminderDialog, {
      disableClose: true,
      width: '600px',
      data: { reminder: this.reminder() },
    });
  }

  protected openPayment(): void {
    this.dialog.open(ReminderPaymentDialog, {
      disableClose: true,
      width: '500px',
      data: this.reminder(),
    });
  }

  protected openReschedule(): void {
    this.dialog.open(ReminderRescheduleDialog, {
      disableClose: true,
      width: '500px',
      data: this.reminder(),
    });
  }

  protected openNote(): void {
    this.dialog.open(ReminderNoteDialog, {
      disableClose: true,
      width: '500px',
      data: this.reminder(),
    });
  }

  protected async markDone(): Promise<void> {
    this.errorMessage.set(null);
    try {
      await this.remindersService.updateStatus(this.reminder().id, 'done');
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.messages.join(' ') : 'Failed to mark reminder as done.';
      this.errorMessage.set(msg);
    }
  }

  protected async reopen(): Promise<void> {
    this.errorMessage.set(null);
    try {
      await this.remindersService.updateStatus(this.reminder().id, 'pending');
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.messages.join(' ') : 'Failed to reopen reminder.';
      this.errorMessage.set(msg);
    }
  }

  protected async cancel(): Promise<void> {
    this.errorMessage.set(null);
    const dialogRef = this.dialog.open(SharedDialog, {
      data: {
        type: 'confirmation',
        title: 'Cancel Reminder',
        message: 'Are you sure you want to cancel this reminder?',
        confirmText: 'Cancel Reminder',
        cancelText: 'Keep Active',
      },
    });

    const confirmed = await firstValueFrom(dialogRef.afterClosed());
    if (!confirmed) return;

    try {
      await this.remindersService.updateStatus(this.reminder().id, 'cancelled');
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.messages.join(' ') : 'Failed to cancel reminder.';
      this.errorMessage.set(msg);
    }
  }

  protected async deleteReminder(): Promise<void> {
    this.errorMessage.set(null);
    const dialogRef = this.dialog.open(SharedDialog, {
      data: {
        type: 'confirmation',
        title: 'Delete Reminder',
        message: 'Are you sure you want to permanently delete this reminder?',
        confirmText: 'Delete',
        cancelText: 'Cancel',
      },
    });

    const confirmed = await firstValueFrom(dialogRef.afterClosed());
    if (!confirmed) return;

    try {
      await this.remindersService.remove(this.reminder().id);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.messages.join(' ') : 'Failed to delete reminder.';
      this.errorMessage.set(msg);
    }
  }

  protected async removePayment(paymentId: string): Promise<void> {
    this.errorMessage.set(null);
    const dialogRef = this.dialog.open(SharedDialog, {
      data: {
        type: 'confirmation',
        title: 'Remove Payment',
        message: 'Are you sure you want to remove this payment record?',
        confirmText: 'Remove',
        cancelText: 'Cancel',
      },
    });

    const confirmed = await firstValueFrom(dialogRef.afterClosed());
    if (!confirmed) return;

    try {
      await this.remindersService.removePartialPayment(this.reminder().id, paymentId);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.messages.join(' ') : 'Failed to remove payment.';
      this.errorMessage.set(msg);
    }
  }

  protected async removeNote(noteId: string): Promise<void> {
    this.errorMessage.set(null);
    const dialogRef = this.dialog.open(SharedDialog, {
      data: {
        type: 'confirmation',
        title: 'Delete Note',
        message: 'Are you sure you want to delete this note?',
        confirmText: 'Delete',
        cancelText: 'Cancel',
      },
    });

    const confirmed = await firstValueFrom(dialogRef.afterClosed());
    if (!confirmed) return;

    try {
      await this.remindersService.removeNote(this.reminder().id, noteId);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.messages.join(' ') : 'Failed to delete note.';
      this.errorMessage.set(msg);
    }
  }
}
