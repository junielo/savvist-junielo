import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ExpenseListItem } from '../components/expense-list-item/expense-list-item';
import { ExpenseListItemModel } from '../models/expense-list-tem';
import { ExpenseDialog } from '../dialogs/expense-dialog/expense-dialog';
import { ExpenseService } from '../services/expense.service';
import { ExpenseModel } from '../models/expense.model';
import { SharedDialog } from '../../../shared/layout/shared-dialog/shared-dialog';
import { ApiError } from '../../../core/http/api-error';

@Component({
  imports: [CommonModule, MatButtonModule, MatIconModule, ExpenseListItem, DecimalPipe],
  selector: 'app-expenses-page',
  styleUrl: './expenses-page.scss',
  templateUrl: './expenses-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpensesPage {
  private readonly dialog = inject(MatDialog);
  private readonly expenseService = inject(ExpenseService);

  protected readonly expenses = this.expenseService.expenses;
  protected readonly isLoading = this.expenseService.isLoading;
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly selectedFilter = signal<'all' | 'active' | 'off'>('all');

  private readonly currentMonth = new Date().getMonth() + 1;

  protected readonly filteredExpenses = computed(() => {
    const list = this.expenses();
    const filter = this.selectedFilter();
    if (filter === 'active') {
      return list.filter(
        (item) => item.months.length === 0 || item.months.includes(this.currentMonth)
      );
    }
    if (filter === 'off') {
      return list.filter(
        (item) => item.months.length > 0 && !item.months.includes(this.currentMonth)
      );
    }
    return list;
  });

  protected readonly monthlyRecurringSum = computed(() =>
    this.expenses()
      .filter((item) => item.months.length === 0)
      .reduce((sum, item) => sum + item.amount, 0),
  );

  protected readonly dueThisMonthSum = computed(() =>
    this.expenses()
      .filter((item) => item.months.length === 0 || item.months.includes(this.currentMonth))
      .reduce((sum, item) => sum + item.amount, 0),
  );

  protected setFilter(filter: 'all' | 'active' | 'off'): void {
    this.selectedFilter.set(filter);
  }

  protected openExpenseDialog(expense?: ExpenseModel): void {
    this.dialog.open(ExpenseDialog, {
      disableClose: true,
      width: '600px',
      data: expense ?? null,
    });
  }

  protected async deleteExpense(id: string): Promise<void> {
    this.errorMessage.set(null);
    const dialogRef = this.dialog.open(SharedDialog, {
      data: {
        type: 'confirmation',
        title: 'Delete Expense',
        message: 'Are you sure you want to delete this expense?',
        confirmText: 'Delete',
        cancelText: 'Cancel',
      },
    });

    const confirmed = await firstValueFrom(dialogRef.afterClosed());
    if (!confirmed) {
      return;
    }

    try {
      await this.expenseService.remove(id);
    } catch (err: unknown) {
      const message =
        err instanceof ApiError
          ? err.messages.join(' ')
          : 'Failed to delete expense.';
      this.errorMessage.set(message);
    }
  }

  protected toListItemModel(expense: ExpenseModel): ExpenseListItemModel {
    const isActiveThisMonth =
      expense.months.length === 0 || expense.months.includes(this.currentMonth);
    const monthLabel = this.formatExpenseMonths(expense.months);
    return {
      id: expense.id,
      userId: expense.userId,
      name: expense.name,
      amount: expense.amount,
      dayOfMonth: expense.dayOfMonth,
      months: expense.months,
      isActiveThisMonth,
      monthLabel,
    };
  }

  private formatExpenseMonths(months: number[]): string {
    if (!months || months.length === 0 || months.length === 12) {
      return 'Every month';
    }
    const abbrs = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (months.length === 1) {
      return `${abbrs[months[0] - 1]} only`;
    }
    if (months.length > 6) {
      return `${months.length} months`;
    }
    return months.map((m) => abbrs[m - 1]).join(', ');
  }
}
