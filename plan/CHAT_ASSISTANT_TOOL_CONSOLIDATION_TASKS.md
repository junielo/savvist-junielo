# Savvist — Chat Assistant Tool Consolidation Task Plan

> **Target Coding Agent:** `gemini-3.5-flash-lite` (Free Tier) — One task per fresh session.
> **Prerequisite:** Complete `plan/CHAT_ASSISTANT_TASKS.md` (especially persistent user memories and server-side write confirmation guardrails) before starting this plan.

---

## Agent Rules (Follow Strictly)

1. **One task per session:** Read this document from top to bottom and pick the **first** task whose title does **not** start with `[DONE]`.
2. **Focus on this task only:** Do not work ahead, do not refactor unrelated modules, preserve all existing business logic, REST/SSE contracts, and user data invariants, and follow existing repository conventions.
3. **Core Product & Engineering Rules (apply across all tasks):**
   - **Zero capability regression:** Every Savvist read, analysis, and write capability (balances, accounts, expenses, wishlist, reminders, memories, profile/salary, daily metrics, record logs, shopping affordability) must remain fully supported after consolidation.
   - **Server-side confirmation safety:** Every consolidated write tool must remain gated by server-side confirmation, configured capability flags (disallowed deletes or salary changes), and high-amount warnings. No write may execute before explicit user approval.
   - **Per-user data isolation:** Every read, search, and mutation must remain strictly scoped to the authenticated user.
   - **Reminders independence:** Reminders (payables and receivables) must never affect Actual Cash, Total Fund, Today's Allowance, Financial Health, Growth, or Daily Metrics.
   - **Local date accuracy & savings rule:** Calendar dates must follow the user's local date (`Asia/Manila` default) with no UTC off-by-one shifts, and financial projections/affordability checks must exclude savings set-aside unless the user explicitly asks to include savings.
   - **Strict Savvist-only scope & no exposed internals:** Keep the assistant focused strictly on Savvist personal finance and shopping affordability. Never expose internal tool identifiers or raw errors in user replies or streaming reasoning labels.
   - **Standardized tool envelopes:** Every consolidated tool must return Savvist's standard structured success/error envelope and reuse shared user-context and error-handling helpers.
4. **Verify before finishing:** Make sure the backend compiles cleanly, lints cleanly, and all relevant unit tests pass with zero regressions.
5. **Mark `[DONE]` and STOP:** When the current task is complete and verified, update **only** that task's title in this document by adding `[DONE]` right before the task title (for example: `## [DONE] Task 1: ...`). **Stop immediately and do not proceed to the next task.**

---

## Technical Specification (Single Source of Truth)

The chat assistant currently binds **61 tools** across CRUD wrappers, 15 `propose_*` duplicates, research helpers, and analytics tools. Binding this many overlapping tools degrades tool-selection accuracy and inflates prompt tokens on `gemini-3.5-flash-lite`.

This plan consolidates the bound toolset down to **35 focused, non-overlapping Savvist tools** (a ~43% reduction) while keeping schemas clean and easy for a lightweight model to invoke accurately:

| Domain | Before | After | Target Consolidated Tools |
| --- | ---: | ---: | --- |
| **Balances & Accounts** | 9 | 6 | `get_balances` (with optional daily status), `list_accounts`, `get_balance_history` (with optional daily deltas), `get_financial_health_breakdown`, `update_account_balance`, `create_account_entry` (single + batch) |
| **Expenses** | 7 | 4 | `list_expenses` (returns untruncated monthly total), `get_pending_payables`, `create_expense` (single + batch), `manage_expense` (`update`, `delete`, `mark_paid`) |
| **Wishlist** | 8 + 6 `propose_*` | 5 | `list_wishlist`, `aggregate_wishlist`, `list_wishlist_contexts` (with optional summaries), `create_wishlist` (standalone + optional `contextName` batch), `manage_wishlist` (`update`, `purchase`, `undo_purchase`, `swap`, `delete`) |
| **Reminders** | 1 + 7 `propose_*` | 3 | `list_reminders`, `create_reminder`, `manage_reminder` (`update`, `reschedule`, `payment`, `note`, `complete`, `delete`) |
| **Memories** | 1 + 2 `propose_*` | 2 | `list_memories`, `manage_memory` (`save`, `forget`) |
| **Profile, Metrics & Logs** | 5 | 5 | `get_profile`, `get_allowance`, `update_base_salary`, `get_daily_metrics`, `get_record_logs` |
| **Analytics** | 7 | 6 | `cashflow_projection`, `evaluate_basket_affordability`, `compare_scenarios`, `get_safe_spending_range`, `expense_calendar`, `analyze_spending` (`burn_rate`, `pattern`, `both`) |
| **Shopping & Date Utilities** | 8 | 4 | `research_product` (`search` or `price_stats`), `fx_rate`, `resolve_date_phrase`, `get_paydays` *(retire general-purpose `web_search` / `web_fetch` and PC-specific `check_build_completeness` to enforce Savvist-only scope)* |
| **Total** | **61** | **35** | **<= 35 focused, non-overlapping Savvist tools** |

