import { Transform } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class FilterRemindersDto {
  @IsOptional()
  @IsEnum(['payable', 'receivable'])
  type?: 'payable' | 'receivable';

  @IsOptional()
  @IsEnum(['pending', 'done', 'cancelled'])
  status?: 'pending' | 'done' | 'cancelled';

  @IsOptional()
  @IsDateString()
  dueOnOrBefore?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  search?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value !== undefined && value !== null ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
