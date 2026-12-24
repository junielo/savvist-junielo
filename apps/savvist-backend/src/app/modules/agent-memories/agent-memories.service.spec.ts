import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import {
  AgentMemoriesService,
  MAX_INFERRED_MEMORIES,
  MAX_TOTAL_MEMORIES,
} from './agent-memories.service';
import { AgentMemory } from './schemas/agent-memory.schema';

describe('AgentMemoriesService', () => {
  let service: AgentMemoriesService;
  let mockAgentMemoryModel: any;

  const userId1 = new Types.ObjectId('665f1c2a9b1e8a0012a1b001');
  const memoryId = new Types.ObjectId('665f1c2a9b1e8a0012a2c001');

  beforeEach(async () => {
    mockAgentMemoryModel = {
      find: jest.fn(),
      findOne: jest.fn(),
      findOneAndUpdate: jest.fn(),
      findOneAndDelete: jest.fn(),
      countDocuments: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ deletedCount: 0 }),
      updateMany: jest.fn().mockResolvedValue({ modifiedCount: 0 }),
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
    it('should create or upsert an explicit memory successfully', async () => {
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
          source: 'explicit',
          expiresAt: null,
          lastUsedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      });

      const result = await service.createMemory(userId1, dto);
      expect(result).toBeDefined();
      expect(result.key).toBe('weekend_spending');
      expect(result.value).toBe(dto.content);
      expect(result.source).toBe('explicit');
      expect(mockAgentMemoryModel.findOneAndUpdate).toHaveBeenCalledWith(
        { userId: userId1, key: 'weekend_spending' },
        expect.objectContaining({
          $set: expect.objectContaining({ source: 'explicit', expiresAt: null }),
        }),
        { upsert: true, new: true },
      );
    });

    it('should reject empty or whitespace-only content', async () => {
      await expect(service.createMemory(userId1, { content: '   ' })).rejects.toThrow(BadRequestException);
      await expect(service.createMemory(userId1, { value: '' })).rejects.toThrow(BadRequestException);
    });

    it('should reject content exceeding 300 characters', async () => {
      const longContent = 'a'.repeat(301);
      await expect(service.createMemory(userId1, { content: longContent })).rejects.toThrow(BadRequestException);
    });

    it('should reject creation when user has reached 50 explicit memories limit', async () => {
      mockAgentMemoryModel.countDocuments.mockResolvedValue(MAX_TOTAL_MEMORIES);
      mockAgentMemoryModel.findOne.mockResolvedValue(null);
      mockAgentMemoryModel.findOneAndDelete.mockResolvedValue(null);

      await expect(
        service.createMemory(userId1, { key: 'new_key', content: 'New memory' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should evict oldest/LRU inferred memory to make room for explicit memory at 50 cap', async () => {
      mockAgentMemoryModel.countDocuments.mockResolvedValue(MAX_TOTAL_MEMORIES);
      mockAgentMemoryModel.findOne.mockResolvedValue(null);
      mockAgentMemoryModel.findOneAndDelete.mockResolvedValue({
        _id: new Types.ObjectId(),
        key: 'old_inferred',
        source: 'inferred',
      });
      mockAgentMemoryModel.findOneAndUpdate.mockResolvedValue({
        toObject: () => ({
          _id: memoryId,
          userId: userId1,
          key: 'new_explicit',
          value: 'Explicit note',
          source: 'explicit',
        }),
      });

      const result = await service.createMemory(userId1, {
        key: 'new_explicit',
        content: 'Explicit note',
      });

      expect(mockAgentMemoryModel.findOneAndDelete).toHaveBeenCalledWith(
        { userId: userId1, source: 'inferred' },
        { sort: { lastUsedAt: 1, updatedAt: 1, createdAt: 1 } },
      );
      expect(result.key).toBe('new_explicit');
    });
  });

  describe('upsertInferredMemory', () => {
    it('should create a new inferred memory with optional expiresAt', async () => {
      const expiresAt = new Date('2027-01-01T23:59:59.999Z');
      mockAgentMemoryModel.findOne.mockResolvedValue(null);
      mockAgentMemoryModel.countDocuments.mockResolvedValueOnce(2).mockResolvedValueOnce(5);
      mockAgentMemoryModel.findOneAndUpdate.mockResolvedValue({
        toObject: () => ({
          _id: memoryId,
          userId: userId1,
          key: 'japan_goal',
          value: 'Saving 100k for Japan trip',
          category: 'goal',
          source: 'inferred',
          expiresAt,
        }),
      });

      const res = await service.upsertInferredMemory(userId1, {
        key: 'japan_goal',
        value: 'Saving 100k for Japan trip',
        category: 'goal',
        expiresAt,
      });

      expect(res.status).toBe('created');
      expect(res.memory?.source).toBe('inferred');
      expect(res.memory?.expiresAt).toEqual(expiresAt);
    });

    it('should NEVER overwrite an existing explicit memory', async () => {
      mockAgentMemoryModel.findOne.mockResolvedValue({
        _id: memoryId,
        userId: userId1,
        key: 'wishlist_default',
        value: 'Explicit user rule',
        source: 'explicit',
      });

      const res = await service.upsertInferredMemory(userId1, {
        key: 'wishlist_default',
        value: 'Inferred override attempt',
      });

      expect(res.status).toBe('skipped_explicit');
      expect(res.memory).toBeNull();
      expect(mockAgentMemoryModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('should treat legacy memories without source as explicit and protect them', async () => {
      mockAgentMemoryModel.findOne.mockResolvedValue({
        _id: memoryId,
        userId: userId1,
        key: 'legacy_key',
        value: 'Legacy explicit memory',
      });

      const res = await service.upsertInferredMemory(userId1, {
        key: 'legacy_key',
        value: 'Attempted overwrite',
      });

      expect(res.status).toBe('skipped_explicit');
      expect(mockAgentMemoryModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('should update an existing inferred memory in place', async () => {
      mockAgentMemoryModel.findOne.mockResolvedValue({
        _id: memoryId,
        userId: userId1,
        key: 'japan_goal',
        value: 'Saving 80k for Japan',
        source: 'inferred',
      });
      mockAgentMemoryModel.findOneAndUpdate.mockResolvedValue({
        toObject: () => ({
          _id: memoryId,
          userId: userId1,
          key: 'japan_goal',
          value: 'Saving 100k for Japan',
          source: 'inferred',
        }),
      });

      const res = await service.upsertInferredMemory(userId1, {
        key: 'japan_goal',
        value: 'Saving 100k for Japan',
        category: 'goal',
      });

      expect(res.status).toBe('updated');
      expect(res.memory?.value).toBe('Saving 100k for Japan');
    });

    it('should evict the oldest/LRU inferred memory instead of throwing when inferred cap is reached', async () => {
      mockAgentMemoryModel.findOne.mockResolvedValue(null);
      mockAgentMemoryModel.countDocuments
        .mockResolvedValueOnce(MAX_INFERRED_MEMORIES)
        .mockResolvedValueOnce(MAX_INFERRED_MEMORIES + 5);
      mockAgentMemoryModel.findOneAndDelete.mockResolvedValue({
        _id: new Types.ObjectId(),
        key: 'stale_inferred',
        source: 'inferred',
      });
      mockAgentMemoryModel.findOneAndUpdate.mockResolvedValue({
        toObject: () => ({
          _id: memoryId,
          key: 'fresh_inferred',
          value: 'Fresh preference',
          source: 'inferred',
        }),
      });

      const res = await service.upsertInferredMemory(userId1, {
        key: 'fresh_inferred',
        value: 'Fresh preference',
      });

      expect(mockAgentMemoryModel.findOneAndDelete).toHaveBeenCalledWith(
        { userId: userId1, source: 'inferred' },
        { sort: { lastUsedAt: 1, updatedAt: 1, createdAt: 1 } },
      );
      expect(res.status).toBe('created');
    });

    it('should never evict explicit memories when total cap is full of explicit records', async () => {
      mockAgentMemoryModel.findOne.mockResolvedValue(null);
      mockAgentMemoryModel.countDocuments
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(MAX_TOTAL_MEMORIES);

      const res = await service.upsertInferredMemory(userId1, {
        key: 'fresh_inferred',
        value: 'Should skip without throwing',
      });

      expect(res.status).toBe('skipped_cap');
      expect(res.memory).toBeNull();
      expect(mockAgentMemoryModel.findOneAndDelete).not.toHaveBeenCalled();
      expect(mockAgentMemoryModel.findOneAndUpdate).not.toHaveBeenCalled();
    });
  });

  describe('deleteInferredMemory', () => {
    it('should delete an inferred memory', async () => {
      mockAgentMemoryModel.findOne.mockResolvedValue({
        _id: memoryId,
        userId: userId1,
        key: 'temp_goal',
        value: 'Old goal',
        source: 'inferred',
      });
      mockAgentMemoryModel.findOneAndDelete.mockResolvedValue({
        toObject: () => ({ _id: memoryId, key: 'temp_goal', value: 'Old goal', source: 'inferred' }),
      });

      const res = await service.deleteInferredMemory(userId1, 'temp_goal');
      expect(res.status).toBe('deleted');
      expect(res.deleted?.key).toBe('temp_goal');
    });

    it('should refuse to delete an explicit memory', async () => {
      mockAgentMemoryModel.findOne.mockResolvedValue({
        _id: memoryId,
        userId: userId1,
        key: 'explicit_rule',
        value: 'Keep this',
        source: 'explicit',
      });

      const res = await service.deleteInferredMemory(userId1, 'explicit_rule');
      expect(res.status).toBe('skipped_explicit');
      expect(mockAgentMemoryModel.findOneAndDelete).not.toHaveBeenCalled();
    });
  });

  describe('touchMemories', () => {
    it('should update lastUsedAt for deduplicated keys', async () => {
      const now = new Date('2026-12-25T00:00:00.000Z');
      mockAgentMemoryModel.updateMany.mockResolvedValue({ modifiedCount: 2 });

      const count = await service.touchMemories(userId1, ['k1', 'k2', 'k1', '  '], now);
      expect(count).toBe(2);
      expect(mockAgentMemoryModel.updateMany).toHaveBeenCalledWith(
        { userId: userId1, key: { $in: ['k1', 'k2'] } },
        { $set: { lastUsedAt: now } },
      );
    });

    it('should skip DB update when keys list is empty', async () => {
      const count = await service.touchMemories(userId1, []);
      expect(count).toBe(0);
      expect(mockAgentMemoryModel.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('listMemories', () => {
    it('should exclude expired memories by default and combine search filter cleanly', async () => {
      const now = new Date('2026-12-25T00:00:00.000Z');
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

      const result = await service.listMemories(userId1, { search: 'v1', limit: 10, now });
      expect(result.count).toBe(1);
      expect(result.memories.length).toBe(1);
      expect(mockAgentMemoryModel.find).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: userId1,
          $and: expect.arrayContaining([
            {
              $or: [
                { expiresAt: null },
                { expiresAt: { $exists: false } },
                { expiresAt: { $gt: now } },
              ],
            },
          ]),
        }),
      );
    });

    it('should include expired memories when includeExpired is true', async () => {
      const queryChain = {
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([]),
      };
      mockAgentMemoryModel.find.mockReturnValue(queryChain);
      mockAgentMemoryModel.countDocuments.mockResolvedValue(0);

      await service.listMemories(userId1, { includeExpired: true });
      expect(mockAgentMemoryModel.find).toHaveBeenCalledWith({ userId: userId1 });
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
