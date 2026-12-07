# Wrapped Service Tools Refactor & Additions Plan

Three light, self-contained tasks to clean up, split, and expand the agent tools in `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.ts` based on `docs/DATABASE.md`.

Each task can be completed and tested independently.

---

## Global Rules (Read Before Starting)

1. **Never put `userId` in a tool's `schema`.** Always read it from `config?.configurable?.userId` inside the tool handler.
2. **Never ask the LLM to do math.** Totals, averages, deltas, and counts must be calculated in TypeScript code.
3. **Keep `ReadTool.getBalances` backward-compatible.** Existing graph nodes (`read-data.node.ts`, `respond.node.ts`) and unit tests expect `ReadTool.getBalances` to return `summary`, `dailyStatus`, `latestAccountBalances`, etc. Do **not** remove fields from `ReadTool.getBalances` itself unless explicitly instructed; adjust/trim at the `wrapped-services.tools.ts` wrapper or in a new `ReadTool` method.
4. **Do not use `.passthrough()` on new schemas** unless needed — explicit Zod schemas give Gemini clearer parameter types.
5. **Run Jest on Windows via `cmd /c` with `--no-cache`** to avoid PowerShell execution policy and Jest cache permission issues.

---

## Task A — Remove Redundant Tools & Split Overloaded Tools [COMPLETED]

**Status:** Completed ✅  
**Goal:** Remove the two duplicate tools (`search_products`, `get_balance_series`) and split oversized tools into smaller, single-purpose tools so the AI planner makes better tool choices.

**Difficulty:** Light  
**Files to Modify:**
- `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.ts`
- `apps/savvist-backend/src/app/modules/chat/agent/tools/read.tool.ts` (extract one small helper + add `getDailyEntryStatus`)
- `apps/savvist-backend/src/app/modules/chat/agent/tools/proposal.tools.ts` (add `proposeWishlistPurchase` & `proposeWishlistDelete`)
- `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.spec.ts`
- `apps/savvist-backend/src/app/modules/chat/agent/tools/read.tool.spec.ts`
- `apps/savvist-backend/src/app/modules/chat/agent/tools/proposal.tools.spec.ts`

### Step 1: Remove `search_products` and `get_balance_series`
1. Open `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.ts`.
2. Delete `searchProductsTool` (`name: 'search_products'`). It is an exact alias of `findProductsTool` (`name: 'find_products'`).
3. Delete `getBalanceSeriesTool` (`name: 'get_balance_series'`). Right now it calls `ReadTool.getBalanceSeries`, which reads the exact same `dailyMetrics` trend as `getDailyMetricsTool` (`get_daily_metrics`).
4. Remove both `searchProductsTool` and `getBalanceSeriesTool` from the returned array at the bottom of `getWrappedServiceTools`.

### Step 2: Split `get_daily_entry_status` Out of `get_balances`
1. In `apps/savvist-backend/src/app/modules/chat/agent/tools/read.tool.ts`:
   - Notice lines 51–91 inside `getBalances` compute `dailyStatus` (`day`, `totalAccounts`, `enteredCount`, `missingCount`, `allEntered`, `noneEntered`, `enteredAccounts`, `missingAccounts`).
   - Extract lines 51–91 into a small private helper method, e.g. `private async buildDailyStatus(userId: Types.ObjectId, accounts: any[], date?: string)` so both `getBalances` and the new method share it without duplicating code.
   - Add a new public method `getDailyEntryStatus(userId: Types.ObjectId, date?: string)` that fetches `accounts` (`this.accountEntriesService.findAll(userId)`), calls `buildDailyStatus`, logs to `this.observability?.setToolCall(...)`, and returns `plain(dailyStatus)`.
2. In `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.ts`:
   - Trim `getBalancesTool` (`get_balances`): call `readTool.getBalances(...)`, then return a compact object without the 30-day `trend` array and without `dailyStatus` / duplicate `latestEntriesByDate` (keep `summary`, `matchingAccount`, `matchingAccountLatestRecord`, `latestAccountBalances`, `unrecordedAccounts`, `accountCount`). Update its `description` so the LLM knows `get_balances` is for current balances & summary, and `get_daily_entry_status` is for checking whether today/a specific date was entered.
   - Add `getDailyEntryStatusTool` (`name: 'get_daily_entry_status'`) taking `{ date?: string }` (`YYYY-MM-DD`, optional, defaults to today) and calling `readTool.getDailyEntryStatus(userId, date)`.
   - Add `getDailyEntryStatusTool` to the returned array.

