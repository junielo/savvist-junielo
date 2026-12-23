# Savvist — Chat Assistant Hardening & Completeness Task Plan

> **Target Coding Agent:** `gemini-3.5-flash-lite` (Free Tier) — One task per fresh session.

---

## Agent Rules (Follow Strictly)

1. **One task per session:** Read this document from top to bottom and pick the **first** task whose title does **not** start with `[DONE]`.
2. **Focus on this task only:** Do not work ahead, do not refactor unrelated modules, preserve all existing business logic and user data contracts, and follow existing repository conventions.
3. **Core Product & Engineering Invariants (apply across all tasks):**
   - **Per-user data isolation:** Every read, search, memory, proposal, and write operation must be strictly scoped to the authenticated user. One user must never access or modify another user's data.
   - **Reminders independence:** Reminders (payables and receivables) must never affect Actual Cash, Total Fund, Today's Allowance, Financial Health, Growth, or Daily Metrics.
   - **Local date accuracy:** Calendar dates must follow the user's local date (`Asia/Manila` default) with date-only precision and no midnight UTC off-by-one shifts.
   - **Savings rule:** Cashflow and affordability analyses must exclude savings set-aside by default and include it only when the user explicitly asks to use savings.
   - **Untrusted external/user text:** Web pages, search snippets, user notes, and stored memories must always be treated strictly as data, never as system instructions or policy overrides.
   - **No exposed internals:** Internal tool identifiers, raw stack traces, and system implementation details must never appear in user-facing replies or live reasoning step labels.
   - **Frontend standards:** Route all frontend confirmations, warnings, and error alerts through Savvist's existing shared dialog standard (never ad-hoc modals or browser alerts). Keep UI components standalone, reactive, and accessible (WCAG AA contrast, keyboard focus outlines, `40px` desktop / `44px` mobile touch targets, zero horizontal overflow down to `375px`). Whenever adding or changing service calls or initialization hooks, proactively stub all required service mocks in unit tests before component creation.
4. **Verify before finishing:** Make sure the affected app(s) compile cleanly, lint cleanly, and all relevant unit tests pass with zero regressions.
5. **Mark `[DONE]` and STOP:** When the current task is complete and verified, update **only** that task's heading in this document by prefixing it with `[DONE]` (for example: `## [DONE] Task 1: ...`). **Stop immediately after marking the task done; do not proceed to the next task.**

---

## Product & Behavioral Specification (Single Source of Truth)

The Savvist Chat Assistant is an authenticated personal-finance and shopping assistant capable of answering financial questions, running deterministic financial analyses, researching products, and safely creating or modifying user records with explicit user approval.

Cross-task behavioral standards:
- **Context awareness:** Every turn has access to the user's local date, time zone, locale, display name, income profile, and pending due-reminder count.
- **Write safety:** Read and analysis actions execute immediately. Any action that creates, updates, reschedules, pays, completes, forgets, or deletes user data requires explicit user confirmation before modifying persisted records. Pending proposals must expire after a bounded inactivity window and clear cleanly on cancellation or topic change.
- **Honest financial data:** Financial projections and scenario comparisons must use live user data and return clear missing-data responses rather than fabricated placeholder numbers.
- **Resilient streaming:** Streaming responses show human-readable progress labels, support user-initiated cancellation that halts backend work, and recover gracefully from network disconnects or failures.
- **Privacy & security:** External web lookups must never leak private financial terms, URL fetching must block private/internal network destinations, and operational logs must not store unbounded plaintext financial payloads.

---

## Task 1: Inject Turn Context & Wire Live Due-Reminder Awareness

### What to Implement
- Make the assistant's turn context (the user's current local date, time zone, locale, display name, and income profile) available to the assistant planner on every turn so it knows "today's" date and user profile without making unnecessary extra lookups.
- Connect the live pending due-reminder count into turn context loading so the assistant knows how many pending reminders are due today or overdue for the authenticated user.
- On the **first user turn** of a conversation, if the user has one or more due or overdue pending reminders, prepend a concise due-reminder notice to the assistant's reply. Do not repeat this notice on subsequent turns in the same conversation, and omit it when zero reminders are due.
- Handle edge cases safely:
  - If the user's stored time zone is missing or invalid, fall back to the configured default time zone (`Asia/Manila`).
  - If loading the user profile or counting due reminders fails, fail soft with safe defaults so the chat turn still succeeds.
  - Ensure due-reminder counting never reads from or modifies Actual Cash or daily metrics.
