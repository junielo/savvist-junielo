import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type AgentMemorySource = 'explicit' | 'inferred';
export type AgentMemoryDocument = HydratedDocument<AgentMemory>;

@Schema({ collection: 'agentMemories', timestamps: true, versionKey: false })
export class AgentMemory {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, minlength: 1, maxlength: 60 })
  key!: string;

  @Prop({ type: String, required: true, trim: true, minlength: 1, maxlength: 300 })
  value!: string;

  @Prop({ type: String, trim: true, maxlength: 50, default: null })
  category?: string | null;

  @Prop({ type: String, enum: ['explicit', 'inferred'], default: 'explicit', required: true })
  source?: AgentMemorySource;

  @Prop({ type: Date, default: null })
  expiresAt?: Date | null;

  @Prop({ type: Date, default: null })
  lastUsedAt?: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const AgentMemorySchema = SchemaFactory.createForClass(AgentMemory);

AgentMemorySchema.index({ userId: 1, key: 1 }, { unique: true });
AgentMemorySchema.index({ userId: 1, updatedAt: -1 });
AgentMemorySchema.index({ userId: 1, source: 1, lastUsedAt: 1, updatedAt: 1 });
AgentMemorySchema.index({ userId: 1, expiresAt: 1 });
