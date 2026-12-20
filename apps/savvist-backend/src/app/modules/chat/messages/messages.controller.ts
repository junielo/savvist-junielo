import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Types } from 'mongoose';
import type { Response } from 'express';
import { CurrentUser } from '../../../common/current-user/current-user.decorator';
import { CurrentUserGuard } from '../../../common/current-user/current-user.guard';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { UserDocument } from '../../users/schemas/user.schema';
import { MessagesService } from './messages.service';
import { CreateMessageDto } from './dto/create-message.dto';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SendMessageDto {
  @IsString() @IsNotEmpty() @MaxLength(4000)
  content!: string;
}

@UseGuards(CurrentUserGuard)
@Controller()
export class MessagesController {
  constructor(
    @Inject(MessagesService)
    private readonly messagesService: MessagesService,
  ) {}

  @Post('conversations/:conversationId/messages/send')
  send(
    @CurrentUser() user: UserDocument,
    @Param('conversationId', ParseObjectIdPipe) conversationId: Types.ObjectId,
    @Body() dto: SendMessageDto) {
    return this.messagesService.send(user._id, conversationId, dto.content);
  }

  @Post('conversations/:conversationId/messages/send/stream')
  async sendStream(
    @CurrentUser() user: UserDocument,
    @Param('conversationId', ParseObjectIdPipe) conversationId: Types.ObjectId,
    @Body() dto: SendMessageDto,
    @Res() res: Response,
  ) {
    await this.handleStream(user._id, conversationId, dto.content, res);
  }

  @Post(['conversations/messages/send', 'chat/messages/send'])
  sendWithoutConversation(
    @CurrentUser() user: UserDocument,
    @Body() dto: SendMessageDto,
  ) {
    return this.messagesService.send(user._id, null, dto.content);
  }

  @Post(['conversations/messages/send/stream', 'chat/messages/send/stream'])
  async sendStreamWithoutConversation(
    @CurrentUser() user: UserDocument,
    @Body() dto: SendMessageDto,
    @Res() res: Response,
  ) {
    await this.handleStream(user._id, null, dto.content, res);
  }

  private async handleStream(
    userId: Types.ObjectId,
    conversationId: Types.ObjectId | null,
    content: string,
    res: Response,
  ): Promise<void> {
    let aborted = false;
    if (res && typeof res.on === 'function') {
      res.on('close', () => {
        aborted = true;
      });
    }
    await this.messagesService.sendStream(userId, conversationId, content, res, () => aborted);
  }

  @Get('conversations/:conversationId/messages')
  findAll(
    @CurrentUser() user: UserDocument,
    @Param('conversationId', ParseObjectIdPipe) conversationId: Types.ObjectId,
  ) {
    return this.messagesService.findAll(user._id, conversationId);
  }

  @Post('conversations/:conversationId/messages')
  create(
    @CurrentUser() user: UserDocument,
    @Param('conversationId', ParseObjectIdPipe) conversationId: Types.ObjectId,
    @Body() createMessageDto: CreateMessageDto,
  ) {
    return this.messagesService.create(user._id, conversationId, createMessageDto);
  }
}
