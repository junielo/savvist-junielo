import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { AgentMemoriesService } from './agent-memories.service';
import { AgentMemory } from './schemas/agent-memory.schema';

describe('AgentMemoriesService', () => {
  let service: AgentMemoriesService;
  let mockAgentMemoryModel: any;

  const userId1 = new Types.ObjectId('665f1c2a9b1e8a0012a1b001');
  const userId2 = new Types.ObjectId('665f1c2a9b1e8a0012a1b002');
  const memoryId = new Types.ObjectId('665f1c2a9b1e8a0012a2c001');

  beforeEach(async () => {
    mockAgentMemoryModel = {
      find: jest.fn(),
      findOne: jest.fn(),
      findOneAndUpdate: jest.fn(),
      findOneAndDelete: jest.fn(),
      countDocuments: jest.fn(),
      deleteMany: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgentMemoriesService,
        {
          provide: getModelToken(AgentMemory.name),
          useValue: mockAgentMemoryModel,
        },
      ],
    }).compile();

    service = module.get<AgentMemoriesService>(AgentMemoriesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createMemory', () => {
    it('should create or upsert a memory successfully', async () => {
      const dto = { key: 'weekend_spending', content: 'Prefers budgeting 2000 on weekends', category: 'preferences' };

      mockAgentMemoryModel.countDocuments.mockResolvedValue(2);
      mockAgentMemoryModel.findOne.mockResolvedValue(null);
      mockAgentMemoryModel.findOneAndUpdate.mockResolvedValue({
        toObject: () => ({
          _id: memoryId,
          userId: userId1,
          key: dto.key,
          value: dto.content,
          category: dto.category,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      });

      const result = await service.createMemory(userId1, dto);
      expect(result).toBeDefined();
      expect(result.key).toBe('weekend_spending');
      expect(result.value).toBe(dto.content);
    });

    it('should reject empty or whitespace-only content', async () => {
      await expect(service.createMemory(userId1, { content: '   ' })).rejects.toThrow(BadRequestException);
      await expect(service.createMemory(userId1, { value: '' })).rejects.toThrow(BadRequestException);
    });

    it('should reject content exceeding 300 characters', async () => {
      const longContent = 'a'.repeat(301);
      await expect(service.createMemory(userId1, { content: longContent })).rejects.toThrow(BadRequestException);
    });

    it('should reject creation when user has reached 50 memories limit', async () => {
      mockAgentMemoryModel.countDocuments.mockResolvedValue(50);
      mockAgentMemoryModel.findOne.mockResolvedValue(null);

      await expect(
        service.createMemory(userId1, { key: 'new_key', content: 'New memory' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('listMemories', () => {
    it('should list memories for the user ordered by recent', async () => {
      const mockMemories = [
        {
          toObject: () => ({ _id: memoryId, userId: userId1, key: 'k1', value: 'v1' }),
        },
      ];

      const queryChain = {
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(mockMemories),
      };

      mockAgentMemoryModel.find.mockReturnValue(queryChain);
      mockAgentMemoryModel.countDocuments.mockResolvedValue(1);

      const result = await service.listMemories(userId1, { search: 'v1', limit: 10 });
      expect(result.count).toBe(1);
      expect(result.memories.length).toBe(1);
      expect(mockAgentMemoryModel.find).toHaveBeenCalledWith(
        expect.objectContaining({ userId: userId1 }),
      );
    });
  });

  describe('deleteMemory', () => {
    it('should delete memory by key', async () => {
      const deletedDoc = { _id: memoryId, userId: userId1, key: 'my_key', value: 'test' };
      mockAgentMemoryModel.findOneAndDelete.mockResolvedValue({
        toObject: () => deletedDoc,
      });

      const result = await service.deleteMemory(userId1, { key: 'my_key' });
      expect(result.deleted.key).toBe('my_key');
    });

    it('should throw NotFoundException if key not found', async () => {
      mockAgentMemoryModel.findOneAndDelete.mockResolvedValue(null);

      await expect(service.deleteMemory(userId1, { key: 'nonexistent' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should return ambiguous matches if text search matches multiple memories', async () => {
      const match1 = { _id: new Types.ObjectId(), userId: userId1, key: 'budget_1', value: 'Monthly budgeting goal' };
      const match2 = { _id: new Types.ObjectId(), userId: userId1, key: 'budget_2', value: 'Weekly budgeting plan' };

      mockAgentMemoryModel.find.mockReturnValue({
        exec: jest.fn().mockResolvedValue([match1, match2]),
      });

      const result: any = await service.deleteMemory(userId1, { text: 'budget' });
      expect(result.ambiguous).toBe(true);
      expect(result.matches.length).toBe(2);
    });
  });
});
