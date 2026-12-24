import { Component, ChangeDetectionStrategy, inject, signal, computed } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { RemindersService } from '../services/reminders.service';
import { ReminderCard } from '../components/reminder-card/reminder-card';
import { ReminderDialog } from '../dialogs/reminder-dialog/reminder-dialog';

@Component({
  selector: 'app-reminders-page',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    ReminderCard,
    DecimalPipe,
  ],
  templateUrl: './reminders-page.html',
  styleUrl: './reminders-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RemindersPage {
  private readonly remindersService = inject(RemindersService);
  private readonly dialog = inject(MatDialog);

  protected readonly isLoading = this.remindersService.isLoading;
  protected readonly error = this.remindersService.error;

  protected readonly selectedStatus = signal<'all' | 'pending' | 'done' | 'cancelled'>('pending');
  protected readonly mobileTab = signal<'payables' | 'receivables'>('payables');

  protected readonly filteredPayables = computed(() => {
    const status = this.selectedStatus();
    const list = this.remindersService.payables();
    if (status === 'all') return list;
    return list.filter((r) => r.status === status);
  });

  protected readonly filteredReceivables = computed(() => {
    const status = this.selectedStatus();
    const list = this.remindersService.receivables();
    if (status === 'all') return list;
    return list.filter((r) => r.status === status);
  });

  protected readonly totalPayableRemaining = computed(() =>
    this.filteredPayables().reduce((sum, r) => sum + r.remainingAmount, 0),
  );

  protected readonly totalReceivableRemaining = computed(() =>
    this.filteredReceivables().reduce((sum, r) => sum + r.remainingAmount, 0),
  );

  protected setStatusFilter(status: 'all' | 'pending' | 'done' | 'cancelled'): void {
    this.selectedStatus.set(status);
  }

  protected setMobileTab(tab: 'payables' | 'receivables'): void {
    this.mobileTab.set(tab);
  }

  protected openAddDialog(initialType?: 'payable' | 'receivable'): void {
    this.dialog.open(ReminderDialog, {
      disableClose: true,
      width: '600px',
      data: { initialType: initialType ?? 'payable' },
    });
  }
}
