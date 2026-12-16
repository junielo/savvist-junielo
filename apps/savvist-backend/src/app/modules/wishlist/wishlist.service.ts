import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { TransactionService } from '../../database/transaction.service';
import { RecordLogsService } from '../record-logs/record-logs.service';
import { CreateWishlistDto } from './dto/create-wishlist.dto';
import { UpdateWishlistDto } from './dto/update-wishlist.dto';
import { CreateWishlistContextDto } from './dto/create-wishlist-context.dto';
import { CreateWishlistBatchDto } from './dto/create-wishlist-batch.dto';
import { WishlistItem, WishlistDocument } from './schemas/wishlist.schema';
import { WishlistContext, WishlistContextDocument } from './schemas/wishlist-context.schema';

const PRIORITY_WEIGHTS: Record<string, number> = {
  asap: 1,
  priority: 2,
  important: 3,
  normal: 4,
  peripheral: 5,
};

function normalizePriority(val?: string): string | undefined {
  if (!val) return undefined;
  const lower = val.toLowerCase();
  const valid = ['asap', 'priority', 'important', 'normal', 'peripheral'];
  if (valid.includes(lower)) {
    return lower;
  }
  return undefined;
}

@Injectable()
export class WishlistService {
  private readonly logger = new Logger(WishlistService.name);

  constructor(
    @InjectModel(WishlistItem.name)
    private readonly wishlistModel: Model<WishlistDocument>,
    @InjectModel(WishlistContext.name)
    private readonly wishlistContextModel: Model<WishlistContextDocument>,
    private readonly transactionService: TransactionService,
    private readonly recordLogsService: RecordLogsService,
  ) {}

  async findAllContexts(userId: Types.ObjectId): Promise<WishlistContext[]> {
    return this.wishlistContextModel.find({ userId }).sort({ createdAt: -1 }).lean();
  }

  async createContext(userId: Types.ObjectId, dto: CreateWishlistContextDto): Promise<WishlistContext> {
    const existing = await this.wishlistContextModel.findOne({
      userId,
      name: { $regex: new RegExp(`^${dto.name.trim()}$`, 'i') },
    });
    if (existing) {
      return existing.toObject();
    }

    const created = await this.wishlistContextModel.create({
      userId,
      name: dto.name.trim(),
      description: dto.description?.trim() || null,
    });
    this.logger.log(`Created wishlist context "${dto.name}" for user ${userId}`);
    return created.toObject();
  }

  async removeContext(userId: Types.ObjectId, id: Types.ObjectId): Promise<{ deleted: boolean; _id: string }> {
    const context = await this.wishlistContextModel.findOneAndDelete({ _id: id, userId }).lean();
    if (!context) {
      throw new NotFoundException(`Wishlist context with id "${id}" not found`);
    }
    // Also unassign or remove items in this context
    await this.wishlistModel.updateMany({ userId, contextId: id }, { $set: { contextId: null } });

    this.logger.log(`Deleted wishlist context ${id} for user ${userId}`);
    return { deleted: true, _id: id.toString() };
  }