Negative constraints:
- Do **not** collapse unrelated domains into generic catch-all mega-tools with overly deep nested schemas.
- Do **not** weaken Zod schema validation or remove explicit enum/date-format constraints when merging tools.
- Do **not** leave any retired `propose_*` or duplicate tool registered in `getWrappedServiceTools`.

---

## [DONE] Task 1: Consolidate Wishlist Tools & Retire `propose_wishlist_*` Wrappers

### What to Implement
- Consolidate the 14 wishlist tools (`8` wrapped + `6` `propose_wishlist_*`) down to **5** focused tools:
  - Keep `list_wishlist` and `aggregate_wishlist` focused on querying and aggregating wishlist items.
  - Extend `list_wishlist_contexts` with an optional `includeSummary` flag (and optional `contextName` filter) that returns pending/purchased counts, totals, and stale price counts, and retire `get_wishlist_context_summary`.
  - Unify `create_wishlist` and `create_wishlist_batch` into a single `create_wishlist` tool that creates standalone items when `contextName` is omitted, or creates a new wishlist context and batch of items when `contextName` is provided.
  - Replace `update_wishlist`, `delete_wishlist`, and all `propose_wishlist_*` tools (`propose_wishlist_create`, `propose_wishlist_batch`, `propose_wishlist_update`, `propose_wishlist_purchase`, `propose_wishlist_delete`, `propose_wishlist_swap`) with a single `manage_wishlist` tool supporting `action: 'update' | 'purchase' | 'undo_purchase' | 'swap' | 'delete'`.
- Wire `create_wishlist` and `manage_wishlist` into the server-side write confirmation and capability-guardrail flow so every wishlist mutation (including priority swaps and deletes) requires explicit user approval before mutating persisted records.
- Update streaming tool-name translation labels for the consolidated wishlist tools.
- Update and add unit tests covering single/batch creation, context listing with summaries, every `manage_wishlist` action (including `undo_purchase` and `swap`), schema validation rejections, and server-side confirmation interception.

### Acceptance Criteria
- Wishlist tools are reduced from 14 bound tools to 5 with zero loss of wishlist functionality.
- All wishlist writes remain strictly gated by server-side confirmation and policy checks.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 2: Consolidate Reminder & Memory Write Tools & Remove `proposal-tools.ts`

### What to Implement
- Replace the 7 separate `propose_reminder_*` tools (`propose_reminder`, `propose_reminder_update`, `propose_reminder_reschedule`, `propose_reminder_payment`, `propose_reminder_note`, `propose_reminder_complete`, `propose_reminder_delete`) with 2 focused server-confirmed reminder write tools alongside `list_reminders`:
  - `create_reminder`: creates a reminder (`payable` or `receivable`) with message, due date (`YYYY-MM-DD`), optional amount, counterparty, and note.
  - `manage_reminder`: handles `action: 'update' | 'reschedule' | 'payment' | 'note' | 'complete' | 'delete'` targeting an existing reminder by ID or title, enforcing all reminder business rules (past-date rejection, overpayment rejection, auto-completion on full payoff, and zero impact on Actual Cash or daily metrics).
- Replace `propose_memory` and `propose_forget_memory` with a single server-confirmed `manage_memory` tool supporting `action: 'save' | 'forget'` alongside `list_memories`, preserving blank/length/duplicate validation and ambiguous-match clarification on forget.
- Remove the retired `proposal-tools.ts` registry (and any now-unused `propose_*` interception special cases in the tool execution node if superseded cleanly by the unified server-side write guardrail).
- Update streaming tool-name translation labels for `create_reminder`, `manage_reminder`, and `manage_memory`.
- Update and add unit tests covering every reminder and memory action, server-side confirmation interception, business-rule rejections, and removal of all `propose_*` tools from the bound registry.

### Acceptance Criteria
- Zero `propose_*` tools remain bound to the agent; reminders use 3 tools and memories use 2 tools.
- Every reminder and memory mutation remains strictly gated by server-side confirmation and preserves all domain invariants.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 3: Consolidate Balance, Account & Expense Tools

