import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { CurrentUserGuard } from '../../../common/current-user/current-user.guard';
import { UserDocument } from '../../users/schemas/user.schema';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';
import { CreateMessageDto } from './dto/create-message.dto';

describe('MessagesController', () => {
  let controller: MessagesController;
  let service: MessagesService;

  const userId = new Types.ObjectId('665f1c2a9b1e8a0012a1b001');
  const conversationId = new Types.ObjectId('665f1c2a9b1e8a0012a1c001');
  const mockUser = { _id: userId } as UserDocument;

  beforeEach(async () => {
    const mockMessagesService = {
      findAll: jest.fn(),
      create: jest.fn(),
      send: jest.fn(),
      sendStream: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MessagesController],
      providers: [
        {
          provide: MessagesService,
          useValue: mockMessagesService,
        },
      ],
    })
      .overrideGuard(CurrentUserGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<MessagesController>(MessagesController);
    service = module.get<MessagesService>(MessagesService);
  });

  it('should delegate findAll to service', async () => {
    const expected = [{ content: 'Hello' }];
    jest.spyOn(service, 'findAll').mockResolvedValue(expected as any);

    const result = await controller.findAll(mockUser, conversationId);
    expect(service.findAll).toHaveBeenCalledWith(userId, conversationId);
    expect(result).toBe(expected);
  });

  it('should delegate create to service', async () => {
    const dto: CreateMessageDto = { content: 'Hi', role: 'user' };
    const expected = { _id: new Types.ObjectId(), ...dto };
    jest.spyOn(service, 'create').mockResolvedValue(expected as any);

    const result = await controller.create(mockUser, conversationId, dto);
    expect(service.create).toHaveBeenCalledWith(userId, conversationId, dto);
    expect(result).toBe(expected);
  });

  it('should delegate send to service', async () => {
    const dto = { content: 'Hello AI' };
    const expected = { userMessage: {}, assistantMessage: {} };
    jest.spyOn(service, 'send').mockResolvedValue(expected as any);

    const result = await controller.send(mockUser, conversationId, dto);
    expect(service.send).toHaveBeenCalledWith(userId, conversationId, dto.content);
    expect(result).toBe(expected);
  });

  it('should delegate sendWithoutConversation to service with null conversationId', async () => {
    const dto = { content: 'New chat start' };
    const expected = { conversation: {}, userMessage: {}, assistantMessage: {} };
    jest.spyOn(service, 'send').mockResolvedValue(expected as any);

    const result = await controller.sendWithoutConversation(mockUser, dto);
    expect(service.send).toHaveBeenCalledWith(userId, null, dto.content);
    expect(result).toBe(expected);
  });

  it('should delegate sendStream to service', async () => {
    const dto = { content: 'Stream message' };
    const mockRes = { setHeader: jest.fn(), flushHeaders: jest.fn() };
    jest.spyOn(service, 'sendStream').mockResolvedValue(undefined);

    await controller.sendStream(mockUser, conversationId, dto, mockRes as any);
    expect(service.sendStream).toHaveBeenCalledWith(userId, conversationId, dto.content, mockRes, expect.any(Function));
  });

  it('should delegate sendStreamWithoutConversation to service', async () => {
    const dto = { content: 'Stream new chat' };
    const mockRes = { setHeader: jest.fn(), flushHeaders: jest.fn() };
    jest.spyOn(service, 'sendStream').mockResolvedValue(undefined);

    await controller.sendStreamWithoutConversation(mockUser, dto, mockRes as any);
    expect(service.sendStream).toHaveBeenCalledWith(userId, null, dto.content, mockRes, expect.any(Function));
  });
});
