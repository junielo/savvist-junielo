# Missing Write Intents and Dependencies Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the missing `manage_account_entry` write intent in `prepare-action.node.ts` and `WriteTool`, and move `@langchain/google` from `devDependencies` to production `dependencies` in `package.json`.

**Architecture:** Add a dedicated execution branch and parameter handling for `manage_account_entry` in the agent's write preparation node and execution write tool, interacting with `AccountEntriesService`. Fix dependency placement in `package.json`.

**Tech Stack:** NestJS, TypeScript, Mongoose, LangGraph.

**Spec:** `plan/ai-assistant-improvement-plan.md`

## Global Constraints
- Strictly adhere to NestJS and TypeScript patterns in `apps/savvist-backend`.
- Ensure all unit tests pass with `node ./node_modules/jest/bin/jest.js --testPathPatterns=chat`.
- No suppression of types or linters.

## Review Focus
- Input validation for `manage_account_entry` parameters (name, type, amount, etc.).
- Correct mapping of write actions in `WriteTool` to `AccountEntriesService`.
- Correct dependency relocation in `package.json`.

---

### Task 1: Move `@langchain/google` to Production Dependencies

**Files:**
- Modify: `package.json`

**Interfaces:**
- Consumes: None
- Produces: `@langchain/google` under `dependencies` in root `package.json`.

- [ ] **Step 1: Move `@langchain/google` from `devDependencies` to `dependencies` in `package.json`**
- [ ] **Step 2: Run npm install or verification check to ensure package resolves correctly**
- [ ] **Step 3: Commit**

### Task 2: Implement `manage_account_entry` Write Intent Handling

**Files:**
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/prepare-action.node.ts`
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/tools/write.tool.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/prepare-action.node.spec.ts`, `apps/savvist-backend/src/app/modules/chat/agent/tools/write.tool.spec.ts`

**Interfaces:**
- Consumes: `AccountEntriesService`
- Produces: Correct handling of `manage_account_entry` in `prepare-action` and execution in `WriteTool`.

- [ ] **Step 1: Add unit test for `manage_account_entry` preparation and execution**
- [ ] **Step 2: Implement branch in `prepare-action.node.ts` for `manage_account_entry`**
- [ ] **Step 3: Implement execution logic in `WriteTool` (`write.tool.ts`) for account entry management**
- [ ] **Step 4: Run chat unit tests to verify passing state**
- [ ] **Step 5: Commit**