  async findAll(userId: Types.ObjectId): Promise<WishlistItem[]> {
    const items = await this.wishlistModel.find({ userId }).lean();

    return items.sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'pending' ? -1 : 1;
      }
      const weightA = PRIORITY_WEIGHTS[a.priority] ?? 4;
      const weightB = PRIORITY_WEIGHTS[b.priority] ?? 4;
      if (weightA !== weightB) {
        return weightA - weightB;
      }
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });
  }

  async findOne(userId: Types.ObjectId, id: Types.ObjectId): Promise<WishlistItem> {
    const item = await this.wishlistModel.findOne({ _id: id, userId }).lean();
    if (!item) {
      throw new NotFoundException(`Wishlist item with id "${id}" not found`);
    }
    return item;
  }

  async create(userId: Types.ObjectId, dto: CreateWishlistDto & { contextId?: Types.ObjectId | null }): Promise<WishlistItem> {
    const rawPriority = dto.priority ?? dto.type;
    const priority = rawPriority ? normalizePriority(rawPriority) : 'normal';

    if (rawPriority && !priority) {
      throw new BadRequestException('Invalid priority or type');
    }

    const contextId = dto.contextId ?? null;

    if (priority === 'asap' || priority === 'priority') {
      const existing = await this.wishlistModel.findOne({
        userId,
        contextId,
        priority,
        status: 'pending',
      });
      if (existing) {
        throw new ConflictException(`A "${priority}" priority wishlist item already exists in this context`);
      }
    }

    const created = await this.wishlistModel.create({
      userId,
      contextId,
      name: dto.name,
      amount: dto.amount,
      priority: priority ?? 'normal',
      description: dto.description?.trim() || null,
      status: 'pending',
      purchasedAt: null,
    });

    this.logger.log(`Created wishlist item "${dto.name}" for user ${userId}`);
    return created.toObject();
  }

  async createBatch(userId: Types.ObjectId, dto: CreateWishlistBatchDto): Promise<{ context: WishlistContext; items: WishlistItem[] }> {
    return this.transactionService.run(async (session) => {
      // Find or create context
      let context = await this.wishlistContextModel.findOne({
        userId,
        name: { $regex: new RegExp(`^${dto.contextName.trim()}$`, 'i') },
      }).session(session);

      if (!context) {
        const createdContexts = await this.wishlistContextModel.create(
          [{
            userId,
            name: dto.contextName.trim(),
            description: dto.contextDescription?.trim() || null,
          }],
          { session },
        );
        context = createdContexts[0];
      }

      const contextId = context._id;

      // Check priorities within batch and against existing pending items in context
      const seenHighPriorities = new Set<string>();
      for (const itemDto of dto.items) {
        const rawPrio = itemDto.priority ?? itemDto.type;
        const prio = rawPrio ? normalizePriority(rawPrio) : 'normal';
        if ((prio === 'asap' || prio === 'priority')) {
          if (seenHighPriorities.has(prio)) {
            throw new ConflictException(`Duplicate "${prio}" priority items in batch for the same context`);
          }
          seenHighPriorities.add(prio);

          const existing = await this.wishlistModel.findOne({
            userId,
            contextId,
            priority: prio,
            status: 'pending',
          }).session(session);

          if (existing) {
            throw new ConflictException(`A "${prio}" priority wishlist item already exists in context "${context.name}"`);
          }
        }
      }

      const createdItems: WishlistItem[] = [];
      for (const itemDto of dto.items) {
        const rawPriority = itemDto.priority ?? itemDto.type;
        const priority = rawPriority ? normalizePriority(rawPriority) : 'normal';

        const doc = await this.wishlistModel.create(
          [{
            userId,
            contextId,
            name: itemDto.name,
            amount: itemDto.amount,
            priority: priority ?? 'normal',
            description: itemDto.description?.trim() || null,
            status: 'pending',
            purchasedAt: null,
          }],
          { session },
        );
        createdItems.push(doc[0].toObject());
      }

      this.logger.log(`Created batch of ${createdItems.length} wishlist items under context "${context.name}" for user ${userId}`);
      return { context: context.toObject(), items: createdItems };
    });
  }

  async update(
    userId: Types.ObjectId,
    id: Types.ObjectId,
    dto: UpdateWishlistDto,
  ): Promise<WishlistItem> {
    const item = await this.wishlistModel.findOne({ _id: id, userId });
    if (!item) {
      throw new NotFoundException(`Wishlist item with id "${id}" not found`);
    }

    if (dto.name !== undefined) item.name = dto.name;
    if (dto.amount !== undefined) item.amount = dto.amount;
    if (dto.description !== undefined) item.description = dto.description?.trim() || null;

    const rawPriority = dto.priority ?? dto.type;
    if (rawPriority !== undefined) {
      const priority = normalizePriority(rawPriority);
      if (!priority) {
        throw new BadRequestException('Invalid priority or type');
      }
      if ((priority === 'asap' || priority === 'priority') && item.priority !== priority) {
        const existing = await this.wishlistModel.findOne({
          userId,
          contextId: item.contextId ?? null,
          priority,
          status: 'pending',
          _id: { $ne: id },
        });
        if (existing) {
          throw new ConflictException(`A "${priority}" priority wishlist item already exists in this context`);
        }
      }
      item.priority = priority;
    }

    if (dto.status !== undefined) {
      if (dto.status === 'purchased' && item.status !== 'purchased') {
        item.status = 'purchased';
        item.purchasedAt = new Date();
      } else if (dto.status === 'pending' && item.status !== 'pending') {
        item.status = 'pending';
        item.purchasedAt = null;
      }
    }

    const updated = await item.save();
    this.logger.log(`Updated wishlist item ${id} for user ${userId}`);
    return updated.toObject();
  }

  async updateType(
    userId: Types.ObjectId,
    id: Types.ObjectId,
    priorityOrType: string,
  ): Promise<WishlistItem> {
    const priority = normalizePriority(priorityOrType);
    if (!priority) {
      throw new BadRequestException('Invalid priority or type');
    }

    const item = await this.wishlistModel.findOne({ _id: id, userId });
    if (!item) {
      throw new NotFoundException(`Wishlist item with id "${id}" not found`);
    }

    if ((priority === 'asap' || priority === 'priority') && item.priority !== priority) {
      const existing = await this.wishlistModel.findOne({
        userId,
        contextId: item.contextId ?? null,
        priority,
        status: 'pending',
        _id: { $ne: id },
      });
      if (existing) {
        throw new ConflictException(`A "${priority}" priority wishlist item already exists in this context`);
      }
    }

    item.priority = priority;
    const updated = await item.save();
    this.logger.log(`Updated wishlist item type/priority ${id} for user ${userId}`);
    return updated.toObject();
  }

  async remove(
    userId: Types.ObjectId,
    id: Types.ObjectId,
  ): Promise<{ deleted: boolean; _id: string }> {
    const item = await this.wishlistModel.findOneAndDelete({ _id: id, userId }).lean();
    if (!item) {
      throw new NotFoundException(`Wishlist item with id "${id}" not found`);
    }

    this.logger.log(`Deleted wishlist item ${id} for user ${userId}`);
    return { deleted: true, _id: id.toString() };
  }

  async purchase(userId: Types.ObjectId, id: Types.ObjectId): Promise<WishlistItem> {
    return this.transactionService.run(async (session) => {
      const item = await this.wishlistModel.findOne({ _id: id, userId }).session(session);
      if (!item) {
        throw new NotFoundException(`Wishlist item with id "${id}" not found`);
      }

      if (item.status === 'purchased') {
        throw new ConflictException(`Wishlist item with id "${id}" is already purchased`);
      }

      item.status = 'purchased';
      item.purchasedAt = new Date();
      await item.save({ session });

      await this.recordLogsService.create(
        {
          userId,
          name: item.name,
          amount: item.amount,
          recordType: 'wishlist',
          action: 'paid',
          date: new Date(),
          sourceCollection: 'wishlistItems',
          sourceId: item._id,
        },
        session,
      );

      this.logger.log(`Purchased wishlist item ${id} for user ${userId}`);
      return item.toObject();
    });
  }

  async undoPurchase(userId: Types.ObjectId, id: Types.ObjectId): Promise<WishlistItem> {
    return this.transactionService.run(async (session) => {
      const item = await this.wishlistModel.findOne({ _id: id, userId }).session(session);
      if (!item) {
        throw new NotFoundException(`Wishlist item with id "${id}" not found`);
      }

      if (item.status !== 'purchased') {
        throw new ConflictException(`Wishlist item with id "${id}" is not purchased`);
      }

      item.status = 'pending';
      item.purchasedAt = null;
      await item.save({ session });

      await this.recordLogsService.create(
        {
          userId,
          name: item.name,
          amount: item.amount,
          recordType: 'wishlist',
          action: 'adjusted',
          date: new Date(),
          sourceCollection: 'wishlistItems',
          sourceId: item._id,
        },
        session,
      );

      this.logger.log(`Undo purchase for wishlist item ${id} for user ${userId}`);
      return item.toObject();
    });
  }
}
