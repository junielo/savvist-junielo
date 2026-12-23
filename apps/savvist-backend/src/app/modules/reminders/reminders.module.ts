import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CurrentUserGuard } from '../../common/current-user/current-user.guard';
import { UsersModule } from '../users/users.module';
import { Reminder, ReminderSchema } from './schemas/reminder.schema';
import { RemindersController } from './reminders.controller';
import { RemindersService } from './reminders.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Reminder.name, schema: ReminderSchema },
    ]),
    UsersModule,
  ],
  controllers: [RemindersController],
  providers: [RemindersService, CurrentUserGuard],
  exports: [RemindersService, MongooseModule],
})
export class RemindersModule {}
