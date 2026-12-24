import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/current-user/current-user.decorator';
import { CurrentUserGuard } from '../../common/current-user/current-user.guard';
import { UserDocument } from '../users/schemas/user.schema';
import { AgentMemoriesService } from './agent-memories.service';

@UseGuards(CurrentUserGuard)
@Controller('agent-memories')
export class AgentMemoriesController {
  constructor(
    @Inject(AgentMemoriesService)
    private readonly agentMemoriesService: AgentMemoriesService,
  ) {}

  @Post()
  create(
    @CurrentUser() user: UserDocument,
    @Body() dto: { key?: string; content?: string; value?: string; category?: string },
  ) {
    return this.agentMemoriesService.createMemory(user._id, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: UserDocument,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = limit ? parseInt(limit, 10) : undefined;
    return this.agentMemoriesService.listMemories(user._id, { search, limit: parsedLimit });
  }

  @Delete(':key')
  deleteOne(
    @CurrentUser() user: UserDocument,
    @Param('key') key: string,
  ) {
    return this.agentMemoriesService.deleteMemory(user._id, { key });
  }

  @Delete()
  deleteAll(
    @CurrentUser() user: UserDocument,
    @Query('text') text?: string,
    @Query('id') id?: string,
  ) {
    if (text || id) {
      return this.agentMemoriesService.deleteMemory(user._id, { text, id });
    }
    return this.agentMemoriesService.deleteMemory(user._id, { forgetAll: true });
  }
}
