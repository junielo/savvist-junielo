import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { Match } from '../../../common/validators/match.validator';

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  token!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  newPassword!: string;

  @IsString()
  @Match('newPassword', { message: 'Passwords do not match' })
  confirmNewPassword!: string;
}
