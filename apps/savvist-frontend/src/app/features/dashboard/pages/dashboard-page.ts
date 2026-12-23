import { Component, computed, inject } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { UserService } from '../../../core/services/user.service';
import { DashboardService } from '../services/dashboard.service';
import { ExpenseService } from '../../expenses/services/expense.service';
import { CardComputedAmount } from '../components/card-computed-amount/card-computed-amount';
import { ApexGaugeLabel } from '../components/apex-gauge-label/apex-gauge-label';
import { ApexLineChart } from '../components/apex-line-chart/apex-line-chart';

@Component({
  imports: [CommonModule, CurrencyPipe, CardComputedAmount, ApexGaugeLabel, ApexLineChart],
  selector: 'app-dashboard-page',
  styleUrl: './dashboard-page.scss',
  templateUrl: './dashboard-page.html',
})
export class DashboardPage {
  private readonly userService = inject(UserService);
  private readonly dashboardService = inject(DashboardService);
  private readonly expenseService = inject(ExpenseService);

  protected readonly user = this.userService.user;
  protected readonly summary = this.dashboardService.summary;
  protected readonly todaysAllowance = this.dashboardService.todaysAllowance;
  protected readonly isLoadingSummary = this.dashboardService.isLoadingSummary;
  protected readonly summaryError = this.dashboardService.summaryError;
  protected readonly trend = this.dashboardService.trend;
  protected readonly isLoadingTrend = this.dashboardService.isLoadingTrend;
  protected readonly trendError = this.dashboardService.trendError;

  protected readonly pendingPayables = this.dashboardService.pendingPayables;
  protected readonly isLoadingPendingPayables = this.dashboardService.isLoadingPendingPayables;
  protected readonly pendingPayablesError = this.dashboardService.pendingPayablesError;

  protected readonly pendingTotal = computed(() => {
    const items = this.pendingPayables() || [];
    return items.reduce((sum, item) => sum + (item.amount || 0), 0);
  });

  protected readonly currentDateFormatted = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  protected async onMarkDone(payableId: string): Promise<void> {
    try {
      await this.expenseService.markAsPaid(payableId);
      this.dashboardService.reload();
    } catch {
      // Errors handled via resource/error states
    }
  }

  protected getHealthStatus(healthVal: number): string {
    if (healthVal >= 0.75) return 'Strong';
    if (healthVal >= 0.5) return 'Steady';
    return 'Needs Focus';
  }

  protected getGrowthStatus(growthVal: number): string {
    if (growthVal >= 0.1) return 'Strong';
    if (growthVal >= 0.03) return 'Steady';
    return 'Needs Focus';
  }

  protected formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('-').map(Number);
    if (!year || !month || !day) return dateStr;
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }

  protected getDaysRemaining(dateStr: string): string {
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('-').map(Number);
    if (!year || !month || !day) return '';

    const dueDate = new Date(year, month - 1, day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    dueDate.setHours(0, 0, 0, 0);

    const diffTime = dueDate.getTime() - today.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return 'Due today';
    } else if (diffDays > 0) {
      return `in ${diffDays} day${diffDays === 1 ? '' : 's'}`;
    } else {
      const absDays = Math.abs(diffDays);
      return `${absDays} day${absDays === 1 ? '' : 's'} overdue`;
    }
  }
}
