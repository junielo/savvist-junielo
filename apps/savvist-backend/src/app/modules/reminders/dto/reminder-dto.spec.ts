import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateReminderDto } from './create-reminder.dto';
import { UpdateReminderStatusDto } from './update-reminder-status.dto';
import { RescheduleReminderDto } from './reschedule-reminder.dto';
import { RecordPartialPaymentDto } from './record-partial-payment.dto';
import { AddReminderNoteDto } from './add-reminder-note.dto';

describe('Reminder DTO Validation Rules', () => {
  describe('CreateReminderDto', () => {
    it('should validate a valid reminder creation dto', async () => {
      const dto = plainToInstance(CreateReminderDto, {
        description: 'Lend money to John',
        amount: 150.5,
        type: 'receivable',
        initialScheduledDate: '2026-12-31',
        counterparty: 'John',
      });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should reject empty description', async () => {
      const dto = plainToInstance(CreateReminderDto, {
        description: '',
        amount: 100,
        type: 'payable',
        initialScheduledDate: '2026-12-31',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should reject non-positive amounts', async () => {
      const dto = plainToInstance(CreateReminderDto, {
        description: 'Test reminder',
        amount: 0,
        type: 'payable',
        initialScheduledDate: '2026-12-31',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should reject invalid types', async () => {
      const dto = plainToInstance(CreateReminderDto, {
        description: 'Test reminder',
        amount: 100,
        type: 'invalid-type',
        initialScheduledDate: '2026-12-31',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should reject malformed dates', async () => {
      const dto = plainToInstance(CreateReminderDto, {
        description: 'Test reminder',
        amount: 100,
        type: 'payable',
        initialScheduledDate: 'not-a-date',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('UpdateReminderStatusDto', () => {
    it('should validate valid statuses', async () => {
      for (const status of ['pending', 'done', 'cancelled']) {
        const dto = plainToInstance(UpdateReminderStatusDto, { status });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
      }
    });

    it('should reject invalid status', async () => {
      const dto = plainToInstance(UpdateReminderStatusDto, { status: 'unknown' });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('RescheduleReminderDto', () => {
    it('should validate valid scheduled date', async () => {
      const dto = plainToInstance(RescheduleReminderDto, {
        scheduledDate: '2027-01-15',
        note: 'Rescheduled due to payday',
      });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should reject malformed scheduled date', async () => {
      const dto = plainToInstance(RescheduleReminderDto, {
        scheduledDate: 'invalid-date',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('RecordPartialPaymentDto', () => {
    it('should validate valid partial payment', async () => {
      const dto = plainToInstance(RecordPartialPaymentDto, {
        amount: 50,
        date: '2026-12-20',
      });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should reject zero or negative payment amounts', async () => {
      const dto = plainToInstance(RecordPartialPaymentDto, {
        amount: -10,
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('AddReminderNoteDto', () => {
    it('should validate non-empty note text', async () => {
      const dto = plainToInstance(AddReminderNoteDto, {
        text: 'Followed up via text message.',
      });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should reject empty note text', async () => {
      const dto = plainToInstance(AddReminderNoteDto, {
        text: '',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});
