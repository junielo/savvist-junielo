# Agent Duplicate Response Fix: Task List (for a coding agent)

**Stack:** NestJS 11, LangChain / LangGraph (`@langchain/langgraph`, `@langchain/google-genai`), Mongoose / MongoDB
**Goal:** Prevent and eliminate duplicate answers from the chat agent in responses, LangGraph state, MongoDB checkpoints, and observability logs.
**Executor:** A coding agent running a small model (Gemini 3.5 Flash-Lite, free tier). Tasks are written to be literal, granular, and checkable.

---

## How to read this file

| Tag | Meaning |
|---|---|
| **[AGENT]** | The coding agent does this. |
| **[HUMAN]** | A real person must do or check this (e.g. live API check or UI inspection). |
| **[DONE]** | Written at the start of a task heading once it is fully finished and its "Done when" check passes. |

## Rules for the agent (read first, follow always)

1. Do **one task at a time, in order**. Do not start the next task until the "Done when" check of the current task passes.
2. **Do not guess names or paths.** Use `grep`/search to find files and symbols.
3. Keep changes surgical. **Do not refactor unrelated code.** Do not upgrade dependencies.
4. After every task, run the project's existing tests for the affected module (`npx nx test savvist-backend`).
5. **Tag finished tasks.** Once an **[AGENT]** task is fully implemented and passes verification, edit this file and put `[DONE]` at the start of the task heading.

---

## Context & Root Cause Analysis

From deep analysis of `apps/savvist-backend/src/app/modules/chat/agent/observability/logs.json`:

1. **Gemini 3.5 Flash-Lite "Draft Looping" (Model Level):**
   - In Entry 0, the model output an exact duplicate of the entire 725-character response (text + markdown table + prompt question), glued back-to-back: `...bundle for Christmas?You have a strong cash position...`
   - In Entry 1, the model output two drafts: Draft 1 (detailed with notes, 649 chars) followed immediately without a newline by Draft 2 (abbreviated without notes, 517 chars): `...(Requires further savings/paydays next year)By December 31...`
   - Smaller distilled models (Flash-Lite) at low temperature (0.2) have repetition bias when generating structured Markdown tables/lists unless constrained by strict anti-repetition prompt directives.

2. **Double AIMessage Emission in LangGraph State (`respond.node.ts`):**
   - In `agent-plan.node.ts`, the final step (with no tool calls) returns `{ messages: [response] }` which appends an `AIMessage` to `state.messages`.
   - The conditional edge routes to `respond.node.ts`. In `respond.node.ts`, it takes `lastMsg` (which is already that `AIMessage`) and returns `{ messages: [new AIMessage(text)] }`.
   - Because `messages` uses `messagesStateReducer`, this appends a **second consecutive `AIMessage`** with identical content into `state.messages`.
   - MongoDB checkpointer saves both consecutive assistant messages. On subsequent turns (e.g. Entry 1), the loaded conversation history has repeated assistant turns, reinforcing the model's repetition bias.

3. **Complete Failure of Existing `cleanResponse` (`agent.service.ts`):**
   - The current `cleanResponse` splits text into paragraphs (`text.split(/\n\s*\n/)`) and only checks `firstHalf === secondHalf` inside each individual paragraph.
   - Because the duplication spans across multiple paragraphs (context, table, conclusion) and the glued boundary lacks a double newline, `cleanResponse` altered 0 characters in both Entry 0 and Entry 1.
   - It also fails on inexact drafts (Entry 1) where Draft 2 is not a 100% byte-for-byte replica of Draft 1.

---

## Phase 1: Robust Deduplication Utility (`response-cleaner.util.ts`)

### Task 1.1 [DONE] [AGENT] Create `response-cleaner.util.ts`

Create a dedicated utility module at `apps/savvist-backend/src/app/modules/chat/agent/utils/response-cleaner.util.ts`.

It must export a function `cleanAgentResponse(text: string): string` implementing layered deduplication:

1. **Guard:** If `!text || typeof text !== 'string'`, return `''`.
2. **Layer A - Verbatim Whole-Text Repetition ("X + X"):**
   - Check if the entire string consists of two identical halves, allowing for small whitespace or boundary variations (`offset` from -5 to +5 around `length / 2`).
   - If `firstHalf.trim() === secondHalf.trim()`, return `firstHalf.trim()`.
3. **Layer B - Repeated Opening Anchor / Signature Block:**
   - Detect if the opening substantial text (first line or heading >= 20 characters) reappears later in the text (`text.indexOf(anchor, 50)`).
   - If found, cut the text at the repeat index: `text.slice(0, repeatIndex).trim()`.
   - Also handle cases where a sentence/heading repeats after glued boundaries (e.g. `?You have...` or `)By December...`).
4. **Layer C - Repeated Markdown Tables / Structured Blocks:**
   - If a Markdown table header (e.g., `| Item | Price |` or `| :--- |`) appears more than once, retain only the first table and remove the repeated table block.
5. **Layer D - Intra-paragraph Sentence Deduplication:**
   - For any remaining text, split paragraphs (`\n\s*\n`), deduplicate adjacent identical sentences (preserving compatibility with existing tests for repeated sentences), and rejoin with `\n\n`.

**Done when:** The file `apps/savvist-backend/src/app/modules/chat/agent/utils/response-cleaner.util.ts` exists, has proper TypeScript types, and compiles with `npx tsc -p apps/savvist-backend/tsconfig.app.json --noEmit`.

---

### Task 1.2 [DONE] [AGENT] Create unit tests for `response-cleaner.util.spec.ts`

Create `apps/savvist-backend/src/app/modules/chat/agent/utils/response-cleaner.util.spec.ts`.

Include test cases for:
1. Exact whole-text duplication (verbatim copy of Entry 0 from `logs.json`).
2. Glued inexact draft repetition (verbatim copy of Entry 1 from `logs.json`).
3. Adjacent repeated sentences within a paragraph (e.g. `"You have 1 upcoming expense. You have 1 upcoming expense."`).
4. Glued sentence boundary without double newline (e.g. `"Would you like to buy?You have a strong cash position."`).
5. Safe non-repeated multi-paragraph response with a Markdown table (must remain untouched, 0 false positive truncation).
6. Short text, empty string, and whitespace-only inputs.

**Done when:** Running `npx jest apps/savvist-backend/src/app/modules/chat/agent/utils/response-cleaner.util.spec.ts` passes with 100% passing tests.

---

## Phase 2: Fix LangGraph State Double AIMessage Emission (`respond.node.ts`)

### Task 2.1 [DONE] [AGENT] Prevent duplicate AIMessage creation in `respond.node.ts`

Open `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/respond.node.ts`.

Currently, lines 83-84 and 164 do:
```typescript
} else if (agentSteps > 0 && AIMessage.isInstance(lastMsg) && textOf(lastMsg).length > 0) {
  text = prefix + textOf(lastMsg);
}
...
return {
  messages: [new AIMessage(text)],
  ...
};
```