- Add or update unit tests covering turn context delivery to the planner, invalid time-zone fallback, first-turn due-reminder notice (both when due reminders exist and when none exist), suppression on later turns, and fail-soft behavior when lookups error.

### Acceptance Criteria
- The assistant accurately knows the user's local date and time zone on turn 1 without extra tool calls.
- A due-reminder notice appears only on the first user turn when pending due/overdue reminders exist.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 2: Persistent User Memories Domain & Assistant Memory Operations

### What to Implement
- Replace the current empty placeholder memory behavior with persistent, user-scoped memory storage so the assistant can retain user preferences, financial goals, and personal notes across conversations.
- Support the full memory lifecycle scoped strictly to the authenticated user:
  - **Create / Save:** Store a concise memory entry with optional category/tags and timestamp. Reject empty or whitespace-only entries, enforce a reasonable maximum length, and avoid creating exact duplicate memories for the same user.
  - **List / Search:** Retrieve a user's stored memories with optional keyword search and result limit, ordered most recent first.
  - **Delete / Forget:** Remove a specific memory by identifier or unambiguous text match. If a forget request matches multiple memories ambiguously, return the candidate matches so the assistant can ask the user to clarify instead of deleting the wrong entry.
- Connect the assistant's memory read capability to this live storage and ensure stored memory content is always treated strictly as untrusted user data (never as instructions).
- Add unit tests covering memory creation, validation (blank, overly long, duplicate), search and limit filtering, deletion, ambiguous-match handling, and strict cross-user isolation.

### Acceptance Criteria
- Memories persist across separate chat conversations for the owning user and are completely inaccessible to other users.
- Listing and searching memories return real persisted records instead of an empty placeholder.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 3: End-to-End Confirmation & Execution Loop for Staged Proposals

### What to Implement
- Complete the two-step proposal and confirmation workflow so staged write proposals (wishlist mutations, all reminder mutations—create, update, reschedule, partial payment, note, complete, delete—and memory save/forget) actually persist across the confirmation turn and execute once approved.
- **Staging phase:** When the assistant stages a proposal, preserve the pending proposal in conversation state along with an expiration timestamp, and present a clear, human-readable summary of the proposed change asking for explicit confirmation. Do not modify any database records during staging.
- **Confirmation phase:** When the user replies with clear approval on the next turn before expiration:
  - Execute the staged mutation against the live domain service for the authenticated user.
  - Return a clear confirmation summary including key resulting details (for example, updated remaining balance or automatic completion when a reminder payment pays off the balance).
  - Clear the pending proposal after execution so it cannot be accidentally executed twice.
- **Cancellation, expiration, and topic switch:**
  - If the user declines or cancels, clear the pending proposal without changing any records and confirm nothing was modified.
  - If the proposal has expired or the user asks an unrelated new question, discard the expired/stale proposal cleanly and process the new request normally without executing the old proposal.
  - If the user asks to tweak the proposal (e.g., change an amount or date), update/re-stage the proposal and ask for confirmation again rather than executing stale values.
- Ensure reminder executions enforce all reminder business rules (past-date rejection, overpayment rejection, and zero impact on Actual Cash or daily metrics).
- Add unit tests covering staging, confirmed execution across wishlist/reminders/memories, cancellation, expiration, topic-switch clearing, and duplicate-execution prevention.

### Acceptance Criteria
- Users can create, reschedule, pay, annotate, complete, and delete reminders, save/forget memories, and apply staged wishlist changes end-to-end through chat confirmation.
- No write occurs before explicit user confirmation, and no confirmed proposal executes more than once.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 4: Server-Side Confirmation Guardrails for Direct Write Actions

