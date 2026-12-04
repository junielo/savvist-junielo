import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type WishlistContextDocument = HydratedDocument<WishlistContext>;

@Schema({ collection: 'wishlistContexts', timestamps: true, versionKey: false })
export class WishlistContext {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, minlength: 1, maxlength: 100 })
  name!: string;

  @Prop({ type: String, trim: true, default: null })
  description?: string | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const WishlistContextSchema = SchemaFactory.createForClass(WishlistContext);
WishlistContextSchema.index({ userId: 1, name: 1 }, { unique: true });
