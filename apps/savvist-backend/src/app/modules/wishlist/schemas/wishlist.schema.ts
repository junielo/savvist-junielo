/* eslint-disable @typescript-eslint/no-explicit-any */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type WishlistDocument = HydratedDocument<WishlistItem>;

@Schema({ collection: 'wishlistItems', timestamps: true, versionKey: false })
export class WishlistItem {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'WishlistContext', default: null, index: true })
  contextId?: Types.ObjectId | null;

  @Prop({ type: String, required: true, trim: true, minlength: 1, maxlength: 80 })
  name!: string;

  @Prop({ type: String, trim: true, default: null })
  description?: string | null;

  @Prop({ type: String, trim: true, default: null })
  category?: string | null;

  @Prop({ type: Number, required: true, min: 0.01 })
  amount!: number;

  @Prop({ type: Number, default: 1, min: 1 })
  quantity!: number;

  @Prop({ type: Number, default: null })
  minPrice?: number | null;

  @Prop({ type: Number, default: null })
  maxPrice?: number | null;

  @Prop({
    type: String,
    enum: ['new', 'used', 'refurbished'],
    default: 'new',
  })
  condition?: string;

  @Prop({ type: Date, default: null })
  priceCheckedAt?: Date | null;

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  sources?: any[];

  @Prop({
    type: String,
    enum: ['asap', 'priority', 'important', 'normal', 'peripheral'],
    default: 'normal',
    required: true,
  })
  priority!: string;

  @Prop({
    type: String,
    enum: ['pending', 'purchased'],
    default: 'pending',
    required: true,
  })
  status!: string;

  @Prop({ type: Date, default: null })
  purchasedAt?: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const WishlistSchema = SchemaFactory.createForClass(WishlistItem);

WishlistSchema.index({ userId: 1, status: 1, priority: 1 });
// Task 1.3: replace unique partial index { userId, priority } with { userId, contextId, priority }
WishlistSchema.index(
  { userId: 1, contextId: 1, priority: 1 },
  { unique: true, partialFilterExpression: { priority: { $in: ['asap', 'priority'] }, status: 'pending' } },
);
