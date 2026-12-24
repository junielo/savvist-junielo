import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  inject,
  OnInit,
  OnDestroy,
  effect,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { Subscription } from 'rxjs';

import { SessionsPanel } from '../components/sessions-panel/sessions-panel';
import { MessageThread } from '../components/message-thread/message-thread';
import { MessageComposer } from '../components/message-composer/message-composer';
import { ChatMessage } from '../models/chat-message';
import { ConversationsService } from '../services/conversations.service';
import { MessagesService, toChatMessage, MessageDto } from '../services/messages.service';
import { MatDialog } from '@angular/material/dialog';
import { SharedDialog } from '../../../shared/layout/shared-dialog/shared-dialog';

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [
    CommonModule,
    MatSidenavModule,
    MatButtonModule,
    MatIconModule,
    SessionsPanel,
    MessageThread,
    MessageComposer,
  ],
  templateUrl: './chat-page.html',
  styleUrl: './chat-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPage implements OnInit, OnDestroy {
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly conversationsService = inject(ConversationsService);
  private readonly messagesService = inject(MessagesService);
  private readonly dialog = inject(MatDialog);
  private breakpointSub?: Subscription;
  private activeStreamAbortController?: AbortController;
  private pendingSessionId: string | null = null;

  readonly sessions = this.conversationsService.conversations;
  readonly isLoadingSessions = this.conversationsService.isLoading;
  readonly activeId = signal<string | null>(null);
  readonly messagesBySession = signal<Record<string, ChatMessage[]>>({});

  readonly isResponding = signal(false);
  readonly mobileDrawerOpen = signal(false);
  readonly isMobile = signal(false);

  constructor() {
    effect(() => {
      const list = this.sessions();
      const current = this.activeId();
      if (current && this.pendingSessionId === current) {
        if (list.some((s) => s.id === current)) {
          this.pendingSessionId = null;
        } else {
          return;
        }
      }
      if (list.length === 0) {
        if (current !== null) {
          this.activeId.set(null);
        }
      } else if (!current) {
        this.activeId.set(list[0].id);
      } else if (!list.some((s) => s.id === current)) {
        this.activeId.set(list[0].id);
      }
    });

    effect(() => {
      const id = this.activeId();
      if (id && !this.messagesBySession()[id]) {
        this.loadMessages(id);
      }
    });
  }

  readonly activeMessages = computed(() => {
    const id = this.activeId();
    if (!id) return [];
    return this.messagesBySession()[id] || [];
  });

  readonly activeSessionTitle = computed(() => {
    const id = this.activeId();
    if (!id) return '';
    const session = this.sessions().find((s) => s.id === id);
    return session ? session.title : '';
  });

  readonly isComposerDisabled = computed(() => {
    return this.isResponding();
  });

  readonly composerPlaceholder = computed(() => {
    if (this.isResponding()) {
      return 'Assistant is responding...';
    }
    if (this.sessions().length === 0) {
      return 'Message your assistant to start chatting...';
    }
    if (!this.activeId()) {
      return 'Select a session to message your assistant...';
    }
    return 'Message your assistant ...';
  });

  ngOnInit(): void {
    this.breakpointSub = this.breakpointObserver
      .observe([Breakpoints.Handset, Breakpoints.Tablet])
      .subscribe((result) => {
        this.isMobile.set(result.matches);
      });
  }

  ngOnDestroy(): void {
    this.breakpointSub?.unsubscribe();
    this.activeStreamAbortController?.abort();
  }

  protected onStopStream(): void {
    this.activeStreamAbortController?.abort();
  }

  private async loadMessages(sessionId: string): Promise<void> {
    try {
      const messages = await this.messagesService.findAll(sessionId);
      this.messagesBySession.update((map) => ({
        ...map,
        [sessionId]: messages,
      }));
    } catch {
      this.dialog.open(SharedDialog, {
        data: {
          type: 'Error',
          title: 'Failed to Load Messages',
          message: 'Could not load conversation messages. Please try again.',
        },
      });
      this.messagesBySession.update((map) => ({
        ...map,
        [sessionId]: [],
      }));
    }
  }

  protected async onSelectSession(id: string): Promise<void> {
    this.activeStreamAbortController?.abort();
    this.pendingSessionId = null;
    this.activeId.set(id);
    if (!this.messagesBySession()[id]) {
      await this.loadMessages(id);
    }
    if (this.isMobile()) {
      this.mobileDrawerOpen.set(false);
    }
  }

  protected async onCreateSession(): Promise<void> {
    this.activeStreamAbortController?.abort();
    try {
      const newSession = await this.conversationsService.create({ title: 'New chat' });
      this.pendingSessionId = newSession.id;
      this.messagesBySession.update((map) => ({
        ...map,
        [newSession.id]: [],
      }));
      this.activeId.set(newSession.id);
      if (this.isMobile()) {
        this.mobileDrawerOpen.set(false);
      }
    } catch {
      this.dialog.open(SharedDialog, {
        data: {
          type: 'Error',
          title: 'Failed to Create Chat',
          message: 'Could not create a new chat session. Please try again.',
        },
      });
    }
  }

  protected async onRenameSession(event: { id: string; title: string }): Promise<void> {
    try {
      await this.conversationsService.update(event.id, { title: event.title });
    } catch {
      this.dialog.open(SharedDialog, {
        data: {
          type: 'Error',
          title: 'Failed to Rename Chat',
          message: 'Could not update the chat title. Please try again.',
        },
      });
    }
  }

  protected async onRemoveSession(id: string): Promise<void> {
    this.activeStreamAbortController?.abort();
    const currentSessions = this.sessions();
    const index = currentSessions.findIndex((s) => s.id === id);
    if (index === -1) return;

    try {
      await this.conversationsService.remove(id);
      const updatedSessions = this.sessions();

      this.messagesBySession.update((map) => {
        const copy = { ...map };
        delete copy[id];
        return copy;
      });

      if (this.activeId() === id) {
        if (updatedSessions.length > 0) {
          const nextIndex = Math.min(index, updatedSessions.length - 1);
          this.activeId.set(updatedSessions[nextIndex].id);
        } else {
          this.activeId.set(null);
        }
      }
    } catch {
      this.dialog.open(SharedDialog, {
        data: {
          type: 'Error',
          title: 'Failed to Delete Chat',
          message: 'Could not delete the chat session. Please try again.',
        },
      });
    }
  }

  protected async onSendMessage(content: string): Promise<void> {
    const activeId = this.activeId();
    if (this.isResponding()) return;

    this.isResponding.set(true);

    const optimisticUserId = 'optimistic_user_' + Date.now();
    const optimisticAsstId = 'optimistic_asst_' + Date.now();

    const optimisticUserMsg: ChatMessage = {
      id: optimisticUserId,
      role: 'user',
      content,
      status: 'complete',
    };

    const streamingAsstMsg: ChatMessage = {
      id: optimisticAsstId,
      role: 'assistant',
      content: '',
      status: 'streaming',
      activeThought: 'Initializing agent...',
    };

    let targetSessionId = activeId;

    if (targetSessionId) {
      const sid = targetSessionId;
      this.messagesBySession.update((map) => ({
        ...map,
        [sid]: [...(map[sid] || []), optimisticUserMsg, streamingAsstMsg],
      }));
    } else {
      this.messagesBySession.update((map) => ({
        ...map,
        temp_loading: [optimisticUserMsg, streamingAsstMsg],
      }));
    }

    const abortController = new AbortController();
    this.activeStreamAbortController = abortController;

    let wasAborted = false;
    let receivedCompleteOrError = false;

    try {
      await this.messagesService.sendStream(
        targetSessionId,
        content,
        (event) => {
          if (event.type === 'meta') {
            const data = event.data as {
              conversation?: { _id?: string; id?: string };
              userMessage?: MessageDto;
            };
            const conversation = data.conversation;
            const userMessage = data.userMessage;
            if (conversation && !targetSessionId) {
              const newConvId = conversation._id || conversation.id || '';
              targetSessionId = newConvId;
              this.pendingSessionId = newConvId;
              this.activeId.set(newConvId);
              this.messagesBySession.update((map) => {
                const tempMsgs = map['temp_loading'] || [optimisticUserMsg, streamingAsstMsg];
                const copy = { ...map };
                delete copy['temp_loading'];
                copy[newConvId] = tempMsgs;
                return copy;
              });
              this.conversationsService.reload();
            }
            if (userMessage && targetSessionId) {
              const sid = targetSessionId;
              const mappedUser = toChatMessage(userMessage);
              this.messagesBySession.update((map) => {
                const sessionMsgs = map[sid] || [];
                const hasOptimisticUser = sessionMsgs.some(
                  (m: ChatMessage) => m.id === optimisticUserId,
                );
                const hasStreamingAsst = sessionMsgs.some(
                  (m: ChatMessage) => m.id === optimisticAsstId,
                );

                const updated = hasOptimisticUser
                  ? sessionMsgs.map((m: ChatMessage) =>
                      m.id === optimisticUserId ? mappedUser : m,
                    )
                  : [...sessionMsgs, mappedUser];

                return {
                  ...map,
                  [sid]: hasStreamingAsst ? updated : [...updated, streamingAsstMsg],
                };
              });
            }
          } else if (event.type === 'reasoning') {
            const data = event.data as { label?: string };
            const label = data.label;
            const sid = targetSessionId || 'temp_loading';
            if (label) {
              this.messagesBySession.update((map) => {
                const sessionMsgs = map[sid] || [];
                const updated = sessionMsgs.map((m: ChatMessage) =>
                  m.id === optimisticAsstId ? { ...m, activeThought: label } : m
                );
                return { ...map, [sid]: updated };
              });
            }
          } else if (event.type === 'complete') {
            receivedCompleteOrError = true;
            const data = event.data as {
              assistantMessage?: MessageDto;
              reasoningSteps?: string[];
            };
            const assistantMessage = data.assistantMessage;
            const reasoningSteps = data.reasoningSteps;
            const sid = targetSessionId || this.activeId() || 'temp_loading';
            if (assistantMessage) {
              const mappedAsst = toChatMessage(assistantMessage);
              mappedAsst.reasoningSteps = reasoningSteps || assistantMessage.reasoningSteps;
              mappedAsst.status = 'complete';
              this.messagesBySession.update((map) => {
                const sessionMsgs = map[sid] || [];
                const filtered = sessionMsgs.filter(
                  (m: ChatMessage) => m.id !== optimisticAsstId && m.id !== optimisticUserId
                );
                return {
                  ...map,
                  [sid]: [...filtered, mappedAsst],
                };
              });
            }
          } else if (event.type === 'error') {
            receivedCompleteOrError = true;
            const data = event.data as { message?: string };
            const message = data.message;
            const sid = targetSessionId || this.activeId() || 'temp_loading';
            const errorMsg: ChatMessage = {
              id: optimisticAsstId,
              role: 'assistant',
              content: message || 'Sorry, something went wrong. Please try again.',
              status: 'error',
            };
            this.messagesBySession.update((map) => {
              const sessionMsgs = map[sid] || [];
              const filtered = sessionMsgs.filter((m: ChatMessage) => m.id !== optimisticAsstId);
              return {
                ...map,
                [sid]: [...filtered, errorMsg],
              };
            });
          }
        },
        abortController.signal,
      );
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'name' in err &&
        (err as { name?: string }).name === 'AbortError'
      ) {
        wasAborted = true;
        const sid = targetSessionId || 'temp_loading';
        this.messagesBySession.update((map) => {
          if (sid === 'temp_loading') {
            const copy = { ...map };
            delete copy['temp_loading'];
            return copy;
          }
          const sessionMsgs = map[sid] || [];
          return {
            ...map,
            [sid]: sessionMsgs.filter((m: ChatMessage) => m.id !== optimisticAsstId),
          };
        });
        return;
      }
      const sid = targetSessionId || this.activeId() || 'temp_loading';
      const errorMsg: ChatMessage = {
        id: optimisticAsstId,
        role: 'assistant',
        content: 'Sorry, something went wrong. Please try again.',
        status: 'error',
      };
      this.messagesBySession.update((map) => {
        const sessionMsgs = map[sid] || [];
        const filtered = sessionMsgs.filter((m: ChatMessage) => m.id !== optimisticAsstId);
        return {
          ...map,
          [sid]: [...filtered, errorMsg],
        };
      });
    } finally {
      if (!wasAborted && !receivedCompleteOrError) {
        const sid = targetSessionId || this.activeId() || 'temp_loading';
        this.messagesBySession.update((map) => {
          const sessionMsgs = map[sid] || [];
          const updated = sessionMsgs.map((m: ChatMessage) =>
            m.id === optimisticAsstId && m.status === 'streaming'
              ? { ...m, content: 'Stream closed unexpectedly. Please retry.', status: 'error' as const }
              : m
          );
          return { ...map, [sid]: updated };
        });
      }
      if (this.activeStreamAbortController === abortController) {
        this.isResponding.set(false);
        this.activeStreamAbortController = undefined;
      }
      if (!wasAborted) {
        this.conversationsService.reload();
      }
    }
  }

  protected async onRetryMessage(msgId: string): Promise<void> {
    const activeId = this.activeId();
    if (!activeId) return;

    const messages = this.activeMessages();
    const failedIndex = messages.findIndex((m) => m.id === msgId);
    if (failedIndex === -1) return;

    const failedMsg = messages[failedIndex];
    let retryContent = failedMsg.content;
    let userMsgIdToDismiss: string | undefined;

    if (failedMsg.role === 'assistant') {
      for (let i = failedIndex - 1; i >= 0; i--) {
        if (messages[i].role === 'user') {
          retryContent = messages[i].content;
          userMsgIdToDismiss = messages[i].id;
          break;
        }
      }
    }

    this.messagesBySession.update((map) => {
      const sessionMsgs = map[activeId] || [];
      const filtered = sessionMsgs.filter(
        (m) => m.id !== msgId && m.id !== userMsgIdToDismiss
      );
      return { ...map, [activeId]: filtered };
    });

    await this.onSendMessage(retryContent);
  }

  protected toggleMobileDrawer(): void {
    this.mobileDrawerOpen.update((v) => !v);
  }
}
