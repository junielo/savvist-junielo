import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import { MessagesService } from './messages.service';

describe('MessagesService', () => {
  let service: MessagesService;
  let httpMock: HttpTestingController;
  let mockAuthService: {
    token: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockAuthService = {
      token: vi.fn().mockReturnValue('test-jwt-token'),
      logout: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        MessagesService,
        { provide: AuthService, useValue: mockAuthService },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(MessagesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    vi.restoreAllMocks();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should fetch messages for a conversation', async () => {
    const promise = service.findAll('conv1');

    const req = httpMock.expectOne('/api/conversations/conv1/messages');
    expect(req.request.method).toBe('GET');
    req.flush([
      {
        _id: 'msg1',
        conversationId: 'conv1',
        userId: 'user1',
        role: 'user',
        content: 'Hello',
        status: 'complete',
      },
    ]);

    const result = await promise;
    expect(result).toEqual([
      {
        id: 'msg1',
        role: 'user',
        content: 'Hello',
        status: 'complete',
      },
    ]);
  });

  it('should send a message and return user and assistant messages', async () => {
    const promise = service.send('conv1', 'How much did I spend?');

    const req = httpMock.expectOne('/api/conversations/conv1/messages/send');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ content: 'How much did I spend?' });

    req.flush({
      userMessage: {
        _id: 'msg1',
        conversationId: 'conv1',
        userId: 'user1',
        role: 'user',
        content: 'How much did I spend?',
        status: 'complete',
      },
      assistantMessage: {
        _id: 'msg2',
        conversationId: 'conv1',
        userId: 'user1',
        role: 'assistant',
        content: 'You spent $100.',
        status: 'complete',
      },
    });

    const result = await promise;
    expect(result.userMessage.id).toBe('msg1');
    expect(result.assistantMessage.content).toBe('You spent $100.');
  });

  it('should send a message without conversationId (auto-create session) and return conversation, user, and assistant messages', async () => {
    const promise = service.send(null, 'Hello new chat');

    const req = httpMock.expectOne('/api/conversations/messages/send');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ content: 'Hello new chat' });

    req.flush({
      conversation: {
        _id: 'convNew',
        userId: 'user1',
        title: 'Hello new chat',
      },
      userMessage: {
        _id: 'msg1',
        conversationId: 'convNew',
        userId: 'user1',
        role: 'user',
        content: 'Hello new chat',
        status: 'complete',
      },
      assistantMessage: {
        _id: 'msg2',
        conversationId: 'convNew',
        userId: 'user1',
        role: 'assistant',
        content: 'Hello! How can I help?',
        status: 'complete',
      },
    });

    const result = await promise;
    expect(result.conversation?.id).toBe('convNew');
    expect(result.conversation?.title).toBe('Hello new chat');
    expect(result.userMessage.id).toBe('msg1');
    expect(result.assistantMessage.content).toBe('Hello! How can I help?');
  });

  it('should create a manual message', async () => {
    const promise = service.create('conv1', {
      role: 'user',
      content: 'Test message',
      status: 'complete',
    });

    const req = httpMock.expectOne('/api/conversations/conv1/messages');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      role: 'user',
      content: 'Test message',
      status: 'complete',
    });

    req.flush({
      _id: 'msg3',
      conversationId: 'conv1',
      userId: 'user1',
      role: 'user',
      content: 'Test message',
      status: 'complete',
    });

    const result = await promise;
    expect(result).toEqual({
      id: 'msg3',
      role: 'user',
      content: 'Test message',
      status: 'complete',
    });
  });

  it('should parse chunk-split SSE events and CRLF lines in sendStream', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      'event: meta\r\n',
      'data: {"userMessage":{"_id":"m1"}}\r\n\r\nevent: reas',
      'oning\ndata: {"label":"Checking account balances"}\n\n',
      'event: complete\ndata: {"assistantMessage":{"_id":"m2"}}',
    ];
    let index = 0;
    const mockBody = new ReadableStream({
      pull(controller) {
        if (index < chunks.length) {
          controller.enqueue(encoder.encode(chunks[index++]));
        } else {
          controller.close();
        }
      },
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(mockBody, { status: 200 }),
    );

    const events: { type: string; data: Record<string, unknown> }[] = [];
    await service.sendStream('conv1', 'Balance?', (ev) => events.push(ev));

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/conversations/conv1/messages/send/stream',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-jwt-token',
        }),
      }),
    );
    expect(events).toEqual([
      { type: 'meta', data: { userMessage: { _id: 'm1' } } },
      { type: 'reasoning', data: { label: 'Checking account balances' } },
      { type: 'complete', data: { assistantMessage: { _id: 'm2' } } },
    ]);
  });

  it('should log out and throw Unauthorized when sendStream receives 401', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 401, statusText: 'Unauthorized' }),
    );

    await expect(service.sendStream(null, 'Hi', vi.fn())).rejects.toThrow('Unauthorized');
    expect(mockAuthService.logout).toHaveBeenCalledWith({ navigate: true });
  });
});
