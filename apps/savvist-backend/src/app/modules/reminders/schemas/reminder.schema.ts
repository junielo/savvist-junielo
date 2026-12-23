import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type ReminderDocument = HydratedDocument<Reminder>;

export class PartialPaymentItem {
  @Prop({ type: MongooseSchema.Types.ObjectId, default: () => new Types.ObjectId() })
  _id!: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 0.01 })
  amount!: number;

  @Prop({ type: Date, required: true })
  date!: Date;
}

export const PartialPaymentItemSchema = SchemaFactory.createForClass(PartialPaymentItem);

export class ReminderNoteItem {
  @Prop({ type: MongooseSchema.Types.ObjectId, default: () => new Types.ObjectId() })
  _id!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, minlength: 1, maxlength: 1000 })
  text!: string;

  @Prop({ type: Date, required: true, default: () => new Date() })
  createdAt!: Date;
}

export const ReminderNoteItemSchema = SchemaFactory.createForClass(ReminderNoteItem);

@Schema({ collection: 'reminders', timestamps: true, versionKey: false })
export class Reminder {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, minlength: 1, maxlength: 200 })
  description!: string;

  @Prop({ type: String, trim: true, maxlength: 100, default: null })
  counterparty?: string | null;

  @Prop({ type: Number, required: true, min: 0.01 })
  amount!: number;

  @Prop({
    type: String,
    enum: ['payable', 'receivable'],
    required: true,
  })
  type!: 'payable' | 'receivable';

  @Prop({
    type: String,
    enum: ['pending', 'done', 'cancelled'],
    default: 'pending',
    required: true,
  })
  status!: 'pending' | 'done' | 'cancelled';

  @Prop({ type: [Date], required: true, default: [] })
  scheduledDates!: Date[];

  @Prop({ type: Date, required: true, index: true })
  scheduledDate!: Date;

  @Prop({ type: [PartialPaymentItemSchema], default: [] })
  partialPayments!: PartialPaymentItem[];

  @Prop({ type: [ReminderNoteItemSchema], default: [] })
  notes!: ReminderNoteItem[];

  @Prop({ type: Date, default: null })
  completedAt?: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ReminderSchema = SchemaFactory.createForClass(Reminder);

ReminderSchema.index({ userId: 1, type: 1, status: 1, scheduledDate: 1 });
ReminderSchema.index({ userId: 1, status: 1 });
ReminderSchema.index({ userId: 1, scheduledDate: 1 });
