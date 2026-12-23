import { IsEnum } from 'class-validator';

export class UpdateReminderStatusDto {
  @IsEnum(['pending', 'done', 'cancelled'])
  status!: 'pending' | 'done' | 'cancelled';
}
