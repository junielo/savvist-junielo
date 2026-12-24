import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { Response } from 'express';
import { TransactionService } from '../../../database/transaction.service';
import { Message, MessageDocument } from './schemas/message.schema';
import { Conversation, ConversationDocument } from '../conversations/schemas/conversation.schema';
import { CreateMessageDto } from './dto/create-message.dto';
import { AgentService } from '../agent/agent.service';

type SseResponse = Response & { flush?: () => void };

@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);

  constructor(
    @InjectModel(Message.name)
    private readonly messageModel: Model<MessageDocument>,
    @InjectModel(Conversation.name)
    private readonly conversationModel: Model<ConversationDocument>,
    private readonly transactionService: TransactionService,
    private readonly agentService: AgentService,
  ) { }

  async findAll(userId: Types.ObjectId, conversationId: Types.ObjectId): Promise<Message[]> {
    const conversation = await this.conversationModel.findOne({ _id: conversationId, userId }).lean();
    if (!conversation) {
      throw new NotFoundException(`Conversation with id "${conversationId}" not found`);
    }

    return this.messageModel
      .find({ conversationId, userId })
      .sort({ createdAt: 1 })
      .lean();
  }

  private async resolveOrCreateConversation(
    userId: Types.ObjectId,
    conversationId: Types.ObjectId | null | undefined,
    content: string,
  ): Promise<{ convId: Types.ObjectId; createdConversation?: Conversation }> {
    if (conversationId) {
      return { convId: conversationId };
    }
    const trimmed = content.trim();
    const title = trimmed.length > 50 ? trimmed.substring(0, 50) : trimmed;
    const conversation = new this.conversationModel({
      userId,
      title: title || 'New chat',
      lastMessageAt: new Date(),
    });
    await conversation.save();
    return {
      convId: conversation._id,
      createdConversation: conversation.toObject(),
    };
  }

  async send(
    userId: Types.ObjectId,
    conversationId: Types.ObjectId | null | undefined,
    content: string,
  ): Promise<{ conversation?: Conversation; userMessage: Message; assistantMessage: Message }> {
    const { convId, createdConversation } = await this.resolveOrCreateConversation(
      userId,
      conversationId,
      content,
    );

    // 1. Persist the user's message first (also verifies conversation ownership).
    //    Its own short transaction: nothing stays open while the agent runs.
    const userMessage = await this.create(userId, convId, {
      role: 'user',
      content,
    });

    // 2. Run the graph.
    try {
      const { reply, reasoningSteps } = await this.agentService.run({
        userId: userId.toString(),
        conversationId: convId.toString(),
        text: content,
      });
      const assistantMessage = await this.create(userId, convId, {
        role: 'assistant',
        content: reply,
        status: 'complete',
        reasoningSteps,
      });
      return createdConversation
        ? { conversation: createdConversation, userMessage, assistantMessage }
        : { userMessage, assistantMessage };
    } catch {
      // The user's message stays saved. Record a failed reply so history is consistent.
      const assistantMessage = await this.create(userId, convId, {
        role: 'assistant',
        content: 'Sorry, something went wrong. Please try again.',
        status: 'error',
      });
      return createdConversation
        ? { conversation: createdConversation, userMessage, assistantMessage }
        : { userMessage, assistantMessage };
    }
  }

  async sendStream(
    userId: Types.ObjectId,
    conversationId: Types.ObjectId | null | undefined,
    content: string,
    res: SseResponse,
    isAborted?: () => boolean,
  ): Promise<void> {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const sendEvent = (event: string, data: Record<string, unknown>) => {
      if (isAborted && isAborted()) return;
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      if (typeof res.flush === 'function') {
        res.flush();
      }
    };

    let convId: Types.ObjectId | null | undefined = conversationId;
    let createdConversation: Conversation | undefined;

    try {
      if (isAborted && isAborted()) return;
      const resolved = await this.resolveOrCreateConversation(userId, convId, content);
      convId = resolved.convId;
      createdConversation = resolved.createdConversation;

      if (isAborted && isAborted()) return;
      const userMessage = await this.create(userId, convId, {
        role: 'user',
        content,
      });

      sendEvent('meta', {
        conversation: createdConversation,
        userMessage,
      });

      if (isAborted && isAborted()) return;
      const { reply, reasoningSteps } = await this.agentService.runStream({
        userId: userId.toString(),
        conversationId: convId.toString(),
        text: content,
        onEvent: (event) => {
          sendEvent('reasoning', { ...event });
        },
        isAborted,
      });

      if (isAborted && isAborted()) return;
      const assistantMessage = await this.create(userId, convId, {
        role: 'assistant',
        content: reply,
        status: 'complete',
        reasoningSteps,
      });

      sendEvent('complete', {
        assistantMessage,
        reasoningSteps,
      });
      res.end();
    } catch (err: unknown) {
      this.logger.error('Error streaming message response', err instanceof Error ? err.stack : String(err));
      if ((isAborted && isAborted()) || res.writableEnded || res.destroyed) return;
      const fallbackErrorMessage = 'Sorry, something went wrong. Please try again.';
      const assistantMessage = convId
        ? await this.create(userId, convId, {
            role: 'assistant',
            content: fallbackErrorMessage,
            status: 'error',
          }).catch(() => null)
        : null;

      sendEvent('error', {
        message: fallbackErrorMessage,
        assistantMessage,
      });
      res.end();
    }
  }

  async create(
    userId: Types.ObjectId,
    conversationId: Types.ObjectId,
    dto: CreateMessageDto,
  ): Promise<Message> {
    return this.transactionService.run(async (session) => {
      const conversation = await this.conversationModel
        .findOne({ _id: conversationId, userId })
        .session(session);

      if (!conversation) {
        throw new NotFoundException(`Conversation with id "${conversationId}" not found`);
      }

      const existingCount = await this.messageModel
        .countDocuments({ conversationId, userId })
        .session(session);

      const message = new this.messageModel({
        conversationId,
        userId,
        role: dto.role,
        content: dto.content,
        status: dto.status ?? 'complete',
        ...(dto.reasoningSteps !== undefined ? { reasoningSteps: dto.reasoningSteps } : {}),
      });

      await message.save({ session });

      if (dto.role === 'user' && conversation.title === 'New chat' && existingCount === 0) {
        const trimmed = dto.content.trim();
        conversation.title = trimmed.length > 50 ? trimmed.substring(0, 50) : trimmed;
      }

      conversation.lastMessageAt = new Date();
      await conversation.save({ session });

      return message.toObject();
    });
  }

  async updateStatus(
    userId: Types.ObjectId,
    messageId: Types.ObjectId,
    status: 'complete' | 'streaming' | 'error',
  ): Promise<Message> {
    const message = await this.messageModel.findOne({ _id: messageId, userId });
    if (!message) {
      throw new NotFoundException(`Message with id "${messageId}" not found`);
    }

    message.status = status;
    const updated = await message.save();
    return updated.toObject();
  }
}
