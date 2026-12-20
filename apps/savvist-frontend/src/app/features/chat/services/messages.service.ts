import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ChatMessage } from '../models/chat-message';
import { ChatSession } from '../models/chat-session';
import { ConversationDto, toChatSession } from './conversations.service';
import { AuthService } from '../../../core/services/auth.service';

export interface MessageDto {
  _id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  status: 'complete' | 'streaming' | 'error';
  reasoningSteps?: string[];
  createdAt?: string | Date;
}

export interface CreateMessageDto {
  content: string;
  role: 'user' | 'assistant';
  status?: 'complete' | 'streaming' | 'error';
}

export interface SendMessageResponseDto {
  conversation?: ConversationDto;
  userMessage: MessageDto;
  assistantMessage: MessageDto;
}

export const toChatMessage = (dto: MessageDto): ChatMessage => ({
  id: dto._id,
  role: dto.role,
  content: dto.content,
  status: dto.status,
  reasoningSteps: dto.reasoningSteps,
});

@Injectable({
  providedIn: 'root',
})
export class MessagesService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  async findAll(conversationId: string): Promise<ChatMessage[]> {
    const raw = await firstValueFrom(
      this.http.get<MessageDto[]>(`/api/conversations/${conversationId}/messages`),
    );
    return raw.map(toChatMessage);
  }

  async send(
    conversationId: string | null | undefined,
    content: string,
  ): Promise<{ conversation?: ChatSession; userMessage: ChatMessage; assistantMessage: ChatMessage }> {
    const url = conversationId
      ? `/api/conversations/${conversationId}/messages/send`
      : `/api/conversations/messages/send`;

    const raw = await firstValueFrom(
      this.http.post<SendMessageResponseDto>(url, { content }),
    );
    return {
      conversation: raw.conversation ? toChatSession(raw.conversation) : undefined,
      userMessage: toChatMessage(raw.userMessage),
      assistantMessage: toChatMessage(raw.assistantMessage),
    };
  }

  async sendStream(
    conversationId: string | null | undefined,
    content: string,
    onEvent: (event: { type: string; data: Record<string, unknown> }) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const url = conversationId
      ? `/api/conversations/${conversationId}/messages/send/stream`
      : `/api/conversations/messages/send/stream`;

    const token = this.authService.token();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ content }),
      signal,
    });

    if (response.status === 401) {
      this.authService.logout({ navigate: true });
      throw new Error('Unauthorized');
    }

    if (!response.ok || !response.body) {
      throw new Error(`Failed to stream message: ${response.statusText}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'message';
    let currentData = '';

    const emitPendingEvent = () => {
      if (!currentData) return;
      try {
        const parsed = JSON.parse(currentData);
        onEvent({ type: currentEvent, data: parsed });
      } catch {
        // Ignore parse errors
      }
      currentData = '';
      currentEvent = 'message';
    };

    const processLine = (rawLine: string) => {
      const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
      if (line.startsWith('event:')) {
        currentEvent = line.substring(6).trim();
      } else if (line.startsWith('data:')) {
        const chunk = line.substring(5).trim();
        currentData = currentData ? `${currentData}\n${chunk}` : chunk;
      } else if (line === '') {
        emitPendingEvent();
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          if (buffer) {
            for (const line of buffer.split('\n')) {
              processLine(line);
            }
          }
          emitPendingEvent();
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          processLine(line);
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  async create(conversationId: string, dto: CreateMessageDto): Promise<ChatMessage> {
    const raw = await firstValueFrom(
      this.http.post<MessageDto>(`/api/conversations/${conversationId}/messages`, dto),
    );
    return toChatMessage(raw);
  }
}
