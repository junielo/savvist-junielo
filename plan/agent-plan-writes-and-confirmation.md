# Consolidating Write Operations into Agent Plan with Confirmation Implementation Plan

> **For agentic workers & AI models (e.g. Gemini 3.5 Flash Lite):** REQUIRED RULE: Implement **1 task ONLY** (the next available task) per interaction, even if the user does not explicitly say so. Once a task is completed and verified, tag that task as `DONE` before the title (e.g., `- [x] **Task 1 (DONE):** ...`). Do not proceed to the next task until explicitly instructed or prompted in the next turn.

**Goal:** Consolidate all write operations into the `agent-plan` node by equipping it with write tools (expenses, wishlists, balances, etc.), disabling unused intent pipeline nodes, and enforcing a conversational confirmation summary before executing mutations/deletions.

**Architecture:**
1. **Tool Wrapping:** Wrap all `WriteTool` functions into LangChain-compatible dynamic structured tools in `wrapped-services.tools.ts`.
2. **Prompt Instructions:** Update `agent.prompt.ts` to instruct the LLM to output a summary and request explicit confirmation before calling any mutation or deletion tool.
3. **Graph Simplification:** Route graph flow directly from `state-guard` to `agent-plan` and comment out unused nodes in `agent.graph.ts`.

---

## Task 1: Equip `agent-plan` with Write Tools (Including Deletes for Expenses and Wishlist)

**Files:**
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.spec.ts`

**Instructions for Junior Developer / Agent:**
1. Open `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.ts`.
2. Locate where read tools or existing write tools are defined/wrapped using `DynamicStructuredTool`.
3. Add wrapper functions for missing write tools, specifically `deleteExpense` and `deleteWishlist` (or wishlist deletion actions), ensuring Zod schemas match the required parameters (e.g., `id` string).
4. Write or update unit tests in `wrapped-services.tools.spec.ts` to verify that each wrapper correctly calls the underlying service method.
5. Run the unit test using `npx jest apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.spec.ts`.

- [ ] **Step 1:** Add test cases for expense and wishlist deletion tool wrappers in `wrapped-services.tools.spec.ts`.
- [ ] **Step 2:** Run test to verify it fails: `npx jest apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.spec.ts`.
- [ ] **Step 3:** Implement `deleteExpense` and `deleteWishlist` tool wrappers in `wrapped-services.tools.ts`.
- [ ] **Step 4:** Run test to verify it passes.

---

## Task 2: Update Agent Prompt & Instructions for Confirmation Summary (Including Deletes)

**Files:**
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/llm/prompts/agent.prompt.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/llm/reply-writer.spec.ts` (or relevant prompt test file)

**Instructions for Junior Developer / Agent:**
1. Open `apps/savvist-backend/src/app/modules/chat/agent/llm/prompts/agent.prompt.ts`.
2. Add explicit instructions stating: "Whenever the user requests a modification, update, create, or delete operation (such as deleting an expense or wishlist item), you MUST FIRST output a clear summary of the proposed changes and ask for explicit user confirmation ('Do you want me to proceed?'). Do NOT execute the tool call until the user explicitly confirms in the next turn."
3. Update or add unit tests to verify that the prompt string includes these confirmation and deletion guardrails.

- [ ] **Step 1:** Add test assertions in prompt/reply tests expecting confirmation instructions.
- [ ] **Step 2:** Run test to verify it fails.
- [ ] **Step 3:** Update `agent.prompt.ts` with the confirmation and summary rules.
- [ ] **Step 4:** Run test to verify it passes.

---

## Task 3: Simplify StateGraph Routing and Disable Unused Intent Nodes

**Files:**
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/graph/agent.graph.ts`
- Modify: `apps/savvist-backend/src/app/modules/chat/agent/graph/agent.routers.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/agent.service.spec.ts`

**Instructions for Junior Developer / Agent:**
1. Open `apps/savvist-backend/src/app/modules/chat/agent/graph/agent.graph.ts`.
2. Update the graph wiring so that `state-guard` routes directly to `agent-plan`.
3. Comment out (using `//`) unused intent nodes (`classify-intent`, `extract-slots`, `capability-check`, `prepare-action`, `confirm-first`, `resolve-confirmation`, `execute-write`) and their conditional edge mappings in `agent.graph.ts` and `agent.routers.ts`.
4. Run agent service unit tests (`npx jest apps/savvist-backend/src/app/modules/chat/agent/agent.service.spec.ts`) and adjust any test mock states to match the simplified graph flow.

- [ ] **Step 1:** Update `agent.graph.ts` to route `state-guard` directly to `agent-plan` and comment out unused nodes.
- [ ] **Step 2:** Update `agent.routers.ts` if needed.
- [ ] **Step 3:** Run `npx jest apps/savvist-backend/src/app/modules/chat/agent/agent.service.spec.ts` to check for test failures.
- [ ] **Step 4:** Fix any mock state discrepancies in tests.

---

## Task 4: End-to-End Verification and Testing (Including Expense & Wishlist Deletes)

**Files:**
- Test: `apps/savvist-backend/src/app/modules/chat/agent/agent.service.spec.ts`
- Test: `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/agent-plan.node.spec.ts`

**Instructions for Junior Developer / Agent:**
1. Run the full backend test suite to ensure no regressions across modules.
2. Verify that chat service properly handles write/delete intents via `agent-plan` with conversational confirmation.

- [ ] **Step 1:** Run full backend test suite: `npx jest apps/savvist-backend`.
- [ ] **Step 2:** Verify all tests pass successfully.
