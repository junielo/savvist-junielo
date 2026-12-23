import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DashboardPage } from './dashboard-page';
import { UserService } from '../../../core/services/user.service';
import { DashboardService } from '../services/dashboard.service';
import { ExpenseService } from '../../expenses/services/expense.service';

describe('DashboardPage', () => {
  let component: DashboardPage;
  let fixture: ComponentFixture<DashboardPage>;
  let mockUserService: { user: ReturnType<typeof vi.fn> };
  let mockDashboardService: {
    summary: ReturnType<typeof signal>;
    todaysAllowance: ReturnType<typeof signal>;
    isLoadingSummary: ReturnType<typeof signal>;
    summaryError: ReturnType<typeof signal>;
    trend: ReturnType<typeof signal>;
    isLoadingTrend: ReturnType<typeof signal>;
    trendError: ReturnType<typeof signal>;
    pendingPayables: ReturnType<typeof signal>;
    isLoadingPendingPayables: ReturnType<typeof signal>;
    pendingPayablesError: ReturnType<typeof signal>;
    reload: ReturnType<typeof vi.fn>;
  };
  let mockExpenseService: {
    markAsPaid: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    mockUserService = {
      user: vi.fn().mockReturnValue({
        id: '1',
        displayName: 'John Doe',
        baseSalary: 30000,
        isUnemployed: false,
        currency: 'PHP',
        locale: 'en-PH',
        timeZone: 'Asia/Manila',
      }),
    };

    mockDashboardService = {
      summary: signal({
        id: 'metric1',
        userId: '1',
        day: '2026-10-31',
        totalFund: 50000,
        actualCash: 25000,
        health: 0.8,
        growth: 0.15,
      }),
      todaysAllowance: signal({ allowance: 1000, day: '2026-10-31' }),
      isLoadingSummary: signal(false),
      summaryError: signal(null),
      trend: signal([
        { id: 't1', userId: '1', day: '2026-10-01', totalFund: 40000, actualCash: 20000, health: 0.7, growth: 0.1 },
        { id: 't2', userId: '1', day: '2026-10-02', totalFund: 42000, actualCash: 21000, health: 0.75, growth: 0.12 },
      ]),
      isLoadingTrend: signal(false),
      trendError: signal(null),
      pendingPayables: signal([
        {
          id: 'pay1',
          userId: '1',
          name: 'Electricity Bill',
          amount: 2500,
          dayOfMonth: 15,
          status: 'incoming' as const,
          dueDate: '2026-11-15',
        },
      ]),
      isLoadingPendingPayables: signal(false),
      pendingPayablesError: signal(null),
      reload: vi.fn(),
    };

    mockExpenseService = {
      markAsPaid: vi.fn().mockResolvedValue({}),
    };

    await TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        { provide: UserService, useValue: mockUserService },
        { provide: DashboardService, useValue: mockDashboardService },
        { provide: ExpenseService, useValue: mockExpenseService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display the user name in the top left', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const userNameEl = compiled.querySelector('.user-name');
    expect(userNameEl).toBeTruthy();
    expect(userNameEl?.textContent?.trim()).toContain('John Doe');
  });

  it('should render three card-computed-amount, two apex-gauge-label, and one apex-line-chart components', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const cards = compiled.querySelectorAll('app-card-computed-amount');
    const gauges = compiled.querySelectorAll('app-apex-gauge-label');
    const trendChart = compiled.querySelector('app-apex-line-chart');
    expect(cards.length).toBe(3);
    expect(gauges.length).toBe(2);
    expect(trendChart).toBeTruthy();
  });

  it('should render pending payables list and Mark Paid buttons', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const sectionTitle = compiled.querySelector('.pending-payables-section h2');
    expect(sectionTitle?.textContent).toContain('Pending Payables');

    const payableItem = compiled.querySelector('.payable-item');
    expect(payableItem).toBeTruthy();
    expect(payableItem?.textContent).toContain('Electricity Bill');

    const doneBtn = compiled.querySelector('.done-btn');
    expect(doneBtn).toBeTruthy();
    expect(doneBtn?.textContent?.trim()).toContain('Mark Paid');
  });

  it('should call expenseService.markAsPaid when Mark Paid button is clicked', async () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const doneBtn = compiled.querySelector('.done-btn') as HTMLButtonElement;
    expect(doneBtn).toBeTruthy();
    doneBtn.click();
    expect(mockExpenseService.markAsPaid).toHaveBeenCalledWith('pay1');
  });
});
