# AI Assistant Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix pending action state leakage and phantom pause states, add expiry verification, ensure conversation deletion purges checkpointer threads, and expand slot extraction / query rewriting chat history context to 7 full turns (14 messages).

**Architecture:** Update graph nodes (`respond.node.ts`, `resolve-confirmation.node.ts`, `prepare-action.node.ts`), `AgentService`, `ConversationsService`, `MongoDBSaver` checkpointer configuration, and history slicing windows in `extract-slots.node.ts` and `rewrite-query.node.ts`.

**Tech Stack:** NestJS, LangGraph, TypeScript, Jest

**Spec:** `plan/ai-assistant-improvement-plan.md`

## Global Constraints
- Strictly for the AI chat assistant (`apps/savvist-backend/src/app/modules/chat/agent` and related chat modules).
- Do not modify unrelated modules.
- Maintain TypeScript strict type safety.

## Review Focus
- **Expired Pending Action:** If a pending action has passed its `expiresAt` timestamp, resuming or sending a new message must automatically expire/discard it rather than getting stuck.
- **Cancellation/Denial Cleanup:** When a user cancels or denies a pending action, `pending_action` must be explicitly reset to `null` in graph state.
- **Clarification Before Confirmation:** When a user asks a clarifying question before deciding (evaluating to `new_request`), `pending_action` must be preserved in state so the user can subsequently say "yes" or "no".
- **History Window:** 7 full turns (14 messages) correctly passed to slot extraction and query rewriting.

---

### Task 1: Pending Action State Cleansing & Clarification Retention

**Files:**
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/respond.node.ts`
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/resolve-confirmation.node.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/respond.node.spec.ts`

**Interfaces:**
- Consumes: `AgentGraphState` (`pending_action`, `resolution`)
- Produces: Explicit `pending_action: null` on completion/denial/cancel, and safe preservation during pre-confirmation clarification (`new_request`).

- [ ] **Step 1: Write failing test in `respond.node.spec.ts` for resetting `pending_action` on deny/cancel and preserving it on clarification.**
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node ./node_modules/jest/bin/jest.js apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/respond.node.spec.ts`
- [ ] **Step 3: Implement changes in `respond.node.ts` and `resolve-confirmation.node.ts`**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

---

### Task 2: Expiry Checking & Stale Action Overwrite

**Files:**
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/agent.service.ts`
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/prepare-action.node.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/agent.service.spec.ts`

**Interfaces:**
- Consumes: `snapshot.values?.pending_action`
- Produces: Expiry check in `AgentService` and overwrite of stale `pending_action` in `prepare-action.node.ts`.

- [ ] **Step 1: Write failing test in `agent.service.spec.ts` for expired pending action handling.**
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node ./node_modules/jest/bin/jest.js apps/savvist-backend/src/app/modules/chat/agent/agent.service.spec.ts`
- [ ] **Step 3: Implement expiry check in `agent.service.ts` and stale action replacement in `prepare-action.node.ts`**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

---

### Task 3: Checkpointer Thread Deletion & TTL

**Files:**
- Modify: `apps/savvist-backend/src/app/modules/chat/conversations/conversations.service.ts`
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/persistence/mongo-checkpointer.provider.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/conversations/conversations.service.spec.ts`

**Interfaces:**
- Consumes: Conversation ID string
- Produces: Purged checkpointer thread in MongoDB on conversation remove.

- [ ] **Step 1: Write failing test for `deleteThread` call in `ConversationsService.remove()`**
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node ./node_modules/jest/bin/jest.js apps/savvist-backend/src/app/modules/chat/conversations/conversations.service.spec.ts`
- [ ] **Step 3: Implement `deleteThread` in `ConversationsService.remove()` and timestamps in `MongoDBSaver`**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

---

### Task 4: Expand Chat History Window to 7 Full Turns (14 Messages)

**Files:**
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/extract-slots.node.ts`
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/rewrite-query.node.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/extract-slots.node.spec.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/rewrite-query.node.spec.ts`

**Interfaces:**
- Consumes: `state.messages`
- Produces: `recentHistory` sliced to `-14` (7 full turns) instead of `-6` (3 full turns).

- [ ] **Step 1: Write failing test or update test expectations for 14 messages history window in `extract-slots.node.spec.ts` and `rewrite-query.node.spec.ts`**
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node ./node_modules/jest/bin/jest.js apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/extract-slots.node.spec.ts`
- [ ] **Step 3: Update `.slice(-6)` to `.slice(-14)` in `extract-slots.node.ts` and `rewrite-query.node.ts`**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**
