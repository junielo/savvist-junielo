import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AgentMemory, AgentMemoryDocument } from './schemas/agent-memory.schema';

export const MAX_TOTAL_MEMORIES = 50;
export const MAX_INFERRED_MEMORIES = 25;

export interface InferredMemoryUpsertResult {
  status: 'created' | 'updated' | 'skipped_explicit' | 'skipped_cap';
  memory: Record<string, any> | null;
}

export interface InferredMemoryDeleteResult {
  status: 'deleted' | 'not_found' | 'skipped_explicit';
  deleted: Record<string, any> | null;
}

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

  private normalizeKey(rawKey: string | undefined, fallbackValue: string): string {
    let key = (rawKey ?? '').trim();
    if (!key) {
      key = this.slugify(fallbackValue);
      if (!key) {
        key = `mem_${Date.now()}`;
      }
    }
    if (key.length > 60) {
      key = key.slice(0, 60);
    }
    return key;
  }

  private activeExpiryClause(now: Date) {
    return {
      $or: [
        { expiresAt: null },
        { expiresAt: { $exists: false } },
        { expiresAt: { $gt: now } },
      ],
    };
  }

  private toPlain(doc: any) {
    if (!doc) return null;
    return typeof doc.toObject === 'function' ? doc.toObject() : doc;
  }

  async createMemory(
    userId: Types.ObjectId,
    dto: { key?: string; content?: string; value?: string; category?: string; expiresAt?: Date | null },
  ) {
    const rawValue = dto.value ?? dto.content ?? '';
    const value = rawValue.trim();

    if (!value) {
      throw new BadRequestException('Memory content cannot be empty');
    }
    if (value.length > 300) {
      throw new BadRequestException('Memory content exceeds maximum length of 300 characters');
    }

    const key = this.normalizeKey(dto.key, value);
    const category = dto.category?.trim().slice(0, 50) || null;
    const expiresAt = dto.expiresAt ?? null;
    const now = new Date();

    // Check existing count for user
    const count = await this.agentMemoryModel.countDocuments({ userId });
    const existingByKey = await this.agentMemoryModel.findOne({ userId, key });

    if (!existingByKey && count >= MAX_TOTAL_MEMORIES) {
      // Reserve room for explicit memories by evicting the oldest/LRU inferred memory if one exists.
      const evicted = await this.agentMemoryModel.findOneAndDelete(
        { userId, source: 'inferred' },
        { sort: { lastUsedAt: 1, updatedAt: 1, createdAt: 1 } },
      );
      if (!evicted) {
        throw new BadRequestException(`Maximum limit of ${MAX_TOTAL_MEMORIES} memories reached per user`);
      }
    }

    // Upsert by userId and key (explicit saves always set source='explicit')
    const updated = await this.agentMemoryModel.findOneAndUpdate(
      { userId, key },
      {
        $set: { value, category, source: 'explicit', expiresAt, updatedAt: now },
        $setOnInsert: { userId, key, lastUsedAt: null, createdAt: now },
      },
      { upsert: true, new: true },
    );

    return this.toPlain(updated);
  }

  async upsertInferredMemory(
    userId: Types.ObjectId,
    dto: {
      key?: string;
      value: string;
      category?: string | null;
      expiresAt?: Date | null;
      now?: Date;
    },
  ): Promise<InferredMemoryUpsertResult> {
    const value = (dto.value ?? '').trim();
    if (!value) {
      throw new BadRequestException('Memory content cannot be empty');
    }
    if (value.length > 300) {
      throw new BadRequestException('Memory content exceeds maximum length of 300 characters');
    }

    const key = this.normalizeKey(dto.key, value);
    const category = dto.category?.trim().slice(0, 50) || null;
    const expiresAt = dto.expiresAt ?? null;
    const now = dto.now ?? new Date();

    const existingByKey = await this.agentMemoryModel.findOne({ userId, key });
    if (existingByKey) {
      const existingSource = existingByKey.source ?? 'explicit';
      if (existingSource === 'explicit') {
        return { status: 'skipped_explicit', memory: null };
      }

      const updated = await this.agentMemoryModel.findOneAndUpdate(
        { userId, key, source: 'inferred' },
        { $set: { value, category, expiresAt, source: 'inferred', updatedAt: now } },
        { new: true },
      );
      return { status: 'updated', memory: this.toPlain(updated) };
    }

    // Reclaim any expired inferred memories before enforcing caps
    await this.agentMemoryModel.deleteMany({
      userId,
      source: 'inferred',
      expiresAt: { $ne: null, $lte: now },
    });

    const [inferredCount, totalCount] = await Promise.all([
      this.agentMemoryModel.countDocuments({ userId, source: 'inferred' }),
      this.agentMemoryModel.countDocuments({ userId }),
    ]);

    if (inferredCount >= MAX_INFERRED_MEMORIES || totalCount >= MAX_TOTAL_MEMORIES) {
      if (inferredCount === 0) {
        // Never evict explicit memories
        return { status: 'skipped_cap', memory: null };
      }
      const evicted = await this.agentMemoryModel.findOneAndDelete(
        { userId, source: 'inferred' },
        { sort: { lastUsedAt: 1, updatedAt: 1, createdAt: 1 } },
      );
      if (!evicted) {
        return { status: 'skipped_cap', memory: null };
      }
    }

    const created = await this.agentMemoryModel.findOneAndUpdate(
      { userId, key },
      {
        $set: { value, category, source: 'inferred', expiresAt, updatedAt: now },
        $setOnInsert: { userId, key, lastUsedAt: null, createdAt: now },
      },
      { upsert: true, new: true },
    );

    return { status: 'created', memory: this.toPlain(created) };
  }

  async deleteInferredMemory(
    userId: Types.ObjectId,
    key: string,
  ): Promise<InferredMemoryDeleteResult> {
    const cleanedKey = (key ?? '').trim();
    if (!cleanedKey) {
      return { status: 'not_found', deleted: null };
    }

    const existing = await this.agentMemoryModel.findOne({ userId, key: cleanedKey });
    if (!existing) {
      return { status: 'not_found', deleted: null };
    }

    if ((existing.source ?? 'explicit') === 'explicit') {
      return { status: 'skipped_explicit', deleted: null };
    }

    const deleted = await this.agentMemoryModel.findOneAndDelete({
      _id: existing._id,
      userId,
      source: 'inferred',
    });

    return { status: 'deleted', deleted: this.toPlain(deleted) };
  }

  async touchMemories(
    userId: Types.ObjectId,
    keys: string[],
    now = new Date(),
  ): Promise<number> {
    const uniqueKeys = [...new Set(keys.map((k) => k.trim()).filter(Boolean))];
    if (uniqueKeys.length === 0) return 0;

    const result = await this.agentMemoryModel.updateMany(
      { userId, key: { $in: uniqueKeys } },
      { $set: { lastUsedAt: now } },
    );
    return result?.modifiedCount ?? 0;
  }

  async listMemories(
    userId: Types.ObjectId,
    filter?: { search?: string; limit?: number; includeExpired?: boolean; now?: Date },
  ) {
    const now = filter?.now ?? new Date();
    const query: any = { userId };
    const andClauses: any[] = [];

    if (!filter?.includeExpired) {
      andClauses.push(this.activeExpiryClause(now));
    }

    if (filter?.search) {
      const searchStr = filter.search.trim();
      if (searchStr) {
        const regex = new RegExp(searchStr, 'i');
        andClauses.push({
          $or: [
            { value: regex },
            { key: regex },
            { category: regex },
          ],
        });
      }
    }

    if (andClauses.length > 0) {
      query.$and = andClauses;
    }

    const limit = Math.min(filter?.limit ?? MAX_TOTAL_MEMORIES, 100);
    const memories = await this.agentMemoryModel
      .find(query)
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(limit)
      .exec();

    const countQuery: any = filter?.includeExpired
      ? { userId }
      : { userId, ...this.activeExpiryClause(now) };
    const count = await this.agentMemoryModel.countDocuments(countQuery);

    return {
      count,
      memories: memories.map((m) => this.toPlain(m)),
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
      return { deleted: this.toPlain(deleted) };
    }

    if (query.key) {
      const cleanedKey = query.key.trim();
      const deleted = await this.agentMemoryModel.findOneAndDelete({ userId, key: cleanedKey });
      if (!deleted) {
        throw new NotFoundException(`Memory with key "${cleanedKey}" not found`);
      }
      return { deleted: this.toPlain(deleted) };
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
          matches: matches.map((m: any) => this.toPlain(m)),
        };
      }

      const deleted = await this.agentMemoryModel.findOneAndDelete({ _id: matches[0]._id, userId });
      return { deleted: this.toPlain(deleted) };
    }

    throw new BadRequestException('Please specify memory id, key, text match, or forgetAll');
  }
}