### Step 3: Split `aggregate_wishlist` Out of `list_wishlist`
1. In `wrapped-services.tools.ts`:
   - In `listWishlistTool` (`list_wishlist`), remove the `aggregate` field from its `schema` and update its `description` to say it lists/filters/sorts items (and to use `aggregate_wishlist` for totals, counts, or breakdowns by month/priority/status).
   - Add `aggregateWishlistTool` (`name: 'aggregate_wishlist'`) calling `const res = await readTool.queryWishlist(userId, { ...args, limit: 1 })` and returning `{ totalMatched: res.aggregate?.totalMatched ?? res.totalMatched, pendingTotal: res.pendingTotal, aggregate: res.aggregate }` (do not return `res.sum`, because `limit: 1` slices `matched` before `sum(matched)` runs), with schema:
     ```ts
     schema: z.object({
       contextId: z.string().optional().describe('Optional wishlist context ID'),
       contextName: z.string().optional().describe('Optional wishlist context name'),
       includePurchased: z.boolean().optional().describe('Include purchased items (default false)'),
       period: z.object({
         field: z.enum(['createdAt', 'purchasedAt']),
         token: z.enum(['today', 'yesterday', 'last_7_days', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year']),
       }).optional(),
       aggregate: z.object({
         groupBy: z.enum(['month', 'year', 'priority', 'status']).nullable().optional(),
         dateField: z.enum(['purchasedAt', 'createdAt']).nullable().optional(),
         metric: z.enum(['sum', 'count', 'avg', 'min', 'max']).optional(),
       }),
     })
     ```
   - Add `aggregateWishlistTool` to the returned array.

### Step 4: Split `get_safe_spending_range` Out of `safe_to_spend`
1. In `wrapped-services.tools.ts`:
   - Extract a small local helper inside `getWrappedServiceTools` (e.g. `loadSafeToSpendInputs(userId)`) so `safeToSpendTool` and `getSafeSpendingRangeTool` do not duplicate fetching `balances`, `profile`, and `daysUntilNextPayday`.
   - Narrow `safeToSpendTool` (`safe_to_spend`) so it focuses on checking a specific `amount` (`mode: z.enum(['now', 'when_available']).optional()`), removing `days` and `daysDuration` from its schema.
   - Add `getSafeSpendingRangeTool` (`name: 'get_safe_spending_range'`) requiring `days: z.number().int().min(1).max(365)` and calling `safeToSpend({ ...inputs, daysDuration: days, mode: 'range' })`.
   - Add `getSafeSpendingRangeTool` to the returned array.

### Step 5: Split `propose_wishlist_purchase` and `propose_wishlist_delete` Out of `propose_wishlist_update`
1. In `apps/savvist-backend/src/app/modules/chat/agent/tools/proposal.tools.ts`:
   - Keep `proposeWishlistUpdate(update)` for field updates.
   - Add:
     ```ts
     proposeWishlistPurchase(args: { targetName: string; undo?: boolean }) {
       return {
         intent: 'manage_wishlist',
         slots: {
           updateWishlist: {
             targetName: args.targetName,
             action: args.undo ? 'update' : 'purchase',
             status: args.undo ? 'pending' : 'purchased',
           },
         },
       };
     }

     proposeWishlistDelete(args: { targetName: string }) {
       return {
         intent: 'manage_wishlist',
         slots: {
           updateWishlist: {
             targetName: args.targetName,
             action: 'delete',
           },
         },
       };
     }
     ```
2. In `wrapped-services.tools.ts`:
   - Narrow `proposeWishlistUpdateTool` (`propose_wishlist_update`) to `{ targetName, newName?, amount?, priority?: z.enum(['asap', 'priority', 'important', 'normal', 'peripheral']) }` and pass `{ ...args, action: 'update' }` to `proposalTools.proposeWishlistUpdate(...)`.
   - Add `proposeWishlistPurchaseTool` (`name: 'propose_wishlist_purchase'`) with `{ targetName: z.string().min(1), undo: z.boolean().optional() }`.
   - Add `proposeWishlistDeleteTool` (`name: 'propose_wishlist_delete'`) with `{ targetName: z.string().min(1) }`.
   - Add both new tools to the returned array.

