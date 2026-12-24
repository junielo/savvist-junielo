import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AgentMemory, AgentMemoryDocument } from './schemas/agent-memory.schema';

@Injectable()
export class AgentMemoriesService {
  constructor(
    @InjectModel(AgentMemory.name)
    private readonly agentMemoryModel: Model<AgentMemoryDocument>,
  ) {}

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60);
  }

  async createMemory(
    userId: Types.ObjectId,
    dto: { key?: string; content?: string; value?: string; category?: string },
  ) {
    const rawValue = dto.value ?? dto.content ?? '';
    const value = rawValue.trim();

    if (!value) {
      throw new BadRequestException('Memory content cannot be empty');
    }
    if (value.length > 300) {
      throw new BadRequestException('Memory content exceeds maximum length of 300 characters');
    }

    let key = (dto.key ?? '').trim();
    if (!key) {
      key = this.slugify(value);
      if (!key) {
        key = `mem_${Date.now()}`;
      }
    }
    if (key.length > 60) {
      key = key.slice(0, 60);
    }

    const category = dto.category?.trim() || null;

    // Check existing count for user
    const count = await this.agentMemoryModel.countDocuments({ userId });
    const existingByKey = await this.agentMemoryModel.findOne({ userId, key });

    if (!existingByKey && count >= 50) {
      throw new BadRequestException('Maximum limit of 50 memories reached per user');
    }

    // Upsert by userId and key
    const updated = await this.agentMemoryModel.findOneAndUpdate(
      { userId, key },
      { $set: { value, category, updatedAt: new Date() }, $setOnInsert: { userId, key, createdAt: new Date() } },
      { upsert: true, new: true },
    );

    return updated ? updated.toObject() : null;
  }

  async listMemories(
    userId: Types.ObjectId,
    filter?: { search?: string; limit?: number },
  ) {
    const query: any = { userId };
    if (filter?.search) {
      const searchStr = filter.search.trim();
      if (searchStr) {
        const regex = new RegExp(searchStr, 'i');
        query.$or = [
          { value: regex },
          { key: regex },
          { category: regex },
        ];
      }
    }

    const limit = Math.min(filter?.limit ?? 50, 100);
    const memories = await this.agentMemoryModel
      .find(query)
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(limit)
      .exec();

    const count = await this.agentMemoryModel.countDocuments({ userId });

    return {
      count,
      memories: memories.map((m) => m.toObject()),
    };
  }

  async deleteMemory(
    userId: Types.ObjectId,
    query: { id?: string; key?: string; text?: string; forgetAll?: boolean },
  ) {
    if (query.forgetAll) {
      const result = await this.agentMemoryModel.deleteMany({ userId });
      return { deletedCount: result.deletedCount ?? 0 };
    }

    if (query.id) {
      let objectId: Types.ObjectId;
      try {
        objectId = new Types.ObjectId(query.id);
      } catch {
        throw new BadRequestException('Invalid memory ID format');
      }
      const deleted = await this.agentMemoryModel.findOneAndDelete({ _id: objectId, userId });
      if (!deleted) {
        throw new NotFoundException('Memory not found');
      }
      return { deleted: deleted.toObject() };
    }

    if (query.key) {
      const cleanedKey = query.key.trim();
      const deleted = await this.agentMemoryModel.findOneAndDelete({ userId, key: cleanedKey });
      if (!deleted) {
        throw new NotFoundException(`Memory with key "${cleanedKey}" not found`);
      }
      return { deleted: deleted.toObject() };
    }

    if (query.text) {
      const searchStr = query.text.trim();
      const regex = new RegExp(searchStr, 'i');
      const matches = await this.agentMemoryModel.find({
        userId,
        $or: [{ value: regex }, { key: regex }, { category: regex }],
      }).exec();

      if (matches.length === 0) {
        throw new NotFoundException(`No memory matching "${searchStr}" found`);
      }

      if (matches.length > 1) {
        return {
          ambiguous: true,
          message: `Found ${matches.length} matching memories for "${searchStr}". Please specify which one to forget or provide the exact key.`,
          matches: matches.map((m: any) => (typeof m.toObject === 'function' ? m.toObject() : m)),
        };
      }

      const deleted = await this.agentMemoryModel.findOneAndDelete({ _id: matches[0]._id, userId });
      return { deleted: deleted?.toObject() };
    }

    throw new BadRequestException('Please specify memory id, key, text match, or forgetAll');
  }
}
