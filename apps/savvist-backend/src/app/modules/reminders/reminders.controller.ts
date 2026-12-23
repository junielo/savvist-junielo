import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { CurrentUser } from '../../common/current-user/current-user.decorator';
import { CurrentUserGuard } from '../../common/current-user/current-user.guard';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { UserDocument } from '../users/schemas/user.schema';
import { RemindersService } from './reminders.service';
import { CreateReminderDto } from './dto/create-reminder.dto';
import { UpdateReminderDto } from './dto/update-reminder.dto';
import { RescheduleReminderDto } from './dto/reschedule-reminder.dto';
import { RecordPartialPaymentDto } from './dto/record-partial-payment.dto';
import { AddReminderNoteDto } from './dto/add-reminder-note.dto';
import { UpdateReminderStatusDto } from './dto/update-reminder-status.dto';
import { FilterRemindersDto } from './dto/filter-reminders.dto';

@UseGuards(CurrentUserGuard)
@Controller('reminders')
export class RemindersController {
  constructor(
    @Inject(RemindersService)
    private readonly remindersService: RemindersService,
  ) {}

  @Post()
  create(
    @CurrentUser() user: UserDocument,
    @Body() dto: CreateReminderDto,
  ) {
    return this.remindersService.create(user._id, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: UserDocument,
    @Query() filterDto: FilterRemindersDto,
  ) {
    return this.remindersService.findAll(user._id, filterDto);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: UserDocument,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return this.remindersService.findOne(user._id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: UserDocument,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateReminderDto,
  ) {
    return this.remindersService.update(user._id, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: UserDocument,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return this.remindersService.remove(user._id, id);
  }

  @Patch(':id/status')
  updateStatus(
    @CurrentUser() user: UserDocument,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateReminderStatusDto,
  ) {
    return this.remindersService.updateStatus(user._id, id, dto);
  }

  @Post(':id/reschedule')
  reschedule(
    @CurrentUser() user: UserDocument,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: RescheduleReminderDto,
  ) {
    return this.remindersService.reschedule(user._id, id, dto);
  }

  @Post(':id/payments')
  addPartialPayment(
    @CurrentUser() user: UserDocument,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: RecordPartialPaymentDto,
  ) {
    return this.remindersService.addPartialPayment(user._id, id, dto);
  }

  @Delete(':id/payments/:paymentId')
  removePartialPayment(
    @CurrentUser() user: UserDocument,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('paymentId', ParseObjectIdPipe) paymentId: Types.ObjectId,
  ) {
    return this.remindersService.removePartialPayment(user._id, id, paymentId);
  }

  @Post(':id/notes')
  addNote(
    @CurrentUser() user: UserDocument,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: AddReminderNoteDto,
  ) {
    return this.remindersService.addNote(user._id, id, dto);
  }

  @Delete(':id/notes/:noteId')
  removeNote(
    @CurrentUser() user: UserDocument,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('noteId', ParseObjectIdPipe) noteId: Types.ObjectId,
  ) {
    return this.remindersService.removeNote(user._id, id, noteId);
  }
}
