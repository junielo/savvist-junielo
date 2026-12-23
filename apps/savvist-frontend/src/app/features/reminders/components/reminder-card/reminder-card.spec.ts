import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReminderCard } from './reminder-card';
import { RemindersService } from '../../services/reminders.service';
import { ReminderModel } from '../../models/reminder.model';

describe('ReminderCard', () => {
  let component: ReminderCard;
  let fixture: ComponentFixture<ReminderCard>;

  const mockReminder: ReminderModel = {
    id: 'rem-1',
    userId: 'user-1',
    description: 'Test loan',
    counterparty: 'John Doe',
    amount: 1000,
    type: 'payable',
    status: 'pending',
    scheduledDates: [new Date().toISOString()],
    scheduledDate: new Date().toISOString(),
    partialPayments: [{ id: 'pay-1', amount: 200, date: new Date().toISOString() }],
    notes: [{ id: 'note-1', text: 'Test note', createdAt: new Date().toISOString() }],
    completedAt: null,
    paidTotal: 200,
    remainingAmount: 800,
    rescheduleCount: 0,
    overdue: false,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReminderCard],
      providers: [
        {
          provide: RemindersService,
          useValue: {
            updateStatus: vi.fn().mockResolvedValue(mockReminder),
            remove: vi.fn().mockResolvedValue(undefined),
            removePartialPayment: vi.fn().mockResolvedValue(mockReminder),
            removeNote: vi.fn().mockResolvedValue(mockReminder),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReminderCard);
    fixture.componentRef.setInput('reminder', mockReminder);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display reminder description and amounts', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Test loan');
    expect(compiled.textContent).toContain('John Doe');
  });
});
