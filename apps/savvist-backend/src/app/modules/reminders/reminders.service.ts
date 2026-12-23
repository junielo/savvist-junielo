import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Reminder, ReminderDocument } from './schemas/reminder.schema';
import { CreateReminderDto } from './dto/create-reminder.dto';
import { UpdateReminderDto } from './dto/update-reminder.dto';
import { RescheduleReminderDto } from './dto/reschedule-reminder.dto';
import { RecordPartialPaymentDto } from './dto/record-partial-payment.dto';
import { AddReminderNoteDto } from './dto/add-reminder-note.dto';
import { UpdateReminderStatusDto } from './dto/update-reminder-status.dto';
import { FilterRemindersDto } from './dto/filter-reminders.dto';

function dateOnly(d: Date | string): Date {
  const date = typeof d === 'string' ? new Date(d) : d;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

@Injectable()
export class RemindersService {
  constructor(
    @InjectModel(Reminder.name)
    private readonly reminderModel: Model<ReminderDocument>,
  ) {}

  private mapReminder(item: any) {
    const doc = typeof item.toObject === 'function' ? item.toObject() : item;
    const paidTotal = (doc.partialPayments || []).reduce(
      (sum: number, p: any) => sum + p.amount,
      0,
    );
    const remainingAmount = Math.max(0, doc.amount - paidTotal);
    const rescheduleCount = Math.max(0, (doc.scheduledDates || []).length - 1);
    const todayStart = dateOnly(new Date()).getTime();
    const schedTime = doc.scheduledDate ? dateOnly(doc.scheduledDate).getTime() : todayStart;
    const overdue = doc.status === 'pending' && schedTime < todayStart;
    return {
      ...doc,
      paidTotal,
      remainingAmount,
      rescheduleCount,
      overdue,
    };
  }

  async create(userId: Types.ObjectId, dto: CreateReminderDto) {
    const schedStart = dateOnly(dto.initialScheduledDate);
    const todayStart = dateOnly(new Date());
    if (schedStart < todayStart) {
      throw new BadRequestException('Initial scheduled date cannot be in the past');
    }

    const created = await this.reminderModel.create({
      userId,
      description: dto.description.trim(),
      counterparty: dto.counterparty?.trim() || null,
      amount: dto.amount,
      type: dto.type,
      status: 'pending',
      scheduledDates: [schedStart],
      scheduledDate: schedStart,
      partialPayments: [],
      notes: dto.initialNote
        ? [
            {
              _id: new Types.ObjectId(),
              text: dto.initialNote.trim(),
              createdAt: new Date(),
            },
          ]
        : [],
      completedAt: null,
    });
    return this.mapReminder(created.toObject());
  }

  async findAll(userId: Types.ObjectId, filterDto?: FilterRemindersDto) {
    const query: any = { userId };
    if (filterDto?.type) {
      query.type = filterDto.type;
    }
    if (filterDto?.status) {
      query.status = filterDto.status;
    }
    if (filterDto?.dueOnOrBefore) {
      const cutoff = dateOnly(filterDto.dueOnOrBefore);
      cutoff.setHours(23, 59, 59, 999);
      query.scheduledDate = { $lte: cutoff };
    }
    if (filterDto?.search) {
      const regex = new RegExp(filterDto.search.trim(), 'i');
      query.$or = [
        { description: regex },
        { counterparty: regex },
        { 'notes.text': regex },
      ];
    }

    let items = await this.reminderModel.find(query).lean();
    items.sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      const timeA = a.scheduledDate ? new Date(a.scheduledDate).getTime() : 0;
      const timeB = b.scheduledDate ? new Date(b.scheduledDate).getTime() : 0;
      return timeA - timeB;
    });

    if (filterDto?.limit) {
      items = items.slice(0, filterDto.limit);
    }

    return items.map((item) => this.mapReminder(item));
  }

  async findOne(userId: Types.ObjectId, id: Types.ObjectId) {
    const item = await this.reminderModel.findOne({ _id: id, userId }).lean();
    if (!item) {
      throw new NotFoundException(`Reminder with id "${id}" not found`);
    }
    return this.mapReminder(item);
  }

  async update(userId: Types.ObjectId, id: Types.ObjectId, dto: UpdateReminderDto) {
    const reminder = await this.reminderModel.findOne({ _id: id, userId });
    if (!reminder) {
      throw new NotFoundException(`Reminder with id "${id}" not found`);
    }

    if (dto.description !== undefined) {
      reminder.description = dto.description.trim();
    }
    if (dto.counterparty !== undefined) {
      reminder.counterparty = dto.counterparty?.trim() || null;
    }
    if (dto.type !== undefined) {
      reminder.type = dto.type;
    }
    if (dto.amount !== undefined) {
      const paidTotal = reminder.partialPayments.reduce((sum, p) => sum + p.amount, 0);
      if (dto.amount < paidTotal) {
        throw new BadRequestException('Total amount cannot be less than already paid total');
      }
      reminder.amount = dto.amount;
      if (reminder.status === 'pending' && dto.amount === paidTotal) {
        reminder.status = 'done';
        reminder.completedAt = new Date();
      }
    }

    const updated = await reminder.save();
    return this.mapReminder(updated.toObject());
  }

  async reschedule(userId: Types.ObjectId, id: Types.ObjectId, dto: RescheduleReminderDto) {
    const reminder = await this.reminderModel.findOne({ _id: id, userId });
    if (!reminder) {
      throw new NotFoundException(`Reminder with id "${id}" not found`);
    }
    if (reminder.status !== 'pending') {
      throw new BadRequestException('Only pending reminders can be rescheduled');
    }

    const newDate = dateOnly(dto.scheduledDate);
    const todayStart = dateOnly(new Date());
    if (newDate < todayStart) {
      throw new BadRequestException('Scheduled date cannot be in the past');
    }

    reminder.scheduledDates.push(newDate);
    reminder.scheduledDate = newDate;
    if (dto.note) {
      reminder.notes.push({
        _id: new Types.ObjectId(),
        text: dto.note.trim(),
        createdAt: new Date(),
      } as any);
    }

    const updated = await reminder.save();
    return this.mapReminder(updated.toObject());
  }

  async addPartialPayment(userId: Types.ObjectId, id: Types.ObjectId, dto: RecordPartialPaymentDto) {
    const reminder = await this.reminderModel.findOne({ _id: id, userId });
    if (!reminder) {
      throw new NotFoundException(`Reminder with id "${id}" not found`);
    }
    if (reminder.status === 'cancelled') {
      throw new BadRequestException('Cannot add payment to cancelled reminders');
    }

    const paidTotal = reminder.partialPayments.reduce((sum, p) => sum + p.amount, 0);
    if (paidTotal + dto.amount > reminder.amount) {
      throw new BadRequestException('Partial payment exceeds remaining balance (overpayment)');
    }

    const paymentDate = dto.date ? new Date(dto.date) : new Date();
    reminder.partialPayments.push({
      _id: new Types.ObjectId(),
      amount: dto.amount,
      date: paymentDate,
    } as any);

    const newPaidTotal = paidTotal + dto.amount;
    if (newPaidTotal >= reminder.amount) {
      reminder.status = 'done';
      reminder.completedAt = new Date();
    }

    const updated = await reminder.save();
    return this.mapReminder(updated.toObject());
  }

  async removePartialPayment(userId: Types.ObjectId, id: Types.ObjectId, paymentId: Types.ObjectId) {
    const reminder = await this.reminderModel.findOne({ _id: id, userId });
    if (!reminder) {
      throw new NotFoundException(`Reminder with id "${id}" not found`);
    }

    const index = reminder.partialPayments.findIndex((p) => p._id.equals(paymentId));
    if (index === -1) {
      throw new NotFoundException(`Partial payment with id "${paymentId}" not found`);
    }

    reminder.partialPayments.splice(index, 1);
    const newPaidTotal = reminder.partialPayments.reduce((sum, p) => sum + p.amount, 0);
    const remaining = reminder.amount - newPaidTotal;
    if (reminder.status === 'done' && remaining > 0) {
      reminder.status = 'pending';
      reminder.completedAt = null;
    }

    const updated = await reminder.save();
    return this.mapReminder(updated.toObject());
  }

  async addNote(userId: Types.ObjectId, id: Types.ObjectId, dto: AddReminderNoteDto) {
    const reminder = await this.reminderModel.findOne({ _id: id, userId });
    if (!reminder) {
      throw new NotFoundException(`Reminder with id "${id}" not found`);
    }

    reminder.notes.push({
      _id: new Types.ObjectId(),
      text: dto.text.trim(),
      createdAt: new Date(),
    } as any);

    const updated = await reminder.save();
    return this.mapReminder(updated.toObject());
  }

  async removeNote(userId: Types.ObjectId, id: Types.ObjectId, noteId: Types.ObjectId) {
    const reminder = await this.reminderModel.findOne({ _id: id, userId });
    if (!reminder) {
      throw new NotFoundException(`Reminder with id "${id}" not found`);
    }

    const index = reminder.notes.findIndex((n) => n._id.equals(noteId));
    if (index === -1) {
      throw new NotFoundException(`Note with id "${noteId}" not found`);
    }

    reminder.notes.splice(index, 1);
    const updated = await reminder.save();
    return this.mapReminder(updated.toObject());
  }

  async updateStatus(userId: Types.ObjectId, id: Types.ObjectId, dto: UpdateReminderStatusDto) {
    const reminder = await this.reminderModel.findOne({ _id: id, userId });
    if (!reminder) {
      throw new NotFoundException(`Reminder with id "${id}" not found`);
    }

    reminder.status = dto.status;
    if (dto.status === 'done') {
      reminder.completedAt = new Date();
    } else {
      reminder.completedAt = null;
    }

    const updated = await reminder.save();
    return this.mapReminder(updated.toObject());
  }

  async remove(userId: Types.ObjectId, id: Types.ObjectId) {
    const reminder = await this.reminderModel.findOneAndDelete({ _id: id, userId }).lean();
    if (!reminder) {
      throw new NotFoundException(`Reminder with id "${id}" not found`);
    }
    return { deleted: true, _id: id.toString() };
  }

  async countDue(userId: string | Types.ObjectId, today: string): Promise<number> {
    const uId = typeof userId === 'string' ? new Types.ObjectId(userId) : userId;
    const cutoff = dateOnly(today);
    cutoff.setHours(23, 59, 59, 999);
    return this.reminderModel.countDocuments({
      userId: uId,
      status: 'pending',
      scheduledDate: { $lte: cutoff },
    });
  }
}
