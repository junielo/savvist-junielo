# Real-Time Agent Reasoning & Live Accordion Plan

This document outlines the end-to-end implementation plan for streaming agent reasoning, thoughts, and translated tool executions in real time, displaying them as a subtle live indicator during generation, persisting them cleanly, and collapsing them into an accordion upon completion.

---

## Architecture Overview

1. **Per-Run Backend Event Stream (`POST` + SSE over `fetch`):**
   - As LangGraph executes nodes (`load-context`, `state-guard`, `agent-plan`, `agent-tools`, `respond`), emit concurrency-safe, run-scoped event payloads containing node status, filtered intermediate thoughts, and translated tool call actions.
   - Stream typed Server-Sent Events (`meta`, `reasoning`, `complete`, `error`) from `MessagesController` using authenticated `POST` requests (`Authorization: Bearer <token>` via `CurrentUserGuard`) rather than native `EventSource` (which only supports `GET` and cannot send `Authorization` headers).

2. **Frontend Live Activity Line:**
   - While message `status === 'streaming'`, display a subtle, pulsing thin status line in `app-message-bubble` (`message-bubble.html` / `.scss`) showing the current active thought or translated tool action in real time.

3. **Completed & Persisted Collapsible State:**
   - Upon completion (and when reloading history via `MessagesService.findAll()`), display accumulated reasoning steps in a closed `<details><summary>` accordion above the final cleaned Markdown answer, keeping LangGraph checkpoints and `cleanAgentResponse()` unpolluted.

---

## SSE Event Contract (Draft)

| Event Name | Payload Shape | Purpose |
|---|---|---|
| `meta` | `{ conversation?: ConversationDto, userMessage: MessageDto }` | Confirms conversation creation (when `conversationId` was `null`) and replaces optimistic user message immediately. |
| `reasoning` | `{ type: 'status' \| 'thought' \| 'tool', label: string, timestamp: string }` | Updates the live pulsing indicator and appends to accumulated reasoning steps. |
| `complete` | `{ assistantMessage: MessageDto, reasoningSteps?: string[] }` | Delivers the persisted assistant message (post-`cleanAgentResponse`) and closes the stream. |
| `error` | `{ message: string, assistantMessage?: MessageDto }` | Marks the streaming bubble as `error` so retry remains functional. |

---

## Task Breakdown

### Phase 1: Backend Concurrency-Safe Observability & SSE Endpoint [DONE]
- **Task 1.1: Run-Scoped Event Stream & Translation Utility**
  - Refactor `ObservabilityService` (`observability.service.ts`) so streaming listeners and per-turn state are isolated per `runId` (via `AsyncLocalStorage` or a per-run emitter passed through `AgentService.run()` / LangGraph `configurable`), preventing cross-user leaks and corruption during `Promise.all` compound queries.
  - Add a shared tool-name translator (implementing the dictionary + fallback from [AGENT_UI_REASONING_STRATEGY.md](./AGENT_UI_REASONING_STRATEGY.md)) and update `agent-plan.node.ts` / `agent-tools.node.ts` so final LLM responses, `read-tool` internals, and raw JSON arguments are not emitted as thoughts.
  - Optional enhancement: extract Gemini thinking parts (`thinkingConfig` in `AgentModelService`) when present without leaking final answer text.
- **Task 1.2: Authenticated Streaming Endpoint & Persistence**
  - Add `POST conversations/:conversationId/messages/send/stream` and `POST conversations/messages/send/stream` in `MessagesController` (keeping existing `/send` JSON endpoints intact for backward compatibility).
  - Configure SSE headers (`Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`, `X-Accel-Buffering: no`), flush immediately, and clean up stream subscriptions on client `close` / abort.
  - Persist reasoning steps cleanly on completion—either via a new `reasoningSteps?: string[]` field on `Message` (`message.schema.ts`) or by assembling the `<details>` block **after** `cleanAgentResponse()` with an increased `Message.content` `maxlength` (currently `8000`).