### What to Implement
- Consolidate the 9 balance/account tools down to **6** focused tools:
  - Merge `create_account_entry` and `create_account_entry_batch` into a single `create_account_entry` tool accepting either single-account fields (`name`, `type`, `sortOrder`) or a batch `entries` array.
  - Extend `get_balances` with an optional `includeDailyStatus` flag (defaulting appropriately when checking today's status) so it covers entered vs. missing daily balance accounts, and retire `get_daily_entry_status`.
  - Extend `get_account_balance_history` (or rename cleanly to `get_balance_history`) with an optional `includeDeltas` flag that computes day-over-day net changes, spent, and received amounts, and retire `get_daily_deltas`.
  - Keep `list_accounts`, `get_financial_health_breakdown`, and `update_account_balance` unchanged in core behavior.
- Consolidate the 7 expense tools down to **4** focused tools:
  - Ensure `list_expenses` returns the untruncated monthly/overall expense total alongside filtered rows (supporting optional `month: 1–12`), and retire `get_expenses_total`.
  - Keep `get_pending_payables` and `create_expense` (which already supports single and batch creation).
  - Merge `update_expense`, `delete_expense`, and `mark_expenses_paid` into a single server-confirmed `manage_expense` tool supporting `action: 'update' | 'delete' | 'mark_paid'` (preserving batch `items[]` support for `mark_paid` and fuzzy name matching).
- Ensure `create_account_entry`, `update_account_balance`, `create_expense`, and `manage_expense` all remain gated by server-side confirmation, capability policy flags (such as disallowed deletes), and high-amount warnings.
- Update streaming tool-name translation labels and unit tests covering every merged read flag, single/batch creation, `manage_expense` action, and server-side confirmation enforcement.

### Acceptance Criteria
- Balances/accounts use 6 tools and expenses use 4 tools with zero loss of read or write functionality.
- All balance, account, and expense writes remain strictly gated by server-side confirmation and policy checks.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 4: Consolidate Analytics & Scope Research Tools Strictly to Savvist

### What to Implement
- Consolidate overlapping spending analytics tools:
  - Merge `estimate_burn_rate` and `spending_pattern` into a single `analyze_spending` tool supporting `mode: 'burn_rate' | 'pattern' | 'both'`, optional `days` (1–365), and optional `groupBy` (`dayOfWeek`, `nthWeek`, `month`), preserving all existing burn-rate confidence, outlier detection, and peak-period outputs.
  - Keep `cashflow_projection`, `evaluate_basket_affordability`, `compare_scenarios`, `get_safe_spending_range`, and `expense_calendar` crisp and dedicated.
- Consolidate and strictly scope shopping/research tools to Savvist personal finance:
  - Merge `find_products` and `price_lookup` into a single `research_product` tool supporting `mode: 'search' | 'price_stats'` (with optional `maxPrice`, `count`, `condition`, and `region` defaulting to `PH`) for shopping and wishlist affordability checks.
  - Keep `fx_rate`, `resolve_date_phrase`, and `get_paydays`.
  - Unbind general-purpose `web_search`, `web_fetch`, and hardware-specific `check_build_completeness` from the Savvist agent toolset so the assistant stays strictly within Savvist personal finance and purchase-planning scope and never drifts into general-purpose web browsing.
- Update streaming tool-name translation labels and unit tests covering `analyze_spending` modes, `research_product` modes, local-date and savings-exclusion invariants, and confirming general web browsing tools are no longer bound.

### Acceptance Criteria
- Analytics use 6 tools and shopping/date utilities use 4 tools, bringing total bound agent tools to **<= 35**.
- General-purpose web browsing tools are unbound so the assistant operates strictly as a Savvist personal finance assistant.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 5: Prompt Tightening, Savvist-Only Scope Policy & Tool-Budget Guardrail Test

### What to Implement
- Update `agent.prompt.ts` to match the consolidated toolset and reinforce Savvist-only assistant behavior:
  - Remove outdated references to `propose_*` tools, manual confirmation instructions superseded by server-side confirmation, and general web browsing.
  - Add an explicit **Savvist-only domain policy** instructing the assistant to assist solely with personal finance, balances, expenses, wishlist/purchase affordability, reminders, financial projections, and Savvist features, and to politely redirect off-topic requests back to Savvist capabilities.
  - Keep tool-usage guidance concise so system prompt token usage stays lean for `gemini-3.5-flash-lite`.
- Audit every remaining bound tool's name, description, and Zod parameter descriptions to eliminate verbose boilerplate, contradictory hints, or references to retired tools.
- Audit `tool-name-translator.ts` so 100% of remaining bound tools have explicit, friendly human-readable streaming labels and zero dead entries remain.
- Add a regression test suite verifying:
  - Total bound tool count returned by `getWrappedServiceTools` is strictly `<= 35` with unique names.
  - Every bound tool has an explicit entry in `tool-name-translator.ts` and never leaks raw tool names.
  - Every write tool is registered in the server-side confirmation guardrail allowlist/denylist.

### Acceptance Criteria
- System prompt enforces strict Savvist-only scope and accurately reflects the consolidated toolset with no stale references.
- Regression tests enforce the `<= 35` tool budget, 100% streaming-label coverage, and 100% write-guardrail coverage.
- Backend compiles cleanly, lints cleanly, and all relevant unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 6: Documentation Update & Final End-to-End Verification

### What to Implement
- Update chat assistant documentation (`docs/CHAT_ASSISTANT.md` and any related agent docs) to reflect the consolidated tool catalog, removal of `propose_*` duplicates, Savvist-only scope policy, and updated tool count.
- Update any benchmark/evaluation cases in the chat assistant evaluation suite that referenced retired tool names so all automated evaluations pass against the consolidated toolset.
- Run a full end-to-end verification pass across backend compilation, linting, and the full backend chat/agent unit test suite to confirm zero regressions.

### Acceptance Criteria
- Documentation and evaluation cases accurately match the consolidated Savvist toolset.
- Backend builds cleanly, lints cleanly, and all unit tests pass with zero regressions.
- Mark this task `[DONE]` and **STOP**.