### Step 6: Update & Add Unit Tests
1. In `wrapped-services.tools.spec.ts`:
   - Remove the `search_products` and `get_balance_series` tests (assert `tools.some(t => t.name === 'search_products')` is `false` and `get_balance_series` is `false`).
   - Add simple invocation tests for `get_daily_entry_status`, `aggregate_wishlist`, `get_safe_spending_range`, `propose_wishlist_purchase`, and `propose_wishlist_delete`.
2. In `read.tool.spec.ts`:
   - Add a test verifying `readTool.getDailyEntryStatus(userId, '2026-10-31')` returns `enteredAccounts` and `missingAccounts`.
3. In `proposal.tools.spec.ts`:
   - Add tests for `proposeWishlistPurchase` (both `undo: false` and `undo: true`) and `proposeWishlistDelete`.
4. Verify by running:
   ```cmd
   cmd /c npx nx test savvist-backend --testPathPatterns="wrapped-services.tools|read.tool|proposal.tools" --no-cache
   ```

---

## Task B — Add Missing Read & Compute Tools (from `DATABASE.md`) [COMPLETED]

**Status:** Completed ✅  
**Goal:** Give the agent read/compute tools for every existing `DATABASE.md` collection and derived value it currently cannot answer accurately (`pendingPayables`, archived accounts, per-account balance history, day-over-day deltas, untruncated expense totals, Health/Growth breakdowns, and wishlist context totals).

**Difficulty:** Light  
**Files to Modify:**
- `apps/savvist-backend/src/app/modules/entry-records/entry-records.service.ts` (add one 10-line query method)
- `apps/savvist-backend/src/app/modules/chat/agent/tools/read.tool.ts`
- `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.ts`
- `apps/savvist-backend/src/app/modules/entry-records/entry-records.service.spec.ts`
- `apps/savvist-backend/src/app/modules/chat/agent/tools/read.tool.spec.ts`
- `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.spec.ts`

> **Good news:** `ReadTool` already injects `accountEntriesService`, `entryRecordsService`, `expensesService`, `wishlistService`, `usersService`, and `dailyMetricsService`. You do **not** need to change `agent.module.ts`.

### Step 1: Expose `get_pending_payables` (Already Implemented in `ReadTool`!)
1. `ReadTool.getPendingPayables(userId)` already exists in `read.tool.ts`.
2. In `wrapped-services.tools.ts`, add `getPendingPayablesTool`:
   - `name`: `'get_pending_payables'`
   - `description`: `'List upcoming (incoming, due within 7 days) and past-due unpaid recurring bills by checking expenses against payment logs. Use this when the user asks which bills are due soon, overdue, or unpaid.'`
   - `schema`: `z.object({})`
   - Handler reads `userId` from `config.configurable.userId` and returns `await readTool.getPendingPayables(userId)`.
3. Add it to the returned array.

### Step 2: Add `list_accounts`
1. In `read.tool.ts`, add:
   ```ts
   async listAccounts(userId: Types.ObjectId, includeArchived = false) {
     const accounts = await this.accountEntriesService.findAll(userId, { includeArchived });
     const result = plain({
       count: accounts.length,
       accounts: accounts.map((acc: any) => ({
         id: String(acc._id),
         name: acc.name,
         type: acc.type,
         archivedAt: acc.archivedAt ?? null,
         sortOrder: acc.sortOrder ?? null,
       })),
     });
     this.observability?.setToolCall('read-tool', { method: 'listAccounts', userId: String(userId), includeArchived, result });
     return result;
   }
   ```
2. In `wrapped-services.tools.ts`, wrap it as `listAccountsTool` (`name: 'list_accounts'`, `schema: z.object({ includeArchived: z.boolean().optional().describe('Include archived accounts (default false)') })`).