Update this logic:
1. Import `cleanAgentResponse` from `../../utils/response-cleaner.util`.
2. When `agentSteps > 0 && AIMessage.isInstance(lastMsg)`:
   - Clean `textOf(lastMsg)` using `cleanAgentResponse`.
   - If `prefix` is present (e.g. due reminders count), format `cleanedText = prefix + cleaned`. If no prefix, `cleanedText = cleaned`.
   - Because `lastMsg` was already appended to `state.messages` during `agent-plan`, returning `messages: [new AIMessage(cleanedText)]` appends a duplicate assistant message to the LangGraph history.
   - Instead, if `lastMsg.content === cleanedText` (no prefix and already clean), do NOT emit a new message in `messages` (return empty array `messages: []` or omit `messages` if supported by reducer, or replace `lastMsg` with `new AIMessage({ id: lastMsg.id, content: cleanedText })` so LangGraph's message reducer updates the existing message in-place rather than appending a new one). Note: LangGraph `messagesStateReducer` updates messages with matching `id`!
3. Ensure `text` cleaned with `cleanAgentResponse` is used in all return paths.

**Done when:** `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/respond.node.ts` is updated and `npx jest apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/respond.node.spec.ts` passes without errors.

---

### Task 2.2 [DONE] [AGENT] Update/Add tests in `respond.node.spec.ts`

Open `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/respond.node.spec.ts`.

Add test cases verifying:
1. When `respondNode` processes state where `agentSteps > 0` and `lastMsg` is an `AIMessage` with duplicate text, the resulting assistant message is properly deduplicated.
2. When `lastMsg` has an `id`, the emitted message preserves the `id` so `messagesStateReducer` does not append a duplicate turn to persistent checkpoint history.

**Done when:** Running `npx jest apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/respond.node.spec.ts` passes.

---

## Phase 3: Prompt & Planning Node Anti-Repetition Guard

### Task 3.1 [DONE] [AGENT] Add anti-repetition directive to `agent.prompt.ts`

Open `apps/savvist-backend/src/app/modules/chat/agent/llm/prompts/agent.prompt.ts`.

Add an explicit rule to the system prompt guidelines:
- "Single Response Only: Output your final response exactly ONCE. Do NOT repeat yourself, do not output duplicate sections or tables, do not output alternative drafts, and stop generation immediately after concluding."

**Done when:** `agent.prompt.ts` includes the anti-repetition directive and `npx jest apps/savvist-backend/src/app/modules/chat/agent/llm/prompts` (or existing tests importing `agent.prompt.ts`) pass.

---

### Task 3.2 [DONE] [AGENT] Clean LLM response in `agent-plan.node.ts` before setting thoughts and state

Open `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/agent-plan.node.ts`.

1. Import `cleanAgentResponse` from `../../utils/response-cleaner.util`.
2. When receiving `response` from `modelWithTools.invoke(messages)`:
   - If `response.content` is a string and has no tool calls (`!response.tool_calls?.length`), clean `response.content` with `cleanAgentResponse(content)` before recording to `observability.setLLMCall` and before returning `{ messages: [response] }`.
   - Update `response.content` with the cleaned content so neither observability logs nor downstream nodes receive duplicated text.

**Done when:** `apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/agent-plan.node.ts` is updated and `npx jest apps/savvist-backend/src/app/modules/chat/agent/graph/nodes/agent-plan.node.spec.ts` (if exists) or backend tests pass.

---

## Phase 4: Integration in `AgentService` and End-to-End Verification

### Task 4.1 [DONE] [AGENT] Replace inline `cleanResponse` in `agent.service.ts`

Open `apps/savvist-backend/src/app/modules/chat/agent/agent.service.ts`.

1. Replace the private `cleanResponse` method with calls to the imported `cleanAgentResponse` from `./utils/response-cleaner.util`.
2. Ensure both `replyFrom` and `this.observeService.setResponse` use `cleanAgentResponse`.

**Done when:** `agent.service.ts` delegates to `cleanAgentResponse` cleanly without duplicate inline logic.

---

### Task 4.2 [DONE] [AGENT] Verify and update `agent.service.spec.ts`

Open `apps/savvist-backend/src/app/modules/chat/agent/agent.service.spec.ts`.

1. Run existing tests to ensure all existing deduplication tests pass.
2. Add new test cases verifying that:
   - Multi-paragraph duplicate responses (Entry 0 case) are cleaned before returning and before `observability.setResponse`.
   - Glued draft responses (Entry 1 case) are cleaned before returning and before `observability.setResponse`.

**Done when:** Running `npx jest apps/savvist-backend/src/app/modules/chat/agent/agent.service.spec.ts` passes with 100% success.

---

### Task 4.3 [DONE] [AGENT] Run full backend test suite

Run the full NestJS backend test suite:
`npx nx test savvist-backend`

Ensure all tests pass and there are no compilation or lint regressions.

**Done when:** All tests in `savvist-backend` pass cleanly.
