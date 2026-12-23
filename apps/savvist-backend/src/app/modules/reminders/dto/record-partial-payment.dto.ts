import { IsDateString, IsNumber, IsOptional, IsPositive, Min } from 'class-validator';

export class RecordPartialPaymentDto {
  @IsNumber()
  @IsPositive()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsDateString()
  date?: string;
}