### Step 3: Add `get_expenses_total`
1. In `read.tool.ts`, add `getExpensesTotal(userId: Types.ObjectId, month?: number)`:
   - Call `Promise.all([this.expensesService.findAll(userId), this.expensesService.getTotal(userId, month)])`.
   - Compute `monthlyEquivalentTotal` (`E` from `DATABASE.md` section 7):
     - For each expense: if `!exp.months?.length || exp.months.length === 12`, add `exp.amount`; otherwise add `(exp.amount * exp.months.length) / 12`.
     - Round to 2 decimals: `Math.round(total * 100) / 100`.
   - Return `plain({ month: month ?? null, monthTotal: totalRes.total, monthlyEquivalentTotal, expenseCount: all.length })`.
2. In `wrapped-services.tools.ts`, wrap it as `getExpensesTotalTool` (`name: 'get_expenses_total'`, `schema: z.object({ month: z.number().int().min(1).max(12).optional().describe('Optional month 1-12 for that month\'s footer total') })`).

### Step 4: Add `get_account_balance_history`
1. In `apps/savvist-backend/src/app/modules/entry-records/entry-records.service.ts`, add one small helper method:
   ```ts
   async findByDateRange(
     userId: Types.ObjectId,
     from: string,
     to: string,
     accountEntryId?: Types.ObjectId,
   ): Promise<EntryRecord[]> {
     const filter: Record<string, unknown> = {
       userId,
       day: { $gte: from, $lte: to },
     };
     if (accountEntryId) {
       filter['accountEntryId'] = accountEntryId;
     }
     return this.entryRecordModel.find(filter).sort({ day: 1, createdAt: 1 }).lean();
   }
   ```
2. In `read.tool.ts`, add `getAccountBalanceHistory(userId: Types.ObjectId, opts: { from: string; to: string; accountName?: string; includeArchived?: boolean })`:
   - Fetch accounts via `this.accountEntriesService.findAll(userId, { includeArchived: Boolean(opts.includeArchived) })`.
   - If `opts.accountName` is provided, find the matching account (case-insensitive substring match) and pass its `_id` to `this.entryRecordsService.findByDateRange(...)`. If not found, return `plain({ found: false, records: [] })`.
   - Otherwise call `this.entryRecordsService.findByDateRange(userId, opts.from, opts.to)`.
   - Return `plain({ found: records.length > 0, from: opts.from, to: opts.to, count: records.length, records: records.map(r => ({ day: r.day, accountName: r.accountName, accountType: r.accountType, balance: r.balance })) })`.
3. In `wrapped-services.tools.ts`, wrap it as `getAccountBalanceHistoryTool` (`name: 'get_account_balance_history'`, `schema: z.object({ from: YYYY-MM-DD, to: YYYY-MM-DD, accountName?: string, includeArchived?: boolean })`).

### Step 5: Add `get_daily_deltas`
1. In `read.tool.ts`, import `computeDailyDelta` from `./date-utils`.
2. Add `getDailyDeltas(userId: Types.ObjectId, from: string, to: string)`:
   - Fetch `accounts = await this.accountEntriesService.findAll(userId)` and `records = await this.entryRecordsService.findByDateRange(userId, from, to)`.
   - Group records by `day` (sorted ascending). Maintain a `Map<accountId, { type, balance }>` as you walk through each recorded `day` (carrying forward unchanged accounts from the previous recorded day in the map).
   - For each recorded `day`, sum `cash`, `savings`, `credit`, compute `netPosition = cash + savings - credit`, and for every day after the first call `computeDailyDelta(prevPosition, currPosition)` to get `{ spentAmount, receivedAmount }`.
   - Return `plain({ from, to, count: deltas.length, deltas })`.
3. In `wrapped-services.tools.ts`, wrap it as `getDailyDeltasTool` (`name: 'get_daily_deltas'`, `schema: z.object({ from: YYYY-MM-DD, to: YYYY-MM-DD })`).

