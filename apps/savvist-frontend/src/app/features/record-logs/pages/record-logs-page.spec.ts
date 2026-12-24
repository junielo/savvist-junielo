import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RecordLogsPage } from './record-logs-page';
import { RecordLogService } from '../services/record-log.service';
import { signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { vi } from 'vitest';

vi.mock('apex-grid', () => ({
  ApexGrid: {
    register: () => {},
  },
}));

describe('RecordLogsPage', () => {
  let component: RecordLogsPage;
  let fixture: ComponentFixture<RecordLogsPage>;
  let mockRecordLogService: {
    recordLogs: ReturnType<typeof signal>;
    isLoading: ReturnType<typeof signal>;
    error: ReturnType<typeof signal>;
    reload: () => void;
  };

  beforeEach(async () => {
    mockRecordLogService = {
      recordLogs: signal([
        { id: '1', name: 'Salary deposit', amount: 50000, recordType: 'Cash', date: new Date() },
        { id: '2', name: 'Electricity bill', amount: 2500, recordType: 'Expense', date: new Date() },
      ]),
      isLoading: signal(false),
      error: signal(null),
      reload: () => {},
    };

    await TestBed.configureTestingModule({
      imports: [RecordLogsPage],
      providers: [
        { provide: RecordLogService, useValue: mockRecordLogService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RecordLogsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should filter logs by record type and search query', () => {
    expect(component['filteredRows']().length).toBe(2);
    component['setSelectedType']('Expense');
    expect(component['filteredRows']().length).toBe(1);
    expect(component['filteredRows']()[0].name).toBe('Electricity bill');

    component['setSelectedType']('All');
    component['searchQuery'].set('Salary');
    expect(component['filteredRows']().length).toBe(1);
    expect(component['filteredRows']()[0].name).toBe('Salary deposit');
  });
});
