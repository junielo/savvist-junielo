# Implementation Plan: Chat Session Auto-Naming & Auto-Creation

## Overview
This plan outlines the implementation details for two key chat session enhancements in Savvist:
1. **Auto-naming session on first message**: If a conversation's title is `'New chat'` and the user sends their first message, update the conversation title to match the user's first message content (truncated/sanitized if needed).
2. **Auto-creating session on message send when none selected**: If no conversation is currently selected (`activeId` is null) and the user sends a message, the backend automatically creates a new session (title = first message content), associates the message, and returns both the new conversation and message response. The frontend picks up the newly generated session, sets it as active, and updates the thread.

---

## Tasks Breakdown for Free Tier Model (Gemini-3.5-Flash-Lite)

### Task 1: Backend - Auto-Name Session on First Message [Completed]
- **Status**: Completed
- **Goal**: Update `MessagesService` (or `ConversationsService`) so that when the first user message is sent in a conversation whose title is `'New chat'`, the conversation title is updated to the content of that first message (e.g., truncated to 50 characters).
- **Files to Modify**:
  - `apps/savvist-backend/src/app/modules/chat/messages/messages.service.ts`
  - `apps/savvist-backend/src/app/modules/chat/messages/messages.service.spec.ts`
- **Steps**:
  1. Check if the conversation title is `'New chat'` during message creation/sending. [Done]
  2. Count existing messages in the conversation or check if this is the first user message. [Done]
  3. If it is the first user message and title is `'New chat'`, update conversation title with `message.content` (trimmed/truncated). [Done]
  4. Update unit tests in `messages.service.spec.ts`. [Done]

### Task 2: Backend - Auto-Create Session When Sending Message Without Conversation ID [Completed]
- **Status**: Completed
- **Goal**: Allow sending messages when `conversationId` is omitted or null/invalid, automatically creating a new conversation titled with the user's message content.
- **Files to Modify**:
  - `apps/savvist-backend/src/app/modules/chat/messages/messages.controller.ts`
  - `apps/savvist-backend/src/app/modules/chat/messages/messages.service.ts`
  - `apps/savvist-backend/src/app/modules/chat/messages/dto/create-message.dto.ts` (or controller route params/body)
  - Backend unit tests (`messages.controller.spec.ts`, `messages.service.spec.ts`).
- **Steps**:
  1. Adjust messages endpoint (e.g. `POST /chat/messages` or allow optional `conversationId` in request body/params). [Done]
  2. If `conversationId` is missing/null, create a new conversation using the first message content as the title. [Done]
  3. Return the created conversation along with `userMessage` and `assistantMessage`. [Done]

### Task 3: Frontend - Handle No Active Session & Auto-Select Newly Generated Session [Completed]
- **Status**: Completed
- **Goal**: Enable sending messages from the message composer when no session is selected, and handle the backend auto-created session response on the frontend.
- **Files to Modify**:
  - `apps/savvist-frontend/src/app/features/chat/pages/chat-page.ts`
  - `apps/savvist-frontend/src/app/features/chat/services/messages.service.ts`
  - Frontend unit tests (`chat-page.spec.ts`, `messages.service.spec.ts`).
- **Steps**:
  1. Remove restriction `!activeId` disabling composer / blocking send in `ChatPage`. [Done]
  2. Update `MessagesService` send method to support sending without a pre-existing `conversationId` (or returning the newly created session). [Done]
  3. In `ChatPage.onSendMessage()`, if `activeId` is null, call the send endpoint without ID, receive the new session + messages, add the new session to `conversations` service state, set `activeId` to the new session ID, and populate `messagesBySession`. [Done]
  4. Ensure active session title updates correctly when renamed or auto-named. [Done]

### Task 4: Integration Testing & Verification
- **Goal**: Verify end-to-end functionality, run all unit tests, linters, and type checks across backend and frontend.
- **Steps**:
  1. Run backend tests (`npx nx test savvist-backend`).
  2. Run frontend tests (`npx nx test savvist-frontend`).
  3. Run linter and type-check (`npx nx lint savvist-backend`, `npx nx lint savvist-frontend`, `npx tsc`).
