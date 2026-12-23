import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RemindersService } from './reminders.service';
import { effect, Injector, runInInjectionContext, signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';

describe('RemindersService', () => {
  let service: RemindersService;
  let httpMock: HttpTestingController;
  let injector: Injector;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        RemindersService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { isAuthenticated: signal(true) },
        },
      ],
    });

    service = TestBed.inject(RemindersService);
    httpMock = TestBed.inject(HttpTestingController);
    injector = TestBed.inject(Injector);

    const reqs = httpMock.match('/api/reminders');
    reqs.forEach((req) => req.flush([]));
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should fetch reminders and compute payables/receivables', async () => {
    runInInjectionContext(injector, () => {
      effect(() => {
        service.reminders();
      });
    });

    TestBed.flushEffects();

    const req = httpMock.expectOne('/api/reminders');
    expect(req.request.method).toBe('GET');
    req.flush([
      {
        _id: '1',
        userId: 'user1',
        description: 'Lend money',
        amount: 1000,
        type: 'receivable',
        status: 'pending',
        scheduledDate: new Date(),
        partialPayments: [],
        notes: [],
      },
      {
        _id: '2',
        userId: 'user1',
        description: 'Borrow money',
        amount: 500,
        type: 'payable',
        status: 'pending',
        scheduledDate: new Date(),
        partialPayments: [],
        notes: [],
      },
    ]);

    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.flushEffects();

    expect(service.receivables().length).toBe(1);
    expect(service.payables().length).toBe(1);
    expect(service.receivables()[0].description).toBe('Lend money');
    expect(service.payables()[0].description).toBe('Borrow money');
  });

  it('should create a reminder', async () => {
    const promise = service.create({
      description: 'Test Payable',
      amount: 2000,
      type: 'payable',
      initialScheduledDate: '2026-12-31',
    });

    const req = httpMock.expectOne('/api/reminders');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      description: 'Test Payable',
      amount: 2000,
      type: 'payable',
      initialScheduledDate: '2026-12-31',
    });

    req.flush({
      _id: '10',
      userId: 'user1',
      description: 'Test Payable',
      amount: 2000,
      type: 'payable',
      status: 'pending',
      scheduledDate: '2026-12-31',
      partialPayments: [],
      notes: [],
    });

    const result = await promise;
    expect(result.id).toBe('10');
    expect(result.amount).toBe(2000);
  });

  it('should update a reminder', async () => {
    const promise = service.update('10', { description: 'Updated Payable' });

    const req = httpMock.expectOne('/api/reminders/10');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ description: 'Updated Payable' });

    req.flush({
      _id: '10',
      userId: 'user1',
      description: 'Updated Payable',
      amount: 2000,
      type: 'payable',
      status: 'pending',
      scheduledDate: '2026-12-31',
    });

    const result = await promise;
    expect(result.description).toBe('Updated Payable');
  });

  it('should reschedule a reminder', async () => {
    const promise = service.reschedule('10', '2027-01-15', 'Moving date');

    const req = httpMock.expectOne('/api/reminders/10/reschedule');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ scheduledDate: '2027-01-15', note: 'Moving date' });

    req.flush({
      _id: '10',
      userId: 'user1',
      description: 'Updated Payable',
      amount: 2000,
      type: 'payable',
      status: 'pending',
      scheduledDate: '2027-01-15',
    });

    const result = await promise;
    expect(result.scheduledDate).toBe('2027-01-15');
  });

  it('should add partial payment', async () => {
    const promise = service.addPartialPayment('10', 500, '2026-12-24');

    const req = httpMock.expectOne('/api/reminders/10/payments');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ amount: 500, date: '2026-12-24' });

    req.flush({
      _id: '10',
      userId: 'user1',
      description: 'Updated Payable',
      amount: 2000,
      type: 'payable',
      status: 'pending',
      scheduledDate: '2027-01-15',
      partialPayments: [{ _id: 'p1', amount: 500, date: '2026-12-24' }],
      paidTotal: 500,
      remainingAmount: 1500,
    });

    const result = await promise;
    expect(result.paidTotal).toBe(500);
    expect(result.remainingAmount).toBe(1500);
  });
});