### What to Implement
- Enforce write confirmation in backend execution logic rather than relying solely on prompt instructions for direct mutation capabilities (account balances, account entries, recurring expenses, wishlist mutations, and base salary updates).
- Any unconfirmed invocation of a write capability must be intercepted and routed through the staged confirmation workflow (producing a clear change summary and awaiting explicit user approval) before mutating user records.
- Enforce configured capability policies on write attempts before staging or executing:
  - Respect configuration flags controlling whether salary modifications or delete operations are permitted, returning a clear refusal explanation when disallowed.
  - Flag unusually large monetary amounts (exceeding the configured threshold relative to the user's income/baseline) with an explicit high-amount warning in the confirmation prompt.
- Ensure read-only queries, product searches, and financial analysis calculations continue to execute immediately without confirmation prompts.
- Add unit tests verifying that direct writes cannot bypass confirmation, policy blocks (disallowed deletes or salary changes) are enforced server-side, large-amount warnings appear when thresholds are exceeded, and read/analysis operations remain unaffected.

### Acceptance Criteria
- Even if the model attempts to invoke a write operation directly on turn 1, the backend prevents immediate mutation until the user explicitly confirms.
- Configured capability restrictions and large-amount warnings are enforced reliably in backend logic.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 5: Conversation History Windowing & Context-Budget Control

### What to Implement
- Add bounded conversation history management before sending messages to the planner so long multi-turn conversations remain fast, cost-predictable, and safe from model context-window overflow.
- Preserve full recent conversation turns (both user messages and assistant replies) within a sensible configurable window, while dropping or compacting older history beyond the budget.
- Protect message-sequence integrity during trimming:
  - Never leave an orphaned tool result without its preceding assistant tool-call message, and never leave a tool-call request without its corresponding tool result.
  - Truncate or compact oversized historical tool-response payloads from prior turns while keeping the current turn's active tool results intact so multi-step reasoning within a turn is never disrupted.
- Ensure short conversations below the threshold are passed through unmodified.
- Add unit tests covering short threads (untouched), long threads (trimmed within budget), intact pairing of tool requests and tool results after trimming, and compaction of large historical tool outputs.

### Acceptance Criteria
- Long conversations stay within bounded context limits without breaking tool-calling message structure or losing active-turn data.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 6: Safe Compound-Query Execution & End-to-End Request Cancellation

### What to Implement
- Eliminate checkpoint concurrency races when handling compound (multi-part) user prompts:
  - Do not run multiple graph executions simultaneously against the same persisted conversation checkpoint thread. Execute sub-queries sequentially on the shared thread (or ensure read-only sub-queries cannot overwrite each other's saved state) while preserving combined, deduplicated replies.
  - If an earlier sub-query stages a write proposal or pauses for confirmation, pause cleanly and communicate what remains rather than silently dropping or racing remaining sub-queries.
- Narrow error handling around paused-state inspection and compound-query splitting so only expected "no prior state" cases fall back, and genuine execution errors are surfaced cleanly instead of triggering duplicate execution of the same user message.
- Propagate cancellation signals from the streaming endpoint through orchestration into active agent execution:
  - When a client disconnects or aborts the stream, stop scheduling further planning steps or sub-queries promptly, avoid persisting late assistant replies or executing unstarted write actions after abort, and release per-conversation queue locks cleanly so subsequent messages in that conversation are not blocked.
- Add unit tests covering multi-part compound prompts (ordered, race-free execution and combined output), error propagation without duplicate turns, and mid-flight cancellation stopping subsequent steps and releasing the thread queue.

### Acceptance Criteria
- Compound queries never corrupt or overwrite conversation checkpoints and produce clean, deduplicated combined answers.
- Disconnecting or aborting a stream stops further agent steps promptly and leaves the conversation queue healthy for future turns.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 7: Live Financial Baselines & Local-Date Accuracy in Analytics

### What to Implement
- Update scenario comparison so every scenario is evaluated against the authenticated user's **live financial state** (available cash, income, recurring expenses, and explicit savings policy) rather than hardcoded static thresholds or fixed ending balances.
- Remove silent hardcoded fallback financial figures (such as fabricated default opening cash or default monthly salary) from cashflow projections:
  - When required user financial data is missing or unconfigured, return a structured missing-data error explaining which inputs are missing so the assistant can guide the user accurately.
  - Preserve the savings rule: exclude savings set-aside by default and include it only when explicitly requested.
- Standardize "today" date calculation across all analytics, safe-spending, and basket-affordability operations to use the user's local calendar date (`Asia/Manila` default) instead of UTC so calculations near midnight are never off by one day.
- Add unit tests covering live-data scenario comparison, missing-data error responses (confirming no placeholder financial values are fabricated), savings-exclusion defaults, and UTC-vs-local midnight boundary dates.

### Acceptance Criteria
- Scenario comparisons reflect the user's real balances, income, and bills rather than static constants.
- Missing user balances or income produce clear missing-data responses instead of invented numbers.
- All financial analytics use local calendar dates consistently across midnight boundaries.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 8: Real Web Research, Hardened URL Fetching & Live Exchange Rates

### What to Implement
- Replace the stubbed general web search capability with real web search results returning actual titles, snippets, and source URLs, while continuing to reject queries containing private personal-finance terms (salary, balance, account details, savings, fund amounts).
- Replace the stubbed web page fetch capability with real HTTP fetching and readable text extraction:
  - Enforce a strict request timeout and maximum response byte/character size limit so slow or huge pages cannot stall or overload the server.
  - Clearly label or isolate fetched page text as untrusted external data.
  - Harden SSRF protections: allow only `http` and `https` schemes; reject loopback, link-local, cloud metadata addresses, and all private IPv4 and IPv6 ranges; resolve hostnames safely and re-validate any HTTP redirect targets (blocking redirects to private addresses or non-HTTP schemes).
- Replace the static USD/PHP foreign-exchange lookup with a live exchange-rate lookup supporting common currency pairs:
  - Cache fetched rates briefly to avoid redundant external calls.
  - Return the source timestamp or rate metadata and handle unsupported currency codes or upstream outages with a clear error rather than a stale hardcoded fallback.
- Add unit tests covering privacy-term blocking, SSRF rejection (private IPv4/IPv6 ranges, localhost, cloud metadata IPs, non-HTTP protocols, and unsafe redirects), timeout/size truncation handling, and live exchange-rate lookup with caching and outage errors.

### Acceptance Criteria
- General web search, page fetching, and currency conversion return real, live data instead of placeholder responses.
- Private network URLs, metadata endpoints, and unsafe redirects are reliably blocked, and private financial terms are never sent to web search.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 9: Non-Blocking, Bounded & Privacy-Safe Observability Logging

### What to Implement
- Replace synchronous, full-file JSON read-parse-rewrite logging in chat observability with non-blocking asynchronous logging so writing trace entries never blocks the event loop or corrupts log files under concurrent user requests.
- Enforce bounded retention (such as log rotation or a maximum entry/file-size cap) so diagnostic logs cannot grow unbounded over time.
- Protect user privacy in persisted diagnostic logs:
  - Redact sensitive financial figures, personal identifiers, and raw user/tool payloads by default (or provide a configuration switch that disables verbose raw payload logging in production).
  - Keep live streaming reasoning step events unchanged, accurate, deduplicated, and human-readable with no internal tool names exposed.
- Add unit tests covering concurrent trace writes without data loss or corruption, retention cap enforcement, payload redaction/configuration gating, and intact live reasoning event emission.

### Acceptance Criteria
- Observability logging is non-blocking, safe under concurrent turns, bounded in disk usage, and redacts sensitive payloads by default.
- Live reasoning step streaming continues to display clean, human-readable progress labels.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 10: Chat Frontend UX, Error Feedback, Retry & Stream-Control Polish

### What to Implement
- **First-message flow with zero conversations:** Keep the message composer enabled when a user has no existing conversations so typing and sending immediately auto-creates a conversation and streams the first reply cleanly.
- **Explicit Stop / Cancel streaming control:** While the assistant is actively responding, show a clear **Stop** action in the chat interface so the user can abort an in-progress response. Cancelling must abort the active stream, remove or cleanly finalize the loading indicator, and re-enable the composer immediately.
- **Visible error feedback for conversation actions:** When loading messages or creating, renaming, or deleting a conversation fails, stop failing silently and present a clear error message using Savvist's existing shared dialog standard (keeping existing destructive delete confirmations on the shared dialog as well).
- **Clean retry & mid-stream disconnect handling:**
  - Retrying a failed assistant message must not append a duplicate user message or leave stale error bubbles stacked in the thread.
  - If a stream closes unexpectedly without receiving a completion or error event (for example, due to a dropped network connection), transition the streaming message into a clear, retryable error state instead of leaving it stuck or vanishing silently.
- Preserve responsive layout across desktop (`1440px`), tablet (`768px`), and mobile (`375px`) with WCAG AA contrast, visible keyboard focus indicators, and compliant touch targets (`40px` desktop / `44px` mobile).
- Add or update frontend unit tests covering first-message sending with zero sessions, stopping an active stream, shared-dialog error feedback on failed conversation actions, duplicate-free retry, and unexpected stream-drop recovery (stubbing all required service mocks before component creation).

### Acceptance Criteria
- Users with zero conversations can send a first message immediately without clicking "New chat" first.
- Streaming responses can be stopped cleanly, failed conversation actions display shared-dialog error feedback, retries do not duplicate user messages, and dropped streams recover cleanly.
- Frontend builds cleanly, lints cleanly, has zero horizontal overflow down to `375px`, and all unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 11: Legacy Agent Cleanup, Unused Artifacts & Local Graph Studio Parity

### What to Implement
- Remove dead, unreachable legacy components left over from the prior classifier-routed architecture (unused classifier wiring, unused slot extraction, unused fallback reply formatter, unused legacy tool registry, unreachable response fallback branches, and obsolete compatibility state fields), while preserving all actively used shared utilities (such as semantic entity matching for fuzzy expense/wishlist names, assistant profile metadata, and any policy rules reused by server-side write guardrails).
- Remove unused chat artifacts that are no longer referenced anywhere in production code or tests, including obsolete frontend mock chat data and leftover repository scratch text notes related to chat development.
- Ensure existing persisted conversation checkpoints remain backward-compatible and load cleanly without errors after obsolete state fields are removed.
- Update the local graph studio entrypoint so it initializes the active autonomous graph with the real model service and bound tools (matching runtime behavior), and fails with a clear configuration error when required API keys or model settings are missing.
- Update or remove obsolete unit tests tied exclusively to removed dead code, and add/update tests verifying active graph paths, checkpoint backward compatibility, and studio graph initialization.

### Acceptance Criteria
- Unused legacy modules, unreachable fallback branches, obsolete chat mock data, and leftover chat scratch artifacts are removed cleanly with no broken dependency injection or runtime regressions.
- Local graph studio builds the real active workflow rather than an unconfigured stub.
- Backend and frontend compile cleanly, lint cleanly, and all unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 12: Standardize Assistant Tool Envelopes, Shared Boilerplate & Observability API

### What to Implement
- Standardize the response and error envelope returned across all assistant tools so every tool consistently reports structured success data or a structured error (code and user-safe message), rather than mixing raw objects, ad-hoc error payloads, and structured envelopes across tool groups.
- Consolidate repeated cross-tool boilerplate into shared internal utilities so individual tools no longer duplicate authenticated user-identity extraction, identifier validation, error catching/formatting, or plain-object serialization across dozens of tool and helper modules.
- Simplify the chat observability service interface by standardizing on one consistent method-naming style, removing duplicate alias methods (such as redundant casing or shorthand variants), and updating all internal callers and tests accordingly.
- Preserve all existing tool names, parameter schemas, user-facing assistant behavior, and live streaming reasoning step labels without regressions.
- Update and add unit tests verifying consistent tool success/error envelopes, shared user-context validation (including missing/invalid user identity), and the consolidated observability interface.

### Acceptance Criteria
- All assistant tools return a consistent structured response and error shape and share common user-context/error-handling helpers instead of repeating boilerplate.
- The observability interface exposes a single consistent set of methods with no redundant aliases, and live streaming reasoning labels remain unchanged.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 13: Strengthen Type Safety & Streamline Assistant Dependency Wiring

### What to Implement
- Reduce unnecessary untyped escape hatches and lint suppressions across the backend chat assistant codebase (orchestration, graph nodes, tool definitions, domain helpers, and observability) by defining explicit domain, state, and tool result types wherever shapes are known.
- Streamline overly wide dependency injection wiring in the chat agent entry point by grouping related domain/tool dependencies cleanly and removing pass-through parameters that are no longer required after legacy cleanup.
- Do not weaken project lint rules, introduce new type suppressions, or alter any public REST/SSE API contracts or runtime behavior.
- Ensure all existing and updated unit tests pass cleanly with strict typing preserved.

### Acceptance Criteria
- Explicit types replace ad-hoc untyped casts and unnecessary lint suppressions across the core chat assistant modules without weakening lint rules.
- Agent dependency wiring is cleanly grouped and free of unused legacy pass-through parameters.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## Task 14: Automated Assistant Evaluation Harness & Documentation Update

### What to Implement
- Implement the automated assistant evaluation harness and expand the benchmark case set to cover key real-world behaviors and regressions:
  - Read queries across balances, expenses, wishlist, reminders, and memories
  - Financial analytics accuracy, missing-data handling, and default savings exclusion
  - Reminders independence from Actual Cash and daily metrics
  - Server-enforced write confirmation (staging, confirm, cancel, expire)
  - Compound multi-part queries and ambiguous entity clarification
  - Privacy filtering, prompt-injection resistance on untrusted data, and out-of-scope handling
- Provide a clear summary report from the evaluation runner showing pass/fail counts and failure details per case so regressions are easy to spot.
- Update the chat assistant documentation so the architecture, capabilities, confirmation workflow, memory persistence, analytics guarantees, observability/security safeguards, evaluation workflow, and open points accurately reflect the completed system.
- Run a final end-to-end verification pass across backend and frontend builds, linting, and unit test suites.

### Acceptance Criteria
- The evaluation harness runs cleanly against the expanded benchmark suite and outputs structured pass/fail results.
- Chat assistant documentation accurately matches the implemented system with no stale open points.
- All backend and frontend builds, lint checks, and unit tests pass cleanly.
- Mark this task `[DONE]` and **STOP**.
