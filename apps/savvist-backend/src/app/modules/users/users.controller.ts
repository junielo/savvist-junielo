import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';
import { CurrentUserGuard } from '../../common/current-user/current-user.guard';
import { CurrentUser } from '../../common/current-user/current-user.decorator';
import { UserDocument } from './schemas/user.schema';

@UseGuards(CurrentUserGuard)
@Controller('user')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  get(@CurrentUser() user: UserDocument) {
    return this.usersService.toSanitizedUser(user);
  }

  @Patch()
  async update(@CurrentUser() user: UserDocument, @Body() dto: UpdateUserDto) {
    const updated = await this.usersService.updateUser(user._id, dto);
    return this.usersService.toSanitizedUser(updated);
  }
}
