import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { RemindersPage } from './reminders-page';
import { RemindersService } from '../services/reminders.service';

describe('RemindersPage', () => {
  let component: RemindersPage;
  let fixture: ComponentFixture<RemindersPage>;

  const mockPayables = signal([]);
  const mockReceivables = signal([]);
  const mockIsLoading = signal(false);
  const mockError = signal(null);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RemindersPage],
      providers: [
        {
          provide: RemindersService,
          useValue: {
            payables: mockPayables,
            receivables: mockReceivables,
            isLoading: mockIsLoading,
            error: mockError,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RemindersPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display the reminders page title', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Reminders & Commitments');
    expect(compiled.textContent).toContain('Payables');
    expect(compiled.textContent).toContain('Receivables');
  });

  it('should switch mobile tabs correctly', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const switchTabs = compiled.querySelectorAll('.switch-tab');
    expect(switchTabs.length).toBe(2);
    (switchTabs[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.textContent).toContain('Receivables');
  });
});