### Step 6: Add `get_financial_health_breakdown`
1. In `read.tool.ts`, add `getFinancialHealthBreakdown(userId: Types.ObjectId)`:
   - Fetch `balances = await this.getBalances(userId)`, `expenseTotals = await this.getExpensesTotal(userId)`, and `user = await this.usersService.findById(userId).catch(() => null)`.
   - From `balances.latestAccountBalances`, sum `lastAmount ?? 0` into `cashTotal`, `savingsTotal`, and `creditTotal` by `type`.
   - Compute per `DATABASE.md` section 7:
     - `baseSalary = user?.isUnemployed ? 0 : (user?.baseSalary ?? 0)`
     - `netIncome = Math.round((baseSalary * 0.85) * 100) / 100`
     - `setAside = Math.round(((netIncome / 2) * 0.2) * 100) / 100`
     - `expensesMonthlyEquivalent = expenseTotals.monthlyEquivalentTotal`
     - `remainingIncome = Math.round((netIncome - (expensesMonthlyEquivalent + creditTotal)) * 100) / 100`
   - Return `plain({ cashTotal, savingsTotal, creditTotal, baseSalary, netIncome, setAside, expensesMonthlyEquivalent, remainingIncome, summary: balances.summary ?? null })`.
2. In `wrapped-services.tools.ts`, wrap it as `getFinancialHealthBreakdownTool` (`name: 'get_financial_health_breakdown'`, `schema: z.object({})`).

### Step 7: Add `get_wishlist_context_summary`
1. In `read.tool.ts`, add `getWishlistContextSummary(userId: Types.ObjectId, opts?: { contextName?: string })`:
   - Fetch `[contexts, items] = await Promise.all([this.wishlistService.findAllContexts(userId), this.wishlistService.findAll(userId)])`.
   - Optionally filter `contexts` by case-insensitive substring on `opts.contextName`.
   - For each context, find matching items (`String(item.contextId) === String(ctx._id)`), and compute:
     - `pendingCount`, `purchasedCount`
     - `pendingTotal` and `purchasedTotal` using `(item.amount ?? 0) * (item.quantity ?? 1)`
     - `stalePriceCount` (items with `status === 'pending'` where `priceCheckedAt` is `null` or older than 7 days)
   - Return `plain({ count: summaries.length, contexts: summaries })`.
2. In `wrapped-services.tools.ts`, wrap it as `getWishlistContextSummaryTool` (`name: 'get_wishlist_context_summary'`, `schema: z.object({ contextName: z.string().optional().describe('Optional context name filter') })`).

### Step 8: Add Unit Tests & Verify
1. Add unit tests in `entry-records.service.spec.ts` for `findByDateRange`.
2. Add unit tests in `read.tool.spec.ts` for `listAccounts`, `getExpensesTotal`, `getAccountBalanceHistory`, `getDailyDeltas`, `getFinancialHealthBreakdown`, and `getWishlistContextSummary` (mocking the services just like the existing tests in `read.tool.spec.ts`).
3. Add invocation tests in `wrapped-services.tools.spec.ts` for all 7 new tools.
4. Run:
   ```cmd
   cmd /c npx nx test savvist-backend --testPathPatterns="wrapped-services.tools|read.tool|entry-records.service" --no-cache
   ```

---

## Task C — Add Missing Proposal Tools (`propose_*`)

**Goal:** Complete proposal tool coverage in `ProposalTools` and `wrapped-services.tools.ts` for standalone wishlist creation, forgetting agent memories, and updating/completing/deleting reminders.

**Difficulty:** Light  
**Files to Modify:**
- `apps/savvist-backend/src/app/modules/chat/agent/tools/proposal.tools.ts`
- `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.ts`
- `apps/savvist-backend/src/app/modules/chat/agent/tools/proposal.tools.spec.ts`
- `apps/savvist-backend/src/app/modules/chat/agent/tools/wrapped-services.tools.spec.ts`

> **Important Note on Backend Scope:**  
> `WriteTool.createWishlist` and `prepare-action.node.ts` already support standalone `manage_wishlist` creation. By contrast, the `reminders` and `agentMemories` modules in `DATABASE.md` 4.11–4.12 are planned and not implemented yet (`prepare-action.node.ts` returns `"not available yet"`). Keep this task light by implementing only the `ProposalTools` methods, `wrapped-services.tools.ts` wrappers/schemas, and unit tests. *(Do not build full Mongoose modules or touch `agent.graph.ts` routing in this task.)*

### Step 1: Add `propose_wishlist_create`
1. In `proposal.tools.ts`, add:
   ```ts
   proposeWishlistCreate(items: Array<{ name: string; amount: number; priority?: string; description?: string }>) {
     return {
       intent: 'manage_wishlist',
       slots: {
         wishlistItems: items,
       },
     };
   }
   ```
