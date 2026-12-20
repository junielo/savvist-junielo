/* eslint-disable @typescript-eslint/no-explicit-any */
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { MessagesService } from './messages.service';
import { Message } from './schemas/message.schema';
import { Conversation } from '../conversations/schemas/conversation.schema';
import { TransactionService } from '../../../database/transaction.service';
import { AgentService } from '../agent/agent.service';

describe('MessagesService', () => {
  let service: MessagesService;
  let mockMessageModel: any;
  let mockConversationModel: any;
  let mockAgentService: { run: jest.Mock; runStream: jest.Mock };

  const userId = new Types.ObjectId('665f1c2a9b1e8a0012a1b001');
  const conversationId = new Types.ObjectId('665f1c2a9b1e8a0012a1c001');
  const messageId = new Types.ObjectId('665f1c2a9b1e8a0012a1d001');

  beforeEach(async () => {
    mockMessageModel = jest.fn().mockImplementation((dto) => ({
      ...dto,
      _id: messageId,
      save: jest.fn().mockResolvedValue(true),
      toObject: function () {
        return { _id: messageId, ...dto };
      },
    }));
    mockMessageModel.find = jest.fn();
    mockMessageModel.findOne = jest.fn();

    mockConversationModel = jest.fn().mockImplementation((dto) => ({
      ...dto,
      _id: conversationId,
      save: jest.fn().mockResolvedValue(true),
      toObject: function () {
        return { _id: conversationId, ...dto };
      },
    }));
    mockConversationModel.findOne = jest.fn();

    mockTransactionService = {
      run: jest.fn((cb) => cb({})),
    };

    mockAgentService = {
      run: jest.fn().mockResolvedValue({ reply: 'Hello from AI', reasoningSteps: ['Step 1'] }),
      runStream: jest.fn().mockImplementation(async ({ onEvent }) => {
        onEvent?.({ type: 'thought', label: 'Planning step 1', timestamp: '2026-01-01T00:00:00.000Z' });
        return { reply: 'Streamed AI reply', reasoningSteps: ['Planning step 1'] };
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: getModelToken(Message.name), useValue: mockMessageModel },
        { provide: getModelToken(Conversation.name), useValue: mockConversationModel },
        { provide: TransactionService, useValue: mockTransactionService },
        { provide: AgentService, useValue: mockAgentService },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
  });

  describe('findAll', () => {
    it('should throw NotFoundException if conversation does not exist', async () => {
      mockConversationModel.findOne.mockReturnValue({
        lean: jest.fn().mockResolvedValue(null),
      });

      await expect(service.findAll(userId, conversationId)).rejects.toThrow(NotFoundException);
    });

    it('should return messages if conversation exists', async () => {
      mockConversationModel.findOne.mockReturnValue({
        lean: jest.fn().mockResolvedValue({ _id: conversationId, userId }),
      });

      const messagesList = [{ _id: messageId, content: 'Hello', role: 'user' }];
      const mockQuery = {
        sort: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue(messagesList),
      };
      mockMessageModel.find.mockReturnValue(mockQuery);

      const result = await service.findAll(userId, conversationId);
      expect(result).toEqual(messagesList);
      expect(mockMessageModel.find).toHaveBeenCalledWith({ conversationId, userId });
    });
  });

  describe('create', () => {
    it('should throw NotFoundException if conversation does not exist', async () => {
      const mockConvQuery = {
        session: jest.fn().mockResolvedValue(null),
      };
      mockConversationModel.findOne.mockReturnValue(mockConvQuery);

      await expect(
        service.create(userId, conversationId, { content: 'Hi', role: 'user' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should create message and update conversation lastMessageAt and title if first user message and title is New chat', async () => {
      const mockConv = {
        _id: conversationId,
        userId,
        title: 'New chat',
        lastMessageAt: new Date(),
        save: jest.fn().mockResolvedValue(true),
      };
      mockConversationModel.findOne.mockReturnValue({
        session: jest.fn().mockResolvedValue(mockConv),
      });
      mockMessageModel.countDocuments = jest.fn().mockReturnValue({
        session: jest.fn().mockResolvedValue(0),
      });

      const dto = { content: 'Hello AI assistant', role: 'user' as const };
      const result = await service.create(userId, conversationId, dto);

      expect(result).toBeDefined();
      expect(result.content).toBe('Hello AI assistant');
      expect(mockConv.title).toBe('Hello AI assistant');
      expect(mockConv.save).toHaveBeenCalled();
    });

    it('should create message and update lastMessageAt without changing title if not first message or not New chat', async () => {
      const mockConv = {
        _id: conversationId,
        userId,
        title: 'Existing Chat',
        lastMessageAt: new Date(),
        save: jest.fn().mockResolvedValue(true),
      };
      mockConversationModel.findOne.mockReturnValue({
        session: jest.fn().mockResolvedValue(mockConv),
      });
      mockMessageModel.countDocuments = jest.fn().mockReturnValue({
        session: jest.fn().mockResolvedValue(1),
      });

      const dto = { content: 'Follow-up message', role: 'user' as const };
      const result = await service.create(userId, conversationId, dto);

      expect(result).toBeDefined();
      expect(mockConv.title).toBe('Existing Chat');
      expect(mockConv.save).toHaveBeenCalled();
    });

    it('should persist reasoningSteps when provided in dto', async () => {
      const mockConv = {
        _id: conversationId,
        userId,
        title: 'Existing Chat',
        lastMessageAt: new Date(),
        save: jest.fn().mockResolvedValue(true),
      };
      mockConversationModel.findOne.mockReturnValue({
        session: jest.fn().mockResolvedValue(mockConv),
      });
      mockMessageModel.countDocuments = jest.fn().mockReturnValue({
        session: jest.fn().mockResolvedValue(1),
      });

      const result = await service.create(userId, conversationId, {
        role: 'assistant',
        content: 'Done',
        status: 'complete',
        reasoningSteps: ['Planning step 1', 'Checking account balances'],
      });

      expect(result.reasoningSteps).toEqual(['Planning step 1', 'Checking account balances']);
    });
  });

  describe('send', () => {
    it('should send message to existing conversation and return user and assistant messages', async () => {
      const mockConv = {
        _id: conversationId,
        userId,
        title: 'Existing Chat',
        lastMessageAt: new Date(),
        save: jest.fn().mockResolvedValue(true),
      };
      mockConversationModel.findOne.mockReturnValue({
        session: jest.fn().mockResolvedValue(mockConv),
      });
      mockMessageModel.countDocuments = jest.fn().mockReturnValue({
        session: jest.fn().mockResolvedValue(1),
      });

      const result = await service.send(userId, conversationId, 'Hello');
      expect(result).toHaveProperty('userMessage');
      expect(result).toHaveProperty('assistantMessage');
      expect(result.userMessage).toBeDefined();
      expect(result.assistantMessage).toBeDefined();
    });

    it('should auto-create conversation and send message when conversationId is null/undefined', async () => {
      const mockConv = {
        _id: conversationId,
        userId,
        title: 'New chat start',
        lastMessageAt: new Date(),
        save: jest.fn().mockResolvedValue(true),
        toObject: function () {
          return this;
        },
      };
      mockConversationModel.mockImplementationOnce(() => mockConv);
      mockConversationModel.findOne.mockReturnValue({
        session: jest.fn().mockResolvedValue(mockConv),
      });
      mockMessageModel.countDocuments = jest.fn().mockReturnValue({
        session: jest.fn().mockResolvedValue(0),
      });

      const result = await service.send(userId, null, 'New chat start');
      expect(result).toHaveProperty('conversation');
      expect(result).toHaveProperty('userMessage');
      expect(result).toHaveProperty('assistantMessage');
      expect(result.conversation).toBeDefined();
    });
  });

  describe('updateStatus', () => {
    it('should throw NotFoundException if message not found', async () => {
      mockMessageModel.findOne.mockResolvedValue(null);

      await expect(
        service.updateStatus(userId, messageId, 'complete'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should update message status and save', async () => {
      const mockMessage = {
        _id: messageId,
        userId,
        status: 'streaming',
        save: jest.fn().mockResolvedValue({
          toObject: () => ({ _id: messageId, status: 'complete' }),
        }),
      };
      mockMessageModel.findOne.mockResolvedValue(mockMessage);

      const result = await service.updateStatus(userId, messageId, 'complete');
      expect(result.status).toBe('complete');
      expect(mockMessage.status).toBe('complete');
      expect(mockMessage.save).toHaveBeenCalled();
    });
  });

  describe('sendStream', () => {
    it('should emit meta, reasoning, and complete SSE events and persist reasoningSteps', async () => {
      const mockConv = {
        _id: conversationId,
        userId,
        title: 'Existing Chat',
        lastMessageAt: new Date(),
        save: jest.fn().mockResolvedValue(true),
      };
      mockConversationModel.findOne.mockReturnValue({
        session: jest.fn().mockResolvedValue(mockConv),
      });
      mockMessageModel.countDocuments = jest.fn().mockReturnValue({
        session: jest.fn().mockResolvedValue(1),
      });

      const written: string[] = [];
      const mockRes = {
        setHeader: jest.fn(),
        flushHeaders: jest.fn(),
        write: jest.fn((chunk: string) => written.push(chunk)),
        flush: jest.fn(),
        end: jest.fn(),
        writableEnded: false,
        destroyed: false,
      };

      await service.sendStream(userId, conversationId, 'Check balance', mockRes as any);

      expect(mockRes.setHeader).toHaveBeenCalledWith('Content-Type', 'text/event-stream');
      expect(mockRes.flushHeaders).toHaveBeenCalled();
      expect(written.some((w) => w.startsWith('event: meta\n'))).toBe(true);
      expect(written.some((w) => w.startsWith('event: reasoning\n') && w.includes('Planning step 1'))).toBe(true);
      const completeChunk = written.find((w) => w.startsWith('event: complete\n'));
      expect(completeChunk).toBeDefined();
      expect(completeChunk).toContain('Streamed AI reply');
      expect(completeChunk).toContain('Planning step 1');
      expect(mockRes.end).toHaveBeenCalled();
    });

    it('should emit error event and persist error assistant message when agent fails', async () => {
      const mockConv = {
        _id: conversationId,
        userId,
        title: 'Existing Chat',
        lastMessageAt: new Date(),
        save: jest.fn().mockResolvedValue(true),
      };
      mockConversationModel.findOne.mockReturnValue({
        session: jest.fn().mockResolvedValue(mockConv),
      });
      mockMessageModel.countDocuments = jest.fn().mockReturnValue({
        session: jest.fn().mockResolvedValue(1),
      });
      mockAgentService.runStream.mockRejectedValueOnce(new Error('Internal DB explosion'));

      const written: string[] = [];
      const mockRes = {
        setHeader: jest.fn(),
        flushHeaders: jest.fn(),
        write: jest.fn((chunk: string) => written.push(chunk)),
        end: jest.fn(),
        writableEnded: false,
        destroyed: false,
      };

      await service.sendStream(userId, conversationId, 'Check balance', mockRes as any);

      const errorChunk = written.find((w) => w.startsWith('event: error\n'));
      expect(errorChunk).toBeDefined();
      expect(errorChunk).toContain('Sorry, something went wrong. Please try again.');
      expect(errorChunk).not.toContain('Internal DB explosion');
      expect(mockRes.end).toHaveBeenCalled();
    });
  });
});