### Phase 2: Frontend State, Stream Consumer & Live Indicator UI [DONE]
- **Task 2.1: Stream Consumer in `MessagesService` & `ChatPage` State**
  - Extend `ChatMessage` (`models/chat-message.ts`) and `MessageDto` (`services/messages.service.ts`) with optional `activeThought?: string` and `reasoningSteps?: string[]`.
  - Implement `MessagesService.sendStream(...)` using `fetch()` + `ReadableStream` (`TextDecoder` SSE parser) with `Authorization: Bearer ${authService.token()}`, `AbortController` support, and explicit `401` handling consistent with `authInterceptor`.
  - Update `ChatPage` (`chat-page.ts`) to insert a placeholder assistant message with `status: 'streaming'`, apply immutable updates to `messagesBySession` on each `reasoning` event (required for `ChangeDetectionStrategy.OnPush`), and handle `conversationId === null` auto-creation cleanly.
- **Task 2.2: Live Thin Reasoning Line in `MessageBubble` & Scroll Behavior**
  - Add a pulsing, sleek status indicator in `message-bubble.html` / `.scss` displaying `message().activeThought` while `message().status === 'streaming'`.
  - Verify `MessageThread` (`message-thread.ts`) `afterRenderEffect` keeps the thread pinned to the bottom when near-bottom as an active streaming bubble updates its reasoning line and final content.

### Phase 3: Accordion Transition & Markdown / Sanitizer Compatibility [DONE]
- **Task 3.1: Collapsible Accordion Rendering & CSS Styling**
  - If storing `reasoningSteps?: string[]` separately, render a native closed `<details><summary>` block in `message-bubble.html` above the Markdown response.
  - If compiling `<details>` into `Message.content`, HTML-escape step text, avoid 4-space indentation or `<p>` wrappers around the Markdown body so `marked` (`gfm: true, breaks: true`) renders tables/lists properly, and style `.chat-md details` / `.chat-md summary` in `message-bubble.scss` (Angular's `DomSanitizer` strips inline `style` attributes).
- **Task 3.2: Transition & History Reload Parity**
  - Ensure smooth visual transition from the live thin indicator (`status === 'streaming'`) to the closed `<details>` accordion (`status === 'complete'`) and identical rendering when reloading conversations via `MessagesService.findAll()`.

### Phase 4: Testing & Validation [DONE]
- **Task 4.1: Backend Unit & Stream Tests (Jest)**
  - Add unit tests for `ObservabilityService` run-isolation (concurrent runs and compound queries), tool-name translation + fallback, final-reply filtering, and `MessagesController` / `MessagesService` stream lifecycle and error handling.
- **Task 4.2: Frontend Component & Pipe Tests (Vitest)**
  - Add/update tests in `markdown.pipe.spec.ts` verifying `<details>` / `<summary>` rendering and XSS sanitization under Angular's `DomSanitizer`.
  - Update `message-bubble.spec.ts`, `messages.service.spec.ts`, and `chat-page.spec.ts` (ensuring any new service methods or signals are proactively mocked/stubbed before component creation) to verify live streaming indicator, `OnPush` updates, `complete` transition, and `error` retry behavior.

### Phase 5: Code Cleanup, Linting & Polish [DONE]
- **Task 5.1: Stream Cancellation & Lifecycle Cleanup**
  - Abort active `fetch` streams via `AbortController` on `ChatPage.ngOnDestroy`, session switch, or user-initiated stop, and verify backend unsubscribe on request `close` to prevent memory leaks.
- **Task 5.2: Linter, Type Check, Build & Test Validation**
  - Run `npx nx lint savvist-backend`, `npx nx lint savvist-frontend`, `npx nx test savvist-backend`, `npx nx test savvist-frontend`, and `npx nx build savvist-backend` / `npx nx build savvist-frontend` to verify zero regressions, unused imports, or type errors.