2. In `wrapped-services.tools.ts`, add `proposeWishlistCreateTool` (`name: 'propose_wishlist_create'`):
   - `description`: `'Propose adding one or more standalone wishlist items (without creating a project context) for user confirmation before writing to the database.'`
   - `schema`:
     ```ts
     z.object({
       items: z.array(
         z.object({
           name: z.string().trim().min(1),
           amount: z.number().min(0.01),
           priority: z.enum(['asap', 'priority', 'important', 'normal', 'peripheral']).optional(),
           description: z.string().trim().optional(),
         })
       ).min(1),
     })
     ```
   - Handler calls `proposalTools.proposeWishlistCreate(items)`.
   - Add to the returned array.

### Step 2: Add `propose_forget_memory`
1. In `proposal.tools.ts`, add:
   ```ts
   proposeForgetMemory(args: { key?: string; forgetAll?: boolean }) {
     return {
       intent: 'manage_memory',
       slots: {
         action: 'forget',
         ...(args.key ? { key: args.key } : {}),
         forgetAll: Boolean(args.forgetAll),
       },
     };
   }
   ```
2. In `wrapped-services.tools.ts`, add `proposeForgetMemoryTool` (`name: 'propose_forget_memory'`):
   - `description`: `'Propose forgetting a specific saved agent memory by key, or clearing all saved memories, requiring user confirmation before deletion.'`
   - `schema`:
     ```ts
     z.object({
       key: z.string().trim().min(1).optional().describe('Memory key to forget (e.g., "weekend_spending_habit")'),
       forgetAll: z.boolean().optional().describe('Set to true to forget all saved memories'),
     }).refine((v) => Boolean(v.key) || v.forgetAll === true, {
       message: 'Provide either "key" or "forgetAll: true"',
     })
     ```
   - Handler calls `proposalTools.proposeForgetMemory(args)`.
   - Add to the returned array.

### Step 3: Add `propose_reminder_update`, `propose_reminder_complete`, and `propose_reminder_delete`
1. In `proposal.tools.ts`, add three small methods matching `DATABASE.md` section 4.11:
   ```ts
   proposeReminderUpdate(args: {
     targetTitle: string;
     title?: string;
     kind?: 'collect_debt' | 'expected_income' | 'custom';
     amount?: number;
     counterparty?: string;
     remindOn?: string;
     note?: string;
   }) {
     return {
       intent: 'manage_reminder',
       slots: { action: 'update', ...args },
     };
   }

   proposeReminderComplete(args: { targetTitle: string }) {
     return {
       intent: 'manage_reminder',
       slots: { action: 'complete', status: 'done', targetTitle: args.targetTitle },
     };
   }

   proposeReminderDelete(args: { targetTitle: string }) {
     return {
       intent: 'manage_reminder',
       slots: { action: 'delete', targetTitle: args.targetTitle },
     };
   }
   ```
2. In `wrapped-services.tools.ts`, add the three tools:
   - `proposeReminderUpdateTool` (`name: 'propose_reminder_update'`): accepts `{ targetTitle, title?, kind?: z.enum(['collect_debt', 'expected_income', 'custom']), amount?: z.number().positive().optional(), counterparty?: z.string().trim().optional(), remindOn?: YYYY-MM-DD, note?: string }`.
   - `proposeReminderCompleteTool` (`name: 'propose_reminder_complete'`): accepts `{ targetTitle: z.string().trim().min(1) }`.
   - `proposeReminderDeleteTool` (`name: 'propose_reminder_delete'`): accepts `{ targetTitle: z.string().trim().min(1) }`.
   - Add all three to the returned array.

### Step 4: Add Unit Tests & Verify
1. In `proposal.tools.spec.ts`, add tests verifying the `{ intent, slots }` return shape for `proposeWishlistCreate`, `proposeForgetMemory` (single key and `forgetAll: true`), `proposeReminderUpdate`, `proposeReminderComplete`, and `proposeReminderDelete`.
2. In `wrapped-services.tools.spec.ts`, add invocation tests for all 5 new tools (plus check `propose_forget_memory` rejects empty `{}` via Zod validation).
3. Run:
   ```cmd
   cmd /c npx nx test savvist-backend --testPathPatterns="wrapped-services.tools|proposal.tools" --no-cache
   ```
