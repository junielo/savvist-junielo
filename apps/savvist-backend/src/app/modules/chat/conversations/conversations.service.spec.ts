/* eslint-disable @typescript-eslint/no-explicit-any */
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { ConversationsService } from './conversations.service';
import { Conversation } from './schemas/conversation.schema';
import { Message } from '../messages/schemas/message.schema';
import { TransactionService } from '../../../database/transaction.service';
import { CHECKPOINTER } from '../agent/persistence/mongo-checkpointer.provider';

describe('ConversationsService', () => {
  let service: ConversationsService;
  let mockConversationModel: any;
  let mockMessageModel: any;
  let mockTransactionService: any;
  let mockCheckpointer: any;

  const userId = new Types.ObjectId('665f1c2a9b1e8a0012a1b001');
  const conversationId = new Types.ObjectId('665f1c2a9b1e8a0012a1d001');

  beforeEach(async () => {
    mockConversationModel = {
      find: jest.fn(),
      findOne: jest.fn(),
      deleteOne: jest.fn(),
    };

    mockMessageModel = {
      deleteMany: jest.fn(),
    };

    mockTransactionService = {
      run: jest.fn((work) => work({} as any)),
    };

    mockCheckpointer = {
      deleteThread: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConversationsService,
        {
          provide: getModelToken(Conversation.name),
          useValue: mockConversationModel,
        },
        {
          provide: getModelToken(Message.name),
          useValue: mockMessageModel,
        },
        {
          provide: TransactionService,
          useValue: mockTransactionService,
        },
        {
          provide: CHECKPOINTER,
          useValue: mockCheckpointer,
        },
      ],
    }).compile();

    service = module.get<ConversationsService>(ConversationsService);
  });

  describe('findAll', () => {
    it('should return all conversations for user', async () => {
      const mockQuery = {
        sort: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue([{ _id: conversationId, title: 'Chat 1' }]),
      };
      mockConversationModel.find.mockReturnValue(mockQuery);

      const result = await service.findAll(userId);
      expect(result).toHaveLength(1);
      expect(mockConversationModel.find).toHaveBeenCalledWith({ userId });
    });
  });

  describe('remove', () => {
    it('should delete conversation, messages, and call checkpointer.deleteThread', async () => {
      const mockConversation = { _id: conversationId, userId, title: 'Chat 1' };
      mockConversationModel.findOne.mockReturnValue({
        session: jest.fn().mockResolvedValue(mockConversation),
      });
      mockMessageModel.deleteMany.mockReturnValue({
        session: jest.fn().mockResolvedValue({ deletedCount: 1 }),
      });
      mockConversationModel.deleteOne.mockReturnValue({
        session: jest.fn().mockResolvedValue({ deletedCount: 1 }),
      });

      const result = await service.remove(userId, conversationId);
      expect(result.deleted).toBe(true);
      expect(mockCheckpointer.deleteThread).toHaveBeenCalledWith(conversationId.toString());
    });
  });
});
