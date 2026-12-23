import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { CurrentUserGuard } from '../../common/current-user/current-user.guard';
import { RemindersController } from './reminders.controller';
import { RemindersService } from './reminders.service';

describe('RemindersController', () => {
  let controller: RemindersController;
  let service: RemindersService;

  const userId = new Types.ObjectId('665f1c2a9b1e8a0012a1b001');
  const reminderId = new Types.ObjectId('665f1c2a9b1e8a0012a1d001');
  const mockUser = { _id: userId } as any;

  beforeEach(async () => {
    const mockRemindersService = {
      create: jest.fn().mockResolvedValue({ _id: reminderId, description: 'Test' }),
      findAll: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue({ _id: reminderId }),
      update: jest.fn().mockResolvedValue({ _id: reminderId }),
      remove: jest.fn().mockResolvedValue({ deleted: true }),
      updateStatus: jest.fn().mockResolvedValue({ _id: reminderId, status: 'done' }),
      reschedule: jest.fn().mockResolvedValue({ _id: reminderId }),
      addPartialPayment: jest.fn().mockResolvedValue({ _id: reminderId }),
      removePartialPayment: jest.fn().mockResolvedValue({ _id: reminderId }),
      addNote: jest.fn().mockResolvedValue({ _id: reminderId }),
      removeNote: jest.fn().mockResolvedValue({ _id: reminderId }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [RemindersController],
      providers: [
        {
          provide: RemindersService,
          useValue: mockRemindersService,
        },
      ],
    })
      .overrideGuard(CurrentUserGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<RemindersController>(RemindersController);
    service = module.get<RemindersService>(RemindersService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should delegate create to service', async () => {
    const dto = { description: 'Test', amount: 100, type: 'payable' as const, initialScheduledDate: '2028-12-31' };
    const result = await controller.create(mockUser, dto);
    expect(service.create).toHaveBeenCalledWith(userId, dto);
    expect(result.description).toBe('Test');
  });

  it('should delegate findAll to service', async () => {
    const filter = { type: 'payable' as const };
    const result = await controller.findAll(mockUser, filter);
    expect(service.findAll).toHaveBeenCalledWith(userId, filter);
    expect(result).toEqual([]);
  });
});
