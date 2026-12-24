import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { ChatPage } from './chat-page';
import { ConversationsService } from '../services/conversations.service';
import { MessagesService } from '../services/messages.service';
import { SharedDialog } from '../../../shared/layout/shared-dialog/shared-dialog';

describe('ChatPage', () => {
  let component: ChatPage;
  let fixture: ComponentFixture<ChatPage>;
  let mockMatDialog: { open: ReturnType<typeof vi.fn> };
  let mockConversationsService: {
    conversations: ReturnType<typeof signal>;
    isLoading: ReturnType<typeof signal>;
    reload: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };
  let mockMessagesService: {
    findAll: ReturnType<typeof vi.fn>;
    send: ReturnType<typeof vi.fn>;
    sendStream: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    mockMatDialog = {
      open: vi.fn().mockReturnValue({
        afterClosed: () => of(true),
      }),
    };

    mockConversationsService = {
      conversations: signal([
        { id: 'conv1', title: 'Test Chat 1' },
        { id: 'conv2', title: 'Test Chat 2' },
      ]),
      isLoading: signal(false),
      reload: vi.fn(),
      create: vi.fn().mockResolvedValue({ id: 'conv3', title: 'New chat' }),
      update: vi.fn().mockResolvedValue({ id: 'conv1', title: 'Updated Title' }),
      remove: vi.fn().mockResolvedValue(undefined),
    };

    mockMessagesService = {
      findAll: vi.fn().mockResolvedValue([
        { id: 'msg1', role: 'user', content: 'Hello', status: 'complete' },
      ]),
      send: vi.fn(),
      sendStream: vi.fn().mockImplementation(async (convId, content, onEvent) => {
        const targetConv = convId || 'convNew';
        onEvent({
          type: 'meta',
          data: {
            conversation: { id: targetConv, title: content },
            userMessage: { _id: 'msg2', conversationId: targetConv, userId: 'user1', role: 'user', content, status: 'complete' },
          },
        });
        onEvent({
          type: 'reasoning',
          data: { type: 'thought', label: 'Thinking...', timestamp: new Date().toISOString() },
        });
        onEvent({
          type: 'complete',
          data: {
            assistantMessage: { _id: 'msg3', conversationId: targetConv, userId: 'user1', role: 'assistant', content: 'Here is reply.', status: 'complete' },
            reasoningSteps: ['Step 1'],
          },
        });
      }),
    };

    await TestBed.configureTestingModule({
      imports: [ChatPage],
      providers: [
        { provide: MatDialog, useValue: mockMatDialog },
        { provide: ConversationsService, useValue: mockConversationsService },
        { provide: MessagesService, useValue: mockMessagesService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should select the first session on load and fetch messages', () => {
    expect(component.activeId()).toBe('conv1');
    expect(mockMessagesService.findAll).toHaveBeenCalledWith('conv1');
  });

  it('should switch sessions and fetch messages if not cached', async () => {
    component['onSelectSession']('conv2');
    expect(component.activeId()).toBe('conv2');
    expect(mockMessagesService.findAll).toHaveBeenCalledWith('conv2');
  });

  it('should create a new session', async () => {
    await component['onCreateSession']();
    expect(mockConversationsService.create).toHaveBeenCalled();
    expect(component.activeId()).toBe('conv3');
  });

  it('should rename an existing session', async () => {
    await component['onRenameSession']({ id: 'conv1', title: 'Updated Title' });
    expect(mockConversationsService.update).toHaveBeenCalledWith('conv1', { title: 'Updated Title' });
  });

  it('should delete a session', async () => {
    component.activeId.set('conv1');
    await component['onRemoveSession']('conv1');
    expect(mockConversationsService.remove).toHaveBeenCalledWith('conv1');
  });

  it('should send a message via stream and append user and assistant messages', async () => {
    component.activeId.set('conv1');
    await component['onSendMessage']('Hi');
    expect(mockMessagesService.sendStream).toHaveBeenCalledWith('conv1', 'Hi', expect.any(Function), expect.any(AbortSignal));
    expect(component.isResponding()).toBe(false);
  });

  it('should auto-create a session via stream when sending a message with no active session', async () => {
    component.activeId.set(null);
    await component['onSendMessage']('Hello new chat');
    fixture.detectChanges();

    expect(mockMessagesService.sendStream).toHaveBeenCalledWith(null, 'Hello new chat', expect.any(Function), expect.any(AbortSignal));
    expect(component.activeId()).toBe('convNew');
    expect(component.messagesBySession()['convNew']).toBeDefined();
    expect(component.messagesBySession()['convNew'].length).toBe(2);
    expect(mockConversationsService.reload).toHaveBeenCalled();
  });

  it('should update activeThought during streaming and transition to error on error event', async () => {
    let observedThought: string | undefined;
    mockMessagesService.sendStream.mockImplementationOnce(async (_convId, content, onEvent) => {
      onEvent({
        type: 'meta',
        data: {
          userMessage: { _id: 'u1', conversationId: 'conv1', userId: 'user1', role: 'user', content, status: 'complete' },
        },
      });
      onEvent({
        type: 'reasoning',
        data: { type: 'tool', label: 'Checking account balances', timestamp: new Date().toISOString() },
      });
      observedThought = component.messagesBySession()['conv1'].find((m) => m.status === 'streaming')?.activeThought;
      onEvent({
        type: 'error',
        data: { message: 'Sorry, something went wrong. Please try again.' },
      });
    });

    component.activeId.set('conv1');
    await component['onSendMessage']('Check balance');

    expect(observedThought).toBe('Checking account balances');
    const msgs = component.messagesBySession()['conv1'];
    expect(msgs[msgs.length - 1].status).toBe('error');
    expect(msgs[msgs.length - 1].content).toBe('Sorry, something went wrong. Please try again.');
  });

  it('should remove dangling streaming placeholder when stream is aborted', async () => {
    mockMessagesService.sendStream.mockImplementationOnce(async (_convId, _content, _onEvent, signal: AbortSignal) => {
      await new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });

    component.activeId.set('conv1');
    const sendPromise = component['onSendMessage']('Long running');
    expect(component.messagesBySession()['conv1'].some((m) => m.status === 'streaming')).toBe(true);

    await component['onSelectSession']('conv2');
    await sendPromise;

    expect(component.messagesBySession()['conv1'].some((m) => m.status === 'streaming')).toBe(false);
    expect(component.isResponding()).toBe(false);
  });

  it('should retry using the preceding user prompt when retrying a failed assistant message', async () => {
    component.activeId.set('conv1');
    component.messagesBySession.set({
      conv1: [
        { id: 'u1', role: 'user', content: 'Original question', status: 'complete' },
        { id: 'a1', role: 'assistant', content: 'Sorry, something went wrong. Please try again.', status: 'error' },
      ],
    });

    await component['onRetryMessage']('a1');

    expect(mockMessagesService.sendStream).toHaveBeenCalledWith(
      'conv1',
      'Original question',
      expect.any(Function),
      expect.any(AbortSignal),
    );
  });

  it('should keep composer enabled and show appropriate placeholder when zero conversations exist', () => {
    mockConversationsService.conversations.set([]);
    component.activeId.set(null);
    fixture.detectChanges();

    const textarea = fixture.nativeElement.querySelector('textarea.composer-input') as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();
    expect(textarea.disabled).toBe(false);
    expect(textarea.placeholder).toBe('Message your assistant to start chatting...');
  });

  it('should abort active stream when onStopStream is called', async () => {
    mockMessagesService.sendStream.mockImplementationOnce(async (_convId, _content, _onEvent, signal: AbortSignal) => {
      await new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });

    component.activeId.set('conv1');
    const sendPromise = component['onSendMessage']('Testing stop');
    expect(component.isResponding()).toBe(true);

    component['onStopStream']();
    await sendPromise;

    expect(component.isResponding()).toBe(false);
  });

  it('should open shared dialog when conversation action fails', async () => {
    mockConversationsService.create.mockRejectedValueOnce(new Error('Network error'));
    await component['onCreateSession']();
    expect(mockMatDialog.open).toHaveBeenCalledWith(
      SharedDialog,
      expect.objectContaining({
        data: expect.objectContaining({ type: 'Error' }),
      }),
    );
  });

  it('should transition streaming message to error state on unexpected stream drop', async () => {
    mockMessagesService.sendStream.mockImplementationOnce(async () => {
      // finishes without firing complete or error event
    });

    component.activeId.set('conv1');
    await component['onSendMessage']('Drop test');

    const msgs = component.messagesBySession()['conv1'];
    const lastMsg = msgs[msgs.length - 1];
    expect(lastMsg.status).toBe('error');
    expect(lastMsg.content).toContain('Stream closed unexpectedly');
  });

  it('should keep only one streaming assistant bubble after the meta event arrives', async () => {
    let streamingCountAfterMeta = 0;
    let rolesAfterMeta: string[] = [];

    mockMessagesService.sendStream.mockImplementationOnce(async (_convId, content, onEvent) => {
      onEvent({
        type: 'meta',
        data: {
          userMessage: {
            _id: 'u-server',
            conversationId: 'conv1',
            userId: 'user1',
            role: 'user',
            content,
            status: 'complete',
          },
        },
      });

      const msgsAfterMeta = component.messagesBySession()['conv1'];
      streamingCountAfterMeta = msgsAfterMeta.filter((m) => m.status === 'streaming').length;
      rolesAfterMeta = msgsAfterMeta.map((m) => m.role);

      onEvent({
        type: 'complete',
        data: {
          assistantMessage: {
            _id: 'a-server',
            conversationId: 'conv1',
            userId: 'user1',
            role: 'assistant',
            content: 'Done.',
            status: 'complete',
          },
        },
      });
    });

    component.activeId.set('conv1');
    await component['onSendMessage']('Show my wishlist');

    expect(streamingCountAfterMeta).toBe(1);
    expect(rolesAfterMeta).toEqual(['user', 'user', 'assistant']);
  });
});
