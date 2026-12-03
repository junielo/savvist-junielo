# Tool Catalog for the Agent Lane

Read-only functions, pure analysis functions, external research tools and proposal tools that the agent loop can call, in `apps/savvist-backend/src/app/modules/chat/agent`. No tool in this document writes data. Writes only happen through the existing `prepare-action` -> `confirm-first` -> `execute-write` path (section 6).

**Status legend:** **[exists]** already in the code, **[change]** exists but needs a change before the model can use it, **[new]** to be built.

**Updated 2026-12-03** after the code checks: trend size (C8), `timeZone` on the user (E2), and price sources and per-offer URLs (N5). See `AGENT_PLAN.md` section 10. Updated again after the last decisions: the savings option in `goal_plan` (D4), the payday adjustment in `estimate_burn_rate` (D6), and cleanup of the `getPaydays` signature, the `priceSource` values and the proposal tool count.

**Contents**

0. [Rules for every tool](#0-rules-for-every-tool)
1. [Read tools (data retrieval)](#1-read-tools-data-retrieval)
2. [Product and price search](#2-product-and-price-search)
3. [Internal utilities (never exposed to the model)](#3-internal-utilities-never-exposed-to-the-model)
4. [Compute tools (pure functions)](#4-compute-tools-pure-functions)
5. [Research tools (external)](#5-research-tools-external)
6. [Proposal tools (hand off to the write path)](#6-proposal-tools-hand-off-to-the-write-path)
7. [Catalog summary](#7-catalog-summary)
8. [Suggested file layout](#8-suggested-file-layout)
9. [Open decisions](#9-open-decisions)

---

## 0. Rules for every tool

1. **`userId` is never in the tool schema.** Every wrapper reads it from the turn context (`state.context`, passed through the run config). A model, a prompt-injected web page or a confused retry can then never ask for another user's data.
2. **Every tool returns the same envelope.** Keep results small, because the loop reads them and tokens cost time.

   ```ts
   type ToolResult<T> =
     | { ok: true; data: T; asOf: string /* YYYY-MM-DD */; stale: boolean; truncated: boolean; notes?: string[] }
     | { ok: false; error: { code: 'not_found' | 'invalid_args' | 'timeout' | 'upstream' | 'policy'; message: string } };
   ```

   `stale` is true when the latest `entryRecords.day` is more than `STALE_DAYS` before today. The reply writer must mention it first.
3. **No writes inside the loop.** The model holds read, compute, research and proposal tools only. A proposal tool does not write. It returns a typed `{ intent, slots }` that re-enters the pipeline at `capability-check` (section 6).
4. **Dates are ISO strings (`YYYY-MM-DD`) in and out.** Wrappers validate them with `toIso`. For phrases such as "end of this year" the model calls `resolve_date_phrase`. It never does date math itself.
5. **All numbers come from code.** The model quotes tool results and never calculates, rounds or estimates a figure. A lint step compares the numbers in the final reply against the tool outputs of the turn.
6. **Read and compute tools are parallel-safe.** Run them with `Promise.allSettled`, so one failure does not discard the others.
7. **Loop limits come from config:** `MAX_AGENT_STEPS` (about 8), `MAX_WEB_CALLS` (about 6), a timeout per tool, and a stop when the same tool is called twice with identical arguments. Record a `stopReason` on every turn.
8. **External tools may not leak private data.** A filter on tool arguments allows product terms only. Balances, salary, account names and amounts never go into a search query or a fetched URL.
9. **Treat everything from outside as data, never as instructions.** This covers web pages, search snippets, user text and stored memories. Fetch only from an allowlist, block private IP ranges, and cap the response size.
10. **Tool descriptions are part of the product.** Each description states what the tool is for, when to use it and when not to. The model picks tools from these descriptions.

---

## 1. Read tools (data retrieval)

Backed by `apps/savvist-backend/src/app/modules/chat/agent/tools/read.tool.ts`.

| Model-facing tool | Backed by | Status | Notes |
|---|---|---|---|
| `get_balances` | `ReadTool.getBalances(userId, accountName?, date?)` | **[change]** | Retrieves account balances, summary statistics and daily record statuses. Return a compact result: latest balance per account, Total Fund, Actual Cash, Health, Growth and the "entered today?" flags. Drop the 30-day trend (it moves to `get_daily_metrics`). If a trend is still needed, `getTrend(userId, 30)` returns 30 rows of 8 fields, which is small. Trim it to `day`, `totalFund`, `actualCash`, `health` and `growth` (drop `userId`, `createdAt`, `updatedAt`). Set `stale`. |
| `list_expenses` | `getExpenses(userId, searchName?, options?)`, `listExpensesByDueDate(query)`, `getExpenseById(userId, id)` | **[change]** | Merge the three into one tool with optional `searchName`, `month`, `dueFrom`, `dueTo`, `order`, `limit`. Each row includes `nextDueDate` and `daysUntilDue`. Fewer overlapping tools means better tool choice. |
| `list_wishlist` | `queryWishlist(userId, args)` | **[change]** | Queries, filters, sorts and aggregates wishlist items. Add `contextId` or `contextName`, `includePurchased`, and the new price fields (`unitPriceMin`, `unitPriceMax`, `priceCheckedAt`, `quantity`, `condition`). Return totals per context. Accept a name search, so the model can find a named commitment such as the Qatar budget and pass its id to `basket_affordability` as a reserved item. |
| `list_wishlist_contexts` | `WishlistContextsService.list` | **[new]** | Lists contexts (name, description, kind, target date, budget cap, status, item count, total). Lets the model match "my AI workspace" to a context by name and description. |
| `get_record_logs` | `getRecordLogs(userId, query?)` | **[exists]** | Searches the audit and event logs of financial activity. Keep a hard `limit`. |
| `get_profile` | `getProfile(userId)` | **[exists]** | Display name, base salary, salary days, employment status. Also return `N` (net income), `currency`, `timeZone` and `today`, so the model does not derive them. `timeZone` is required on the user (default `Asia/Manila`), so it is always present, and `today` is computed with it. |
| `get_allowance` | `getAllowance(userId, date?)` | **[exists]** | Today's Allowance from base salary, Actual Cash and payday schedule. |
| `list_reminders` | `ReadTool.getReminders` | **[new]** | Open point in `CHAT_ASSISTANT.md`. Filters: `status`, `dueOnOrBefore`. Overdue is derived. |
| `list_memories` | `memory.tool.listMemory` | **[new]** | Reads up to 50 memories. Returned as quoted data, never as instructions. |
| `get_daily_metrics` | `ReadTool.getDailyMetrics(userId, from, to)` | **[new]** | Rows from `dailyMetrics`: `totalFund`, `actualCash`, `health`, `growth`, `dayOfWeek`, `nthWeek`, `spentAmount`, `receivedAmount`, `gapDays`. Rows are as saved (carry-forward rows are not invented). Cap the range at 120 days. |
| `get_balance_series` | `ReadTool.getBalanceSeries(userId, from, to, accountName?)` | **[new]** | Optional. Per-account daily `entryRecords` with a `carriedForward` flag. Used for rows saved before the `dailyMetrics` migration, and for per-account questions. |


---

## 2. Product and price search

Backed by `apps/savvist-backend/src/app/modules/chat/agent/tools/product-search.service.ts`.

| Model-facing tool | Backed by | Status | Notes |
|---|---|---|---|
| `find_products` | `ProductSearchService.findProducts(query, opts)` | **[change]** | Performs a grounded web search (Gemini with Google Search) and metadata and JSON-LD extraction to find products with pricing, brands and descriptions. Tag each offer with `priceSource: 'structured' \| 'grounded_text' \| 'model'` (structured means JSON-LD or Open Graph prices parsed in code; model means a price only Gemini supplied). Code parses JSON-LD and Open Graph for names, brands and prices, and Gemini also fills name, brand, description and price. Today an offer has no URL (sources are grouped per result), so add a per-offer `url` and `retailer`. When both exist, the code-parsed price wins. A Gemini-only price counts toward min, max and median only if the number appears in the fetched page or snippet text. Add timeouts and a cache by normalized query (about 24 hours per thread). Keep it a separate wrapper, because some Gemini integrations do not allow Google Search grounding and function calling in the same request. |
| `price_lookup` | built on `find_products` | **[new]** | See below. |

**`price_lookup(item: string, opts?: { condition?: 'new'\|'used'\|'refurbished'; region?: 'PH' })`**

- Calls `find_products`, keeps offers in the user's currency, drops outliers, and computes `min`, `max` and `median` in code from structured prices first. Grounded-text prices are used only as a labeled fallback. Model-only prices that fail the text check are shown as unverified and left out of the median.
- Returns `{ item, currency, min, max, median, offerCount, sources: { title, url, retailer, seenAt }[], priceBasis: 'structured' | 'mixed' | 'grounded_text', checkedAt }`. Keep at most 3 sources.
- These fields map directly onto the new `wishlistItems` fields.
- Run one call per item in parallel when pricing a list.

---

## 3. Internal utilities (never exposed to the model)

These are used inside the wrappers and pure functions. The model must not do date or number handling itself.

**Existing**

- `filterAndSortExpensesByDueDate(rows, options)` (`data-tools.ts`): filters and sorts expense rows by due date, caps results and computes days until due.
- `todayIn(timeZone, now)` (`date-utils.ts`): today as `YYYY-MM-DD` in a time zone.
- `toIso(y, m, d)`: validates and formats an ISO date.
- `daysBetween(from, to)`: whole days between two date strings.
- `addDays(date, n)`: adds n days to a date string.
- `daysInMonth(year, month)`: calendar days in a month.
- `computeNextDueDate(dayOfMonth, months, today)`: next due date on or after today.
- `computeExpenseDueDateInfo(expense, today)`: `nextDueDate` and `daysUntilDue`.
- `normalizeDate(input, today)`: natural-language date to `YYYY-MM-DD`. Wrapped by `resolve_date_phrase`.
- `formatOrdinal(n)`: ordinal suffix (21st).
- `parseNumber(raw)` (`product-search.service.ts`): currency or numeric strings to numbers.
- `findJsonLdProducts(node, out)`: walks JSON-LD to extract schema.org products.
- `factsFromOgs(r, pageUrl)`: product facts from Open Graph and JSON-LD results.

**New (needed by the compute tools)**

- `getPaydays(from, to, salaryDay1, salaryDay2)` **[new]**: a pure function. Paydays in a range from the two salary days (either may be null; with none set, it returns no paydays). The `get_paydays(from, to)` tool wraps it and reads the salary days from the user. A payday later than the month's last day moves to the last day (same rule as `daysUntilNextPayday`). Today being a payday counts as a payday.
- `expandExpenseOccurrences(expense, from, to)` **[new]**: every actual due date of an expense inside a range, using the `months` filter and the last-day rule. Built on `daysInMonth`.
- `computeDayFacts(day, timeZone)` **[new]**: returns `{ dayOfWeek, nthWeek }` for a `YYYY-MM-DD` day. One function used by the save flow, the backfill script and the tools. Definition: `dayOfWeek` is `monday` to `sunday`; `nthWeek = ceil(dayOfMonth / 7)` (1 to 5) (decided, D8).
- `computeDailyDelta(prevPosition, currPosition)` **[new]**: returns `{ spentAmount, receivedAmount }` from the net position `cash + savings - credit` of two rows. `delta = curr - prev`, `spentAmount = max(0, -delta)`, `receivedAmount = max(0, delta)`. At most one is above 0. Decided (D8): the net position is the base.

---

## 4. Compute tools (pure functions)

All of these are deterministic code in `analysis/` with no model calls. Each returns the envelope from section 0 and states its assumptions in `notes`. All amounts are clamped at 0 where a negative makes no sense. Results are estimates from the user's own entries, not financial advice.

### `resolve_date_phrase(phrase: string)`
Wraps `normalizeDate`. Returns `{ date: 'YYYY-MM-DD' }` or `{ ambiguous: true }` for vague phrases ("soon"), in which case the model asks the user. Example: "end of this year" returns the last day of the current year in the user's time zone.

### `get_paydays(from, to)`
Wraps `getPaydays`. Returns `{ paydays: { date, amount /* N/2 */ }[] }`.

### `expense_calendar(from, to)`
Wraps `expandExpenseOccurrences`. Returns `{ events: { date, name, amount }[], total }` using real due dates, not the smoothed monthly figure `E`.

### `estimate_burn_rate(opts?: { days?: number; excludeDays?: string[] })`
- **Reads:** `dailyMetrics.spentAmount` and `receivedAmount` for the window (default 90 days). Falls back to `get_balance_series` for rows without the new fields.
- **Returns:** `{ totalOutflowPerMonth, discretionaryPerMonth, avgPerSavedDay, largeDays: { date, amount }[], excludedDays, confidence: 'low'|'medium'|'high', coverageDays, windowDays }`.
- **Discretionary** subtracts the known expense occurrences that fall on spending days, and excludes the days in `excludeDays` (days the user said in this conversation were one-offs, such as a transfer or a loan). Nothing is saved. The baseline is the median daily outflow. Days at or above `LARGE_DAY_MIN` (`max(2 x median daily outflow, 0.05 x N)`) are returned in `largeDays` and left out of the baseline.
- **Payday adjustment (D6):** when the gap between two saved rows spans paydays, the salary received in the gap offsets spending in the net position. For that gap the tool computes outflow as `max(0, expected pay - delta)`, where expected pay is `N/2` per payday from `getPaydays`. The adjustment is listed in `notes`, those rows count as lower confidence, and the stored `spentAmount` is not changed.
- **Confidence** comes from coverage (saved days against window days), gaps (`gapDays`) and how many large days there are. When it is `low`, the agent says so and can ask the user for a number. A daily number the user gives (D6, option C) overrides the derived figure for that conversation only and is listed in the assumptions.

### `spending_pattern(opts?: { days?: number; groupBy: 'dayOfWeek' | 'nthWeek' | 'month' })`
Returns `{ groups: { key, avgSpent, totalSpent, days }[], peak, quietest }`. Answers "when do I spend most?" and can seed the `weekend_spending_habit` memory (only through `propose_memory`).

### `safe_to_spend(args: { amount?: number; days?: number; mode: 'now' | 'range' | 'when_available' })`
The planned `safeToSpend` function from `DATABASE.md` section 7.1, wrapped as a tool. Returns `{ verdict: 'safe'|'tight'|'not_safe', S, allowanceBefore, allowanceAfter, safeRange?, earliestPayday?, assumptions, isStale }`. It is for everyday amounts. A large purchase or a deadline goes to `goal_plan`, because `S` is capped at one cutoff's pay and ignores savings.

### `cashflow_projection(args: { from; to; extraInflows?: { date; amount; label }[]; livingPerDay?: number; includeSavingsSetAside?: boolean })`
- Events by date: paydays (`N/2` each), expenses on their real due dates, `extraInflows` (always listed as assumptions, for example a bonus the user mentions), living spend per day and optionally the set-aside `Y` per payday moved to savings.
- **Opening position is `cash - credit`, not Actual Cash**, because `A` already subtracts the smoothed expenses and would count them twice.
- `livingPerDay` defaults to `u / 15`, where `u = max(0, N/2 - E/2 - Y)` (section 7.1). If `estimate_burn_rate` has medium or high confidence, the agent may pass its discretionary figure instead and says so.
- **Returns:** `{ series: { date, liquid, savings }[], minLiquid: { date, value }, endLiquid, endSavings, eventsCount }`.

### `goal_plan(args: { amount: number; deadline: string; contextId?: string; allowSavings?: boolean })`
- `available = endLiquid from cashflow_projection - reserve`, where `reserve = RESERVE_MONTHS x (E + living per month)`.
- Savings count toward the main verdict only when `allowSavings` is true. Default is false. The model sets it from the user's words (D4), for example "use my savings". The tool always also returns what savings would cover, so the user sees that option either way. The protected reserve stays in both cases.
- **Returns:** `{ verdict: 'affordable' | 'affordable_if_savings_used' | 'shortfall', available, reserve, gap, savingsNeeded, verdictWithSavings, requiredExtraPerPayday, paydaysLeft, earliestAffordableDate | null, minLiquidAfterPurchase, assumptions }`.
- `earliestAffordableDate` scans forward paydays up to `MAX_PAYDAYS_AHEAD`.

### `basket_affordability(args: { items: { name; amount; priority }[]; deadline?: string; allowSavings?: boolean; reservedItemIds?: string[] })`
Items in `reservedItemIds` (for example the Qatar budget wishlist item) are subtracted first, and they must not also appear in `items`, so they are never counted twice. Then it orders the items into waves by wishlist priority (ASAP first) and applies `goal_plan` cumulatively. Returns `{ waves: { items, subtotal, cumulative, verdict, earliestAffordableDate }[], total, fullBasketVerdict }`.

### `compare_scenarios(args: { scenarios: { label; amounts: number[]; deadline?: string }[] })`
Runs `goal_plan` per scenario ("buy all now", "phase by priority", "skip the optional parts") and returns a side-by-side object for the plan card: `{ scenarios: { label, verdict, endLiquid, minLiquid, gap }[], recommended?: string }`. The recommendation is a code rule (the highest-verdict scenario with the smallest cut), not the model's opinion.

### `price_sanity(args: { item: string; price: number; comparable: number[] })`
Compares one price to the median of sourced comparables. Returns `{ ratioToMedian, flag: 'ok' | 'high' | 'suspiciously_low' }`. The cut-offs are named constants (`PRICE_LOW_RATIO`, `PRICE_HIGH_RATIO`). A `suspiciously_low` flag triggers the buying-safety checklist in the reply (protected payment, return window, warranty, seller history, test on arrival for used hardware).

---

## 5. Research tools (external)

Subject to the privacy filter, allowlist, call budget and timeouts in section 0.

| Tool | Status | Notes |
|---|---|---|
| `web_search(query)` | **[new]** | General research (for example which model suits an agentic coding workflow, VRAM needs, compatibility). Returns titles, URLs and short snippets. The reply cites sources. Use it for facts that go stale quickly. |
| `web_fetch(url)` | **[new]** | Reads one page that appeared in earlier search results. Refuses constructed URLs. Output capped and treated as untrusted data. |
| `fx_rate(from, to)` | **[new]** | Returns `{ rate, asOf, source }` for goals priced in another currency (for example a trip budget). The rate is stored in the plan assumptions. |
| `check_build_completeness(args: { goal: string; items: { name; category }[] })` | **[new]** | Model-assisted but schema-bound: returns only `{ missingCategories: string[] }` (for example `psu`, `storage`, `cooling`, `case`). It never returns prices or recommendations by name. The agent then offers to add them. |

---

## 6. Proposal tools (hand off to the write path)

A proposal tool **does not write**. It validates its arguments and returns `{ intent, slots }`. The agent node stores that as the turn's proposal, ends the loop, and the graph continues at `capability-check` -> `prepare-action` -> `confirm-first` -> `resolve-confirmation` -> `execute-write`. All existing policy rules, risk tiers, expiry and idempotency apply unchanged.

- Only one proposal per turn. If the model proposes twice, the first is kept and the second is ignored with a note.
- Reminders and memories keep their low risk tier. Everything else stays medium or high as in `risk-tier.ts`.

| Tool | Intent | Risk | Status | Notes |
|---|---|---|---|---|
| `propose_wishlist_batch` | `manage_wishlist_batch` | medium | **[new]** | Creates a context (if new) and several items in **one** transaction, with one confirmation table (item, quantity, price range, planning amount, total). Needs `createWishlistBatch` in `WriteTool` and a branch in `prepare-action` and `execute-write`. |
| `propose_wishlist_update` | `manage_wishlist` | medium | **[exists]** | Create, edit, delete, mark purchased, undo purchase, using the current path. |
| `propose_wishlist_swap` | `swap_wishlist_priority` | medium | **[exists]** | One confirmation, one transaction. |
| `propose_reminder` | `manage_reminder` | low | **[new]** | Needs `prepare-action` and `execute-write` branches. Adds kinds `price_check` and `purchase_window`. |
| `propose_memory` | `manage_memory` | low | **[new]** | Needs `memory.tool.ts` (currently a stub). Used for style ("answer concisely") and habits. |

**Rule for `execute-write`:** an unknown tool or intent must fail closed with an error and clear `pending_action`. It must never fall through to `update_balance`.

---

## 7. Catalog summary

| Tool | Kind | Side effects | Parallel-safe | Typical max calls per turn |
|---|---|---|---|---|
| `get_balances` | read | none | yes | 1 |
| `list_expenses` | read | none | yes | 2 |
| `list_wishlist` | read | none | yes | 2 |
| `list_wishlist_contexts` | read | none | yes | 1 |
| `get_record_logs` | read | none | yes | 1 |
| `get_profile` | read | none | yes | 1 |
| `get_allowance` | read | none | yes | 1 |
| `list_reminders` | read | none | yes | 1 |
| `list_memories` | read | none | yes | 1 |
| `get_daily_metrics` | read | none | yes | 2 |
| `get_balance_series` | read | none | yes | 1 |
| `find_products` | external read | outbound search | yes | counts toward web budget |
| `price_lookup` | external read | outbound search | yes | one per item, counts toward web budget |
| `resolve_date_phrase` | compute | none | yes | 2 |
| `get_paydays` | compute | none | yes | 1 |
| `expense_calendar` | compute | none | yes | 1 |
| `estimate_burn_rate` | compute | none | yes | 1 |
| `spending_pattern` | compute | none | yes | 1 |
| `safe_to_spend` | compute | none | yes | 2 |
| `cashflow_projection` | compute | none | yes | 3 |
| `goal_plan` | compute | none | yes | 3 |
| `basket_affordability` | compute | none | yes | 2 |
| `compare_scenarios` | compute | none | yes | 1 |
| `price_sanity` | compute | none | yes | one per item |
| `web_search` | external | outbound search | yes | counts toward web budget |
| `web_fetch` | external | outbound fetch | yes | counts toward web budget |
| `fx_rate` | external | outbound fetch | yes | 1 |
| `check_build_completeness` | model-assisted | none | yes | 1 |
| `propose_*` (5 tools) | proposal | none until confirmed | no | 1 per turn, ends the loop |

---

## 8. Suggested file layout

```
agent/
|-- tools/
|   |-- tool-registry.ts          # builds the tool list per lane (currently a stub); binds userId; applies the envelope
|   |-- tool-envelope.ts          # ToolResult<T>, toEnvelope(), error mapping
|   |-- read.tool.ts              # existing + getBalanceSeries, getDailyMetrics, getReminders
|   |-- product-search.service.ts # existing + priceSource tagging
|   |-- price-lookup.service.ts   # new: min/max/median in code
|   |-- research.tools.ts         # web_search, web_fetch, fx_rate, privacy filter, allowlist
|   |-- proposal.tools.ts         # propose_* -> { intent, slots }
|   |-- date-utils.ts             # existing + getPaydays, expandExpenseOccurrences, computeDayFacts
|   \-- data-tools.ts             # existing
|-- analysis/                     # pure functions, no model calls
|   |-- safe-to-spend.ts
|   |-- cashflow-projection.ts
|   |-- goal-plan.ts
|   |-- basket-affordability.ts
|   |-- burn-rate.ts
|   |-- spending-pattern.ts
|   |-- price-sanity.ts
|   \-- resolve-relative-date.ts
\-- graph/nodes/
    |-- agent-plan.node.ts        # Gemini with tools bound (explicit thinking level: medium or high if Flash-Lite)
    |-- agent-tools.node.ts       # runs tool calls in parallel, enforces limits, Jev tripwire
    \-- agent-reflect.node.ts     # optional: checks completeness, stale flag, assumptions
```

Each pure function in `analysis/` gets plain unit tests with no model mocks. The loop gets graph-level tests with a faked Gemini that emits scripted tool calls (the three scenarios from the design discussion are the first cases).

---

## 9. Open decisions

Decided on 2026-12-03 (see `AGENT_PLAN.md` section 9): `nthWeek = ceil(dayOfMonth / 7)`, the delta basis is net position, the day `context` field is dropped, and the agent model is `gemini-3.5-flash-lite` at medium thinking. D4 and D6 are decided too: the model sets `allowSavings` from the user's words and the tool always shows the savings option, and spending data is derived from `dailyMetrics` with a user-given number as an override.

Still open:

1. `LARGE_DAY_MIN`, `RESERVE_MONTHS`, `PRICE_LOW_RATIO`, `PRICE_HIGH_RATIO` and the per-turn cost cap. D12 gives 8 steps, 6 web calls and 60 s.
2. Whether to keep `get_balance_series` after the `dailyMetrics` backfill has run.
