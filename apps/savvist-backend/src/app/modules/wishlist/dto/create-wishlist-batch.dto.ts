import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { CreateWishlistDto } from './create-wishlist.dto';

export class CreateWishlistBatchDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  contextName!: string;

  @IsOptional()
  @IsString()
  contextDescription?: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CreateWishlistDto)
  items!: CreateWishlistDto[];
}
