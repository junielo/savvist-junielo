import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { RemindersService } from './reminders.service';
import { Reminder } from './schemas/reminder.schema';

describe('RemindersService', () => {
  let service: RemindersService;
  let mockReminderModel: any;

  const userId = new Types.ObjectId('665f1c2a9b1e8a0012a1b001');
  const reminderId = new Types.ObjectId('665f1c2a9b1e8a0012a1d001');

  const futureDate = '2028-12-31';
  const pastDate = '2020-01-01';

  beforeEach(async () => {
    mockReminderModel = jest.fn().mockImplementation((dto) => ({
      ...dto,
      _id: reminderId,
      userId,
      save: jest.fn().mockResolvedValue({
        toObject: function () {
          return this;
        },
      }),
      toObject: function () {
        return this;
      },
    }));
    mockReminderModel.find = jest.fn();
    mockReminderModel.findOne = jest.fn();
    mockReminderModel.create = jest.fn();
    mockReminderModel.findOneAndDelete = jest.fn();
    mockReminderModel.countDocuments = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RemindersService,
        {
          provide: getModelToken(Reminder.name),
          useValue: mockReminderModel,
        },
      ],
    }).compile();

    service = module.get<RemindersService>(RemindersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a reminder with valid future date', async () => {
      const dto = {
        description: 'Lend money to Alex',
        amount: 500,
        type: 'receivable' as const,
        initialScheduledDate: futureDate,
        counterparty: 'Alex',
      };

      mockReminderModel.create.mockResolvedValue({
        toObject: () => ({
          _id: reminderId,
          userId,
          ...dto,
          status: 'pending',
          scheduledDates: [new Date(futureDate)],
          scheduledDate: new Date(futureDate),
          partialPayments: [],
          notes: [],
          completedAt: null,
        }),
      });

      const result = await service.create(userId, dto);
      expect(result.description).toBe('Lend money to Alex');
      expect(result.remainingAmount).toBe(500);
      expect(result.paidTotal).toBe(0);
    });

    it('should reject initial scheduled date in the past', async () => {
      const dto = {
        description: 'Old debt',
        amount: 100,
        type: 'payable' as const,
        initialScheduledDate: pastDate,
      };

      await expect(service.create(userId, dto)).rejects.toThrow(BadRequestException);
    });
  });

  describe('findAll & Filtering', () => {
    it('should return filtered and sorted reminders', async () => {
      const reminders = [
        {
          _id: reminderId,
          userId,
          description: 'Pending task',
          amount: 200,
          type: 'payable',
          status: 'pending',
          scheduledDate: new Date('2028-12-30'),
          partialPayments: [],
          notes: [],
        },
      ];

      mockReminderModel.find.mockReturnValue({
        lean: jest.fn().mockResolvedValue(reminders),
      });

      const result = await service.findAll(userId, { type: 'payable', status: 'pending' });
      expect(result).toHaveLength(1);
      expect(mockReminderModel.find).toHaveBeenCalledWith(
        expect.objectContaining({ userId, type: 'payable', status: 'pending' }),
      );
    });
  });

  describe('reschedule', () => {
    it('should reschedule a pending reminder and add note', async () => {
      const mockReminderDoc = {
        _id: reminderId,
        userId,
        status: 'pending',
        scheduledDates: [new Date('2028-12-30')],
        scheduledDate: new Date('2028-12-30'),
        notes: [],
        save: jest.fn().mockResolvedValue({
          toObject: function () {
            return this;
          },
        }),
      };

      mockReminderModel.findOne.mockResolvedValue(mockReminderDoc);

      const result = await service.reschedule(userId, reminderId, {
        scheduledDate: futureDate,
        note: 'Delayed by borrower',
      });

      expect(mockReminderDoc.scheduledDates).toHaveLength(2);
      expect(mockReminderDoc.notes).toHaveLength(1);
    });

    it('should reject rescheduling to a past date', async () => {
      const mockReminderDoc = {
        _id: reminderId,
        userId,
        status: 'pending',
        scheduledDates: [new Date('2028-12-30')],
        scheduledDate: new Date('2028-12-30'),
      };

      mockReminderModel.findOne.mockResolvedValue(mockReminderDoc);

      await expect(
        service.reschedule(userId, reminderId, { scheduledDate: pastDate }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject rescheduling non-pending reminders', async () => {
      const mockReminderDoc = {
        _id: reminderId,
        userId,
        status: 'done',
      };

      mockReminderModel.findOne.mockResolvedValue(mockReminderDoc);

      await expect(
        service.reschedule(userId, reminderId, { scheduledDate: futureDate }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('partial payments', () => {
    it('should add partial payment and auto-complete when fully paid', async () => {
      const mockReminderDoc = {
        _id: reminderId,
        userId,
        amount: 100,
        status: 'pending',
        partialPayments: [],
        completedAt: null,
        save: jest.fn().mockResolvedValue({
          toObject: function () {
            return this;
          },
        }),
      };

      mockReminderModel.findOne.mockResolvedValue(mockReminderDoc);

      const result = await service.addPartialPayment(userId, reminderId, { amount: 100 });
      expect(mockReminderDoc.partialPayments).toHaveLength(1);
      expect(mockReminderDoc.status).toBe('done');
      expect(mockReminderDoc.completedAt).toBeInstanceOf(Date);
    });

    it('should reject overpayments', async () => {
      const mockReminderDoc = {
        _id: reminderId,
        userId,
        amount: 100,
        status: 'pending',
        partialPayments: [{ amount: 80, _id: new Types.ObjectId() }],
      };

      mockReminderModel.findOne.mockResolvedValue(mockReminderDoc);

      await expect(
        service.addPartialPayment(userId, reminderId, { amount: 50 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should remove payment and reopen if previously done', async () => {
      const paymentId = new Types.ObjectId();
      const mockReminderDoc = {
        _id: reminderId,
        userId,
        amount: 100,
        status: 'done',
        partialPayments: [{ amount: 100, _id: paymentId }],
        completedAt: new Date(),
        save: jest.fn().mockResolvedValue({
          toObject: function () {
            return this;
          },
        }),
      };

      mockReminderModel.findOne.mockResolvedValue(mockReminderDoc);

      const result = await service.removePartialPayment(userId, reminderId, paymentId);
      expect(mockReminderDoc.partialPayments).toHaveLength(0);
      expect(mockReminderDoc.status).toBe('pending');
      expect(mockReminderDoc.completedAt).toBeNull();
    });
  });

  describe('notes', () => {
    it('should add and remove note', async () => {
      const noteId = new Types.ObjectId();
      const mockReminderDoc = {
        _id: reminderId,
        userId,
        notes: [{ _id: noteId, text: 'Test note' }],
        save: jest.fn().mockResolvedValue({
          toObject: function () {
            return this;
          },
        }),
      };

      mockReminderModel.findOne.mockResolvedValue(mockReminderDoc);

      const added = await service.addNote(userId, reminderId, { text: 'Another note' });
      expect(mockReminderDoc.notes).toHaveLength(2);

      const removed = await service.removeNote(userId, reminderId, noteId);
      expect(mockReminderDoc.notes).toHaveLength(1);
    });
  });

  describe('status updates & deletion', () => {
    it('should update status to cancelled', async () => {
      const mockReminderDoc = {
        _id: reminderId,
        userId,
        status: 'pending',
        completedAt: null,
        save: jest.fn().mockResolvedValue({
          toObject: function () {
            return this;
          },
        }),
      };

      mockReminderModel.findOne.mockResolvedValue(mockReminderDoc);

      const result = await service.updateStatus(userId, reminderId, { status: 'cancelled' });
      expect(mockReminderDoc.status).toBe('cancelled');
    });

    it('should delete reminder', async () => {
      mockReminderModel.findOneAndDelete.mockReturnValue({
        lean: jest.fn().mockResolvedValue({ _id: reminderId }),
      });

      const result = await service.remove(userId, reminderId);
      expect(result.deleted).toBe(true);
    });
  });
});
