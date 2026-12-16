# Create Account Entry & Batch Create Agent Tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expose single and bulk account entry creation (`create_account_entry` and `create_account_entry_batch`) tools to the LangChain agent toolset, backed by `WriteTool` and `AccountEntriesService`.

**Architecture:** Add `createAccountEntry` and `createAccountEntryBatch` methods to `WriteTool` in `write.tool.ts`, define corresponding LangChain tools (`createAccountEntryTool` and `createAccountEntryBatchTool`) in `write-tools.ts`, and ensure proper validation, observability, and unit test coverage.

**Tech Stack:** NestJS, TypeScript, Mongoose / MongoDB, LangChain Tools, Zod, Jest.

**Spec:** User request to connect account entry write tools (single and bulk) to the agent toolset.

## Global Constraints
- Adhere strictly to existing workspace conventions, architectural patterns, and style.
- Maintain type safety (no disabling/suppressing warnings or bypassing type system).
- Write robust unit tests for new service methods and LangChain tools.

## Review Focus
1. **Invalid Account Type / Missing Fields:** Ensure validation rejects empty names, invalid account types (e.g., must match `AccountType` enum/values), or empty batch arrays.
2. **Batch Transaction / Iteration Safety:** Verify that batch creation correctly creates multiple accounts and returns appropriate success/error results.
3. **Observability Integration:** Ensure tool calls and errors are properly logged to `ObservabilityService`.

---

### Task 1: Add `createAccountEntryBatch` to `WriteTool`

**Files:**
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/tools/write.tool.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/tools/write.tool.spec.ts`

**Interfaces:**
- Consumes: `AccountEntriesService`
- Produces: `WriteTool.createAccountEntryBatch(userId, params)`

- [ ] **Step 1: Write failing test for `createAccountEntryBatch` in `write.tool.spec.ts`**
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `createAccountEntryBatch` in `write.tool.ts`**
- [ ] **Step 4: Run test to verify it passes**

### Task 2: Implement LangChain Tools for Single and Batch Account Entry Creation

**Files:**
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped/write-tools.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/tools/write.tool.spec.ts` (or equivalent tool tests)

**Interfaces:**
- Consumes: `WriteTool.createAccountEntry`, `WriteTool.createAccountEntryBatch`
- Produces: `createAccountEntryTool`, `createAccountEntryBatchTool` exported via `getWriteTools`

- [ ] **Step 1: Define `createAccountEntryTool` and `createAccountEntryBatchTool` in `write-tools.ts` with Zod validation schemas**
- [ ] **Step 2: Include new tools in the return array of `getWriteTools`**
- [ ] **Step 3: Add unit tests validating tool execution and error handling**
- [ ] **Step 4: Run test suite to verify all tests pass successfully**
