# DATABASE.md — Savvist MongoDB Architecture

Database design for the Savvist personal finance tracker (NestJS + Mongoose + MongoDB). It is derived from the wireframes and the frontend plan in `PROJECT DESCRIPTION.md` and `Task.md`. Items marked **[DECIDE]** are open questions where I made an assumption you should confirm.

**Revision note:** money sources are now modeled as two collections. `accountEntries` holds the accounts (BDO, BPI, GCash), which are created once. `entryRecords` holds the balance of each account for each day.

**Revision note 2:** the backend stack is NestJS 11 with Mongoose (this document previously said Express). The answers recorded in section 12 are now applied in sections 2, 4, 6, 7, 8 and 10. Questions that are still unanswered are listed under "Still open" at the end of section 12.

**Revision note 3:** `monthlySummaries` is removed. Total Fund, Actual Cash, Health and Growth are now saved once per day in `dailyMetrics` (4.9). Section 7 now holds the expense rule, the meaning of the 15%, 20% and 3x constants, the zero rules, and the payday rule. Base salary changes are logged in `recordLogs` (4.6). The Angular layer maps `_id` to `id` (section 10).

**Revision note 4:** Health and Growth are capped at 100% as well as floored at 0. Changes to expenses, base salary or `isUnemployed` do not recompute `dailyMetrics`, and neither do back-dated balances or deleted day records, so each row is a snapshot as saved. The payday rule, the Growth fallback and the final-values-only clamp are confirmed.

**Revision note 5:** the AI chat memory is now defined (4.8, 4.10). The LangGraph MongoDB checkpointer stores agent state in two library-managed collections, `checkpoints` and `checkpoint_writes`. `conversations._id` is the LangGraph `thread_id`, so a conversation is the session. Pending write permissions live in graph state through LangGraph's `interrupt()`, not in `messages.status`. `messages` is the UI copy of the thread. The unused `recordedDate` field is removed from `entryRecords` (4.3). Items marked **[DECIDE]** in 4.8, 4.10 and section 12 are assumptions to confirm.

**Revision note 6:** the agent memory collections keep the library's default names, `checkpoints` and `checkpoint_writes` (replacing `agentCheckpoints` and `agentCheckpointWrites` from note 5). `deleteThread(threadId)` is the confirmed way to remove a conversation's memory, and only the conversation delete endpoint calls it. Retention uses the saver's built-in `ttl` option, and the Mongoose connection can be reused through `getClient()` (both proposed in 4.10, to be confirmed after install).

**Revision note 7:** two collections are added. `reminders` (4.11) holds money owed to the user, expected payments and custom reminders. `agentMemories` (4.12) holds the cross-conversation memory that `memory.tool.ts` manages, so it is no longer deferred. Relative dates ("next month", "after 2 weeks") are resolved in `users.timeZone` (4.1). A wishlist priority swap is one confirmed action (4.5, section 8). The assistant's safe-to-spend rules are pure functions defined in section 7.1. The "am I spending too much" check is conversational only (4.8). The defaults for reminder delivery (in-app only), the single-slot `priority`, the safe-to-spend constants and memory saves are confirmed.

**Revision note 8:** `wishlistContexts` (4.13) is added to group wishlist items into project/bundle contexts (such as PC builds). `wishlistItems` (4.5) adds `contextId`, `category`, `quantity`, `minPrice`, `maxPrice`, `condition`, `priceCheckedAt`, and `sources`, and scopes its partial unique index to `{ userId: 1, contextId: 1, priority: 1 }` for `asap` and `priority` while `status = pending`. Expenses support `pending-payables` queries and `markAsPaid` logging (`recordLogs.action = 'paid'`). `reminders` and `agentMemories` are fully implemented as NestJS modules.

**Revision note 9:** Authentication (`AuthModule`) is implemented with email verification, password reset, and `tokenVersion` fields on `users` (4.1). `messages` (4.8) adds `reasoningSteps`. `agentMemories` (4.12) is fully implemented with `category`, `source` (`explicit` | `inferred`), `expiresAt`, `lastUsedAt`, 4 indexes, and background consolidation caps (`MAX_TOTAL_MEMORIES = 50`, `MAX_INFERRED_MEMORIES = 25`). `checkpoints` (4.10) reflects the refactored LangChain `createAgent` + `humanInTheLoopMiddleware` runtime, and `reminders` indexes and API routes (sections 5, 6, 10) are synced to the implemented schema and controller.

---

## 1. Design principles

1. **Every document belongs to a user.** Every collection except `users` (and library-managed LangGraph checkpoints) carries a `userId`, every query filters by it, and every index starts with it. Authentication is implemented via `AuthModule` and `CurrentUserGuard`.
2. **Separate "what exists" from "what happened".** Accounts are slow-changing definitions (saved once). Daily balances are time-series facts (one per account per day). They live in different collections.
3. **Store only what cannot be derived, with one exception.** Total Fund, Actual Cash, Health and Growth are saved once per day in `dailyMetrics` (4.9). Today's Allowance, current balances and the footer totals are computed from other collections (section 7).
4. **Money is stored as direct numbers** (plain numbers in pesos, up to 2 decimals). The API sends and receives direct numeric values.
5. **Calendar days are stored as `YYYY-MM-DD` strings** (the user's local day, Asia/Manila). Moments in time are BSON `Date` in UTC. A daily balance belongs to a calendar day, and a UTC midnight timestamp would land on 8:00 AM Manila time and cause off-by-one-day bugs.
6. **Embed what is always read together and stays small. Reference what grows without bound.** Chat messages and daily balances are therefore their own collections.
7. **Record logs are append-only and self-contained.** They snapshot the name and amount at the time of the event, so they stay correct if the source is later edited or deleted.
8. **Field naming:** camelCase fields, plural camelCase collection names, `_id` as `ObjectId`, enums as lowercase strings.

## 2. Collections at a glance

| Collection | Source in the UI | Purpose |
|---|---|---|
| `users` | auth screens, top bar, Base Salary dialog | Auth credentials/verification, profile, base salary, paydays, unemployed flag |
| `accountEntries` | Add Amounts dialog, "+ Create New Entry" | The user's accounts (BDO, BPI, GCash). Saved once. |
| `entryRecords` | Add Amounts dialog, amount inputs | Balance of each account for each day |
| `expenses` | Expenses page and dialog | Recurring or month-specific expenses |
| `wishlistItems` | Wishlist page and dialog | Planned purchases with priority, context, pricing, and status |
| `wishlistContexts` | Wishlist batch / AI chat | Named contexts/bundles grouping `wishlistItems` (4.13) |
| `recordLogs` | Record Logs page | Append-only audit trail of every financial event |
| `conversations` | Chat right panel | Saved chat threads |
| `messages` | Chat thread | Individual chat messages and `reasoningSteps` |
| `dailyMetrics` | Dashboard cards, gauges and line chart | Saved Total Fund, Actual Cash, Health and Growth, one row per day |
| `reminders` | Reminders page & AI chat | Reminders module (Payables and Receivables, scheduled dates history, partial payments, notes) (4.11) |
| `agentMemories` | AI chat & `/api/agent-memories` | Cross-conversation explicit and inferred user memories (4.12) |
| `checkpoints` | AI chat (no direct UI) | LangGraph agent state snapshots per conversation. Library-managed (4.10). |
| `checkpoint_writes` | AI chat (no direct UI) | LangGraph pending writes and HITL interrupt payloads. Library-managed (4.10). |

## 3. Relationships

```mermaid
erDiagram
    users ||--o{ accountEntries : owns
    users ||--o{ entryRecords : owns
    users ||--o{ expenses : owns
    users ||--o{ wishlistItems : owns
    users ||--o{ wishlistContexts : owns
    users ||--o{ recordLogs : owns
    users ||--o{ conversations : owns
    users ||--o{ dailyMetrics : owns
    users ||--o{ reminders : owns
    users ||--o{ agentMemories : owns
    accountEntries ||--o{ entryRecords : "has daily balances"
    wishlistContexts ||--o{ wishlistItems : groups
    conversations ||--o{ messages : contains
    conversations ||--o{ checkpoints : "thread_id (soft ref)"
    checkpoints ||--o{ checkpoint_writes : "has pending writes"
    entryRecords ||--o{ recordLogs : "logged by (soft ref)"
    expenses ||--o{ recordLogs : "logged by (soft ref)"
    wishlistItems ||--o{ recordLogs : "logged by (soft ref)"
```

- Hard references (always valid): everything points to `users._id` through `userId`. `entryRecords` point to `accountEntries._id`. `messages` point to `conversations._id`.
- Soft references: `recordLogs.sourceId` points to the record that caused the log and may dangle after deletion. That is intended, because the log is a historical snapshot. `checkpoints.thread_id` holds the string form of `conversations._id` and is not enforced by the database.

---

## 4. Collection schemas

### 4.1 `users`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `displayName` | string | yes | Shown in "Welcome User A". 1 to 60 chars, trimmed. |
| `email` | string | no | Trimmed, lowercased; sparse unique index. |
| `passwordHash` | string | no | `select: false`. Never returned by the API. |
| `isEmailVerified` | bool | yes | Default `false`. |
| `emailVerificationTokenHash`, `emailVerificationExpires`, `emailVerificationLastSentAt` | string / Date | no | `select: false`. Email verification flow fields. |
| `passwordResetTokenHash`, `passwordResetExpires`, `passwordResetLastSentAt` | string / Date | no | `select: false`. Password reset flow fields. |
| `tokenVersion` | int | yes | Default `0`. Incremented to invalidate existing JWTs. |
| `baseSalary` | number | yes | Default `0`, `>= 0`. Forced to `0` when `isUnemployed` is true. |
| `salaryDay1` | int | no | 1 to 31, default `15`. First salary day of the month. |
| `salaryDay2` | int | no | 1 to 31, default `28`. Second salary day of the month. |
| `isUnemployed` | bool | yes | Default `true`. Mirrors the "Currently unemployed" checkbox. |
| `currency` | string | yes | Default `"PHP"`. |
| `locale` | string | yes | Default `"en-PH"`. |
| `timeZone` | string | yes | Default `"Asia/Manila"`. Decides what "today" means for daily balances. |
| `createdAt`, `updatedAt` | Date | yes | |

Example:

```json
{
  "_id": "665f1c2a9b1e8a0012a1b001",
  "displayName": "User A",
  "baseSalary": 30000,
  "salaryDay1": 15,
  "salaryDay2": 30,
  "isUnemployed": false,
  "currency": "PHP",
  "locale": "en-PH",
  "timeZone": "Asia/Manila",
  "createdAt": "2026-10-23T02:00:00.000Z",
  "updatedAt": "2026-10-23T02:00:00.000Z"
}
```

Rules:
- `baseSalary` and `isUnemployed` are updated together. The server enforces "unemployed means salary 0".
- Base salary is a single value on the user document. It is not recorded repeatedly and does not generate monthly income (section 12, Q3).
- The profile is embedded in the user document because it is one record read on every page load.
- `timeZone` must be a valid IANA zone name (for example `Asia/Manila`). It is the only time zone the assistant uses. "Today" and every relative date in chat ("tomorrow", "next month", "after 2 weeks") are resolved in this zone and saved as `YYYY-MM-DD` strings (4.11). The assistant has no tool to change the time zone.

### 4.2 `accountEntries` (accounts, saved once)

Created from "+ Create New Entry" in the Add Amounts dialog: an entry name such as "BDO", "BPI" or "GCash", plus an entry type.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | |
| `name` | string | yes | 1 to 60 chars. Unique per user, case-insensitive. |
| `type` | string enum | yes | `cash`, `credit`, `savings`. The wireframe's dropdown defaults to "Cash Amount". |
| `archivedAt` | Date | no | Set instead of deleting when the account already has daily balances (section 9). |
| `sortOrder` | int | no | Optional manual ordering in the dialog. Falls back to `createdAt`. |
| `createdAt`, `updatedAt` | Date | yes | |

Example:

```json
{
  "_id": "665f1c2a9b1e8a0012a1c001",
  "userId": "665f1c2a9b1e8a0012a1b001",
  "name": "BDO Debit",
  "type": "cash",
  "createdAt": "2026-10-23T02:05:00.000Z",
  "updatedAt": "2026-10-23T02:05:00.000Z"
}
```

Rules:
- An account holds **no balance**. Balances live in `entryRecords`.
- Renaming an account updates only this document. Historical `entryRecords` keep a snapshot of the old name (see 4.3).
- For `credit` accounts, the balance stored in `entryRecords` is the **amount owed** (a positive number). It is a liability: it is subtracted when computing Total Fund and is never counted as cash.
- `type` is **locked** once any `entryRecords` exist for the account (section 12, Q2), because changing it would change how past totals are interpreted. The service rejects a type change after the first record. The name can still be edited.

### 4.3 `entryRecords` (daily balances per account)

One document per account per calendar day. This is what the user fills in every day in the Add Amounts dialog.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | |
| `accountEntryId` | ObjectId | yes | Reference to `accountEntries._id`. |
| `day` | string | yes | Calendar day, `YYYY-MM-DD`, in the user's time zone. |
| `balance` | number | yes | `>= 0`. The account balance on that day. |
| `accountName` | string | yes | Snapshot of the account name when recorded. |
| `accountType` | string enum | yes | Snapshot of the type (`cash`, `credit`, `savings`). |
| `recordedDate` | Date | yes | Defaults to now; retained in Mongoose schema with `{ userId: 1, recordedDate: -1 }` index. |
| `createdAt`, `updatedAt` | Date | yes | |

Example:

```json
{
  "_id": "665f1c2a9b1e8a0012a1c101",
  "userId": "665f1c2a9b1e8a0012a1b001",
  "accountEntryId": "665f1c2a9b1e8a0012a1c001",
  "day": "2026-10-23",
  "balance": 15000,
  "accountName": "BDO Debit",
  "accountType": "cash",
  "createdAt": "2026-10-23T02:10:00.000Z",
  "updatedAt": "2026-10-23T02:10:00.000Z"
}
```

Rules:
- **Unique on `(userId, accountEntryId, day)`.** Saving again on the same day **overwrites** that day's balance (an upsert), never creates a second record. Each overwrite is logged in `recordLogs`.
- **Missing days are not stored.** If the user skips a day, the balance carries forward from the most recent earlier record. This is derived when reading, so no filler documents are written.
- **Current balance of an account** = its record with the latest `day`.
- **Back-dating is allowed.** The user can enter or correct the balance for any past day. **Future days are rejected** (confirmed). "Future" is judged against today's date in the user's time zone.
- **Replacement detection.** If a record already exists for that account and day, saving a different balance replaces it. The user must be told first: the UI shows a warning on each affected row (old balance and new balance), and the **server enforces it too**: the bulk save returns a conflict listing the existing balances that would be replaced, and only applies the change when the request carries an explicit confirmation (section 10). Saving the same value as the existing balance is a no-op.
- **Effect on derived values.** Because missing days carry forward, changing a past balance changes every later day until that account's next record. Current balances stay derived. The saved `dailyMetrics` rows for later days are not recomputed (section 4.9).
- The snapshot fields (`accountName`, `accountType`) mean charts and history do not need a join and stay correct after renames or archiving.
- The Add Amounts dialog works like this: the user picks a day (default today, past days allowed, future days disabled). The dialog lists the user's non-archived accounts, prefills each input with that day's record if one exists (otherwise the last known balance), highlights rows whose save would replace an existing balance, and Save upserts that day's records in one request after the user confirms any replacements.

**Optional optimization:** store `latestBalance` and `latestDay` on `accountEntries` to avoid an aggregation for the dashboard cards. It adds a write on every save and must stay consistent with back-dated edits, so skip it until the aggregation is measurably slow.

### 4.4 `expenses`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | |
| `name` | string | yes | 1 to 80 chars. |
| `amount` | number | yes | `> 0`. |
| `dayOfMonth` | int | yes | 1 to 31. Shown as "21st". |
| `months` | array of int | yes | Each value 1 to 12, no duplicates. **Empty array = every month.** Non-empty = only those months. |
| `createdAt`, `updatedAt` | Date | yes | |

Example, a monthly expense and a month-specific one:

```json
{ "name": "Internet", "amount": 1500, "dayOfMonth": 21, "months": [] }
{ "name": "Insurance", "amount": 6000, "dayOfMonth": 5, "months": [1, 12] }
```

Rules:
- The recurrence badge is derived from `months.length > 0`. No stored boolean, so the two can never disagree.
- Validation: `months` entries are unique integers 1 to 12. `dayOfMonth` must exist in at least one chosen month (31 with only `[2]` is rejected). For months shorter than `dayOfMonth`, the expense is due on the month's last day. This must match the frontend rule.
- Months are stored as numbers, and the frontend maps them to labels.

### 4.5 `wishlistItems`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | |
| `contextId` | ObjectId | no | Optional reference to `wishlistContexts._id` (`null` if ungrouped). |
| `name` | string | yes | 1 to 80 chars. |
| `description` | string | no | Optional lengthy or detailed description of the product or item. |
| `category` | string | no | Optional category label (e.g. PC component category). |
| `amount` | number | yes | `> 0`. |
| `quantity` | int | no | Default `1`, `>= 1`. |
| `minPrice` | number | no | Optional minimum observed price from market lookup. |
| `maxPrice` | number | no | Optional maximum observed price from market lookup. |
| `condition` | string enum | no | `new`, `used`, `refurbished`. Default `new`. |
| `priceCheckedAt` | Date | no | When market price was last checked. |
| `sources` | array | no | Optional source links/metadata from product search. Default `[]`. |
| `priority` | string enum | yes | `asap`, `priority`, `important`, `normal`, `peripheral` (listed in sort order, highest first). Default `normal`. |
| `status` | string enum | yes | `pending` or `purchased`. Default `pending`. |
| `purchasedAt` | Date | no | Set when status becomes `purchased`. Cleared on undo. |
| `createdAt`, `updatedAt` | Date | yes | |

Example:

```json
{
  "_id": "665f1c2a9b1e8a0012a1d001",
  "userId": "665f1c2a9b1e8a0012a1b001",
  "contextId": null,
  "name": "Mechanical keyboard",
  "description": "Mechanical gaming keyboard with RGB backlight",
  "amount": 4500,
  "quantity": 1,
  "condition": "new",
  "priority": "important",
  "status": "pending",
  "createdAt": "2026-10-23T02:10:00.000Z",
  "updatedAt": "2026-10-23T02:10:00.000Z"
}
```

Notes:
- The "Wishlist Type" dropdown and the inline pill both edit `priority`.
- Sort order is ASAP, Priority, Important, Normal, Peripheral (confirmed, section 12, Q6). It is applied in the application (lists are small). If you need it in a query, add a numeric `priorityRank`.
- Checking an item marks it `purchased` and writes a `recordLogs` entry (`action: 'paid'`) in the same transaction (section 8).
- **Single-slot high priorities per context.** Only one pending item per `(userId, contextId)` can hold `asap`, and only one can hold `priority`, enforced by a partial unique index and service-layer `ConflictException` (409). Marking an item purchased frees the slot. Undoing a purchase whose level is now taken returns the same conflict.
- **Swap.** The assistant swaps the priority levels of two items (`swapWishlistPriority`, args: `item1Name`, `item2Name`). It asks for confirmation first, showing both items, and updates them via `WishlistService.updateType` (using `normal` as an intermediate slot when swapping into/out of `priority`). A swap is not logged, because the wishlist only logs purchases.

### 4.6 `recordLogs`

Append-only. The Record Logs page shows Name, Amount, Record Type and Date.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | |
| `name` | string | yes | Snapshot of the source name, or a description such as "Base salary updated". |
| `amount` | number | yes | Snapshot of the amount (balance, expense or price) for this event. |
| `recordType` | string enum | yes | `expense`, `cash`, `savings`, `credit`, `wishlist`. |
| `action` | string enum | yes | `created`, `updated`, `deleted`, `paid`, `adjusted`. |
| `date` | Date | yes | When the event happened. Defaults to now. |
| `sourceCollection` | string | yes | `accountEntries`, `entryRecords`, `expenses`, `wishlistItems`, `users`. |
| `sourceId` | ObjectId | yes | Soft reference to the source document. |
| `previousAmount` | number | no | For overwrites (`action = updated`): the balance that was replaced. Lets the log show "replaced X with Y". |
| `effectiveDay` | string | no | For daily balances: the calendar day (`YYYY-MM-DD`) the balance belongs to. Differs from `date` when a past day was back-dated. |
| `createdAt` | Date | yes | No `updatedAt`, because logs never change. |

Example, a daily balance saved:

```json
{
  "_id": "665f1c2a9b1e8a0012a1e001",
  "userId": "665f1c2a9b1e8a0012a1b001",
  "name": "BDO Debit",
  "amount": 15000,
  "recordType": "cash",
  "action": "created",
  "date": "2026-10-23T02:10:00.000Z",
  "sourceCollection": "entryRecords",
  "sourceId": "665f1c2a9b1e8a0012a1c101",
  "createdAt": "2026-10-23T02:10:00.000Z"
}
```

Rules:
- The API exposes **no update or delete** for this collection. Writes come only from other modules' service code.
- Events that produce a log:
  - daily balance saved (`recordType` is the account's type: `cash`, `credit` or `savings`; `action` is `created` for the first record of the day and `updated` for an overwrite, which also stores `previousAmount` and `effectiveDay`);
  - expense created, updated, deleted, or marked as paid (`expense`, with `action: 'paid'` used by `getPendingPayables` to detect settled bills);
  - wishlist item purchased (`wishlist`, `action: 'paid'`);
  - base salary set or changed, including the forced change to 0 when the user becomes unemployed. There is no separate `salary` type (section 12, Q5), so the log uses `recordType = cash`, `name = "Base salary updated"`, `amount` = the new salary, `previousAmount` = the old salary, and `sourceCollection = users`. `action` is `created` the first time the salary is set and `updated` after that.
- Creating an account (`accountEntries`) does not need a log. Its first daily balance does.
- Only write a log when the balance actually changed, so re-saving an unchanged dialog does not flood the table.

### 4.7 `conversations`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | |
| `title` | string | yes | 1 to 100 chars. Editable (the pencil in the right panel). Defaults to "New chat". |
| `lastMessageAt` | Date | yes | Orders the list. Updated on every new message. |
| `createdAt`, `updatedAt` | Date | yes | |

A conversation is the chat session. Its `_id` (as a string) is the LangGraph `thread_id`, so no separate session collection or field is needed (4.10).

### 4.8 `messages`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `conversationId` | ObjectId | yes | Reference to `conversations._id`, indexed. |
| `userId` | ObjectId | yes | Denormalized so ownership checks need no join, indexed. |
| `role` | string enum | yes | `user` or `assistant`. |
| `content` | string | yes | Trimmed, 1 to 8,000 chars (`SendMessageDto` caps incoming user messages at 4,000 chars). |
| `status` | string enum | yes | `complete` (default), `streaming`, `error`. Supports partial and failed assistant replies. |
| `reasoningSteps` | string[] | no | Default `[]`. Deduplicated, user-facing reasoning/tool labels persisted on assistant messages. |
| `createdAt` | Date | yes | Orders the thread (no `updatedAt`). |

Messages are separate from `conversations` because a thread grows without bound (16 MB document cap), embedding would rewrite a large document on every message, and separate documents allow paging older messages. Deleting a conversation deletes its messages in the same transaction.

Assistant behavior (section 12, Q8): the AI chat uses a **LangGraph MongoDB checkpointer** (4.10) with LangChain's `createAgent` and `humanInTheLoopMiddleware`. The assistant has read and write access to the user's financial data, but pauses before every write tool to ask for user approval.

- **Source of truth:** the checkpointer is authoritative for agent thread state (what the model sees). `messages` is the UI copy used for display and paging. `MessagesService` writes the user message before invoking `AgentService` and writes the assistant message (with `reasoningSteps`) at the end of each turn.
- **Pending permission requests:** not stored in `messages` (`status` stays `complete`, `streaming`, or `error`). Pending write actions (`HITLRequest` with `actionRequests`) live in the LangGraph checkpoint via `writeApprovalMiddleware` (`humanInTheLoopMiddleware`). The confirmation reply is saved as a normal assistant message; the user's next message resumes the same `thread_id` with `Command({ resume: { decisions } })`.
- **The "am I spending too much" check is conversational/analytical only.** There is no raw spending-transaction collection; the assistant analyzes recurring expenses, balance deltas, and burn rate (`analysis/`). Durable preferences or habits are persisted in `agentMemories` (4.12).

### 4.9 `dailyMetrics` (saved dashboard values, one row per day)

Stores the computed Total Fund, Actual Cash, Health and Growth for each day the user saves balances. It replaces the earlier `monthlySummaries` idea.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | |
| `day` | string | yes | Calendar day, `YYYY-MM-DD`, in the user's time zone. |
| `totalFund` | number | yes | `>= 0`. Total Fund (F) for that day. |
| `actualCash` | number | yes | `>= 0`. Actual Cash (A) for that day. |
| `health` | number | yes | `0` to `1`. A ratio, so `0.25` means 25%. Capped at 100%. |
| `growth` | number | yes | `0` to `1`. A ratio, so `0.10` means 10%. Capped at 100%. |
| `createdAt`, `updatedAt` | Date | yes | |

Example:

```json
{
  "_id": "665f1c2a9b1e8a0012a1f001",
  "userId": "665f1c2a9b1e8a0012a1b001",
  "day": "2026-10-23",
  "totalFund": 42500,
  "actualCash": 18000,
  "health": 0.42,
  "growth": 0.08,
  "createdAt": "2026-10-23T02:10:00.000Z",
  "updatedAt": "2026-10-23T09:30:00.000Z"
}
```

Rules:
- **Unique on `(userId, day)`.** Saving again on the same day replaces that day's values (an upsert).
- **Written whenever the user saves Cash, Savings or Credit amounts.** If only some of them are entered, the others use their most recent earlier balance. Example: the user enters only Cash today, so the last known Savings and Credit are used. If they enter Credit later the same day, the day's row is recomputed and replaced.
- Written in the same transaction as the `entryRecords` upserts (section 8).
- **Days with no save have no row.** Reads carry forward the latest earlier row (dashboard cards and line chart).
- Today's Allowance is **not** saved, because it changes with the date even when no balance changes (section 7).
- **Rows are snapshots.** A row holds the values as computed when that day's balances were saved. It is not recomputed when expenses, the base salary or `isUnemployed` change (the change shows up at the next balance save), when a balance on an earlier day is back-dated, or when a day's `entryRecords` document is deleted. Growth reads earlier rows as they were saved.
- A formula change affects only rows saved afterwards. If old rows should follow a new formula, keep one `recomputeMetrics(userId, day)` function used by both the save flow and an optional rebuild script.

### 4.10 Agent memory (`checkpoints`, `checkpoint_writes`, library-managed)

Created and written by `MongoDBSaver` from `@langchain/langgraph-checkpoint-mongodb`. Do not write to these collections from application code.

| Collection | Holds |
|---|---|
| `checkpoints` | One document per graph state snapshot: `thread_id`, `checkpoint_ns`, `checkpoint_id`, `parent_checkpoint_id`, serialized `checkpoint` and `metadata`. |
| `checkpoint_writes` | Pending writes tied to a checkpoint, including interrupt payloads. |

These are the library's default collection names and are kept as they are (confirmed). They are the one exception to the camelCase naming rule in principle 8. Call `checkpointer.setup()` once at startup so the library creates its indexes (and the TTL index, see Retention below).

Rules:
- **Thread mapping:** `thread_id` = `conversations._id` as a string. Resuming a HITL interrupt uses the same `thread_id`.
- **Agent state (persisted per thread):** LangChain `createAgent` state (`messages`, `turnContext`, plus any active `humanInTheLoopMiddleware` `HITLRequest` interrupt payloads). `summarizationMiddleware` compacts history at 40 messages (keeping 16) and `contextEditingMiddleware` (`ClearToolUsesEdit`) clears older tool outputs above 8,000 tokens (keeping 4 messages).
- **Pending interrupts:** `AgentService.pendingApproval()` inspects `agent.getState(config)` before invoking the agent; if an interrupt with `actionRequests` is active, the user's message is classified via `JevClient.resolveConfirmationResponse()` (with regex fallback) and resumed via `Command({ resume: { decisions } })`.
- **No `userId`, no `$jsonSchema` validator, no custom indexes.** These documents are exempt from principle 1 and from the section 5 and 6 rules. Ownership is checked through `conversations` (by `userId`) before every agent invocation.
- **Connection (implemented):** `mongo-checkpointer.provider.ts` injects Mongoose's connection (`getConnectionToken()`), passes `connection.getClient()` and `dbName: connection.name` with `enableTimestamps: true` to `MongoDBSaver`, and runs `setup()` on startup.
- **Retention:** `enableTimestamps: true` is enabled; a `ttl` option is not yet configured in `mongo-checkpointer.provider.ts` (can be added if automatic checkpoint expiry is desired).
- **Deleting a thread:** `deleteThread(threadId)` removes all checkpoints and writes for one thread. It is called from `ConversationsService.remove()`.
- **Cross-conversation memory** is not stored in these collections. Saved preferences live in `agentMemories` (4.12).

### 4.11 `reminders`

Reminders created through the app UI or AI chat: money the user owes (**Payable**) or money owed to the user (**Receivable**), including scheduled date history, partial payment transactions, notes, and statuses (`pending`, `done`, `cancelled`).

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | |
| `description` | string | yes | 1 to 200 chars. What the commitment is for. |
| `counterparty` | string | no | Optional person or counterparty name. |
| `amount` | number | yes | `> 0`. Total monetary value. |
| `type` | string enum | yes | `payable` or `receivable`. |
| `status` | string enum | yes | `pending`, `done`, or `cancelled`. Default `pending`. |
| `scheduledDates` | Date[] | yes | Chronological list of scheduled dates (preserves reschedule history). |
| `scheduledDate` | Date | yes | Active/current due date (synced with the latest scheduled date). |
| `partialPayments` | Array | yes | List of partial payment items (`_id`, `amount`, `date`). |
| `notes` | Array | yes | List of note items (`_id`, `text`, `createdAt`). |
| `completedAt` | Date | no | Set when status becomes `done`. |
| `createdAt`, `updatedAt` | Date | yes | |

Rules:
- Reminders are completely independent of daily balances and **never affect Actual Cash, Total Fund, Today's Allowance, Financial Health, Growth, or Daily Metrics**.
- Rejects past scheduled dates on create or reschedule.
- Fully implemented as a NestJS backend module (`/api/reminders`) and an Angular feature (`features/reminders`) with AI assistant tool integration.

### 4.12 `agentMemories`

Cross-conversation user preferences, rules, goals, habits, and lasting context managed by `AgentMemoriesModule` (`apps/savvist-backend/src/app/modules/agent-memories`). Separate from `checkpoints`, which belong to one conversation (4.10).

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | Reference to `users._id`, indexed. |
| `key` | string | yes | 1 to 60 chars, trimmed snake_case (e.g. `reminder_lead_time`). Unique per user. |
| `value` | string | yes | 1 to 300 chars, trimmed plain text. |
| `category` | string | no | Trimmed, max 50 chars, default `null` (consolidation uses `preference`, `rule`, `goal`, `context`, `habit`). |
| `source` | string enum | yes | `explicit` (default) or `inferred`. |
| `expiresAt` | Date | no | Default `null`. Optional expiry for time-bound goals/context; expired rows are excluded from active queries. |
| `lastUsedAt` | Date | no | Default `null`. Updated via `touchMemories()` when injected into a chat turn; used for LRU eviction. |
| `createdAt`, `updatedAt` | Date | yes | |

Example:

```json
{
  "_id": "665f1c2a9b1e8a0012a2b001",
  "userId": "665f1c2a9b1e8a0012a1b001",
  "key": "reminder_lead_time",
  "value": "Wants debt reminders 1 day before the date.",
  "category": "preference",
  "source": "explicit",
  "expiresAt": null,
  "lastUsedAt": "2026-12-24T08:00:00.000Z",
  "createdAt": "2026-11-04T02:20:00.000Z",
  "updatedAt": "2026-11-04T02:20:00.000Z"
}
```

Rules:
- Unique on `(userId, key)`. Caps: `MAX_TOTAL_MEMORIES = 50` per user and `MAX_INFERRED_MEMORIES = 25`.
- **Explicit vs. inferred:** Explicit saves (`manage_memory` tool via HITL confirmation, or `POST /api/agent-memories`) set `source: 'explicit'` and will evict the oldest/LRU `inferred` memory if the user is at 50 total memories. Background consolidation (`MemoryConsolidationService`) writes `source: 'inferred'` memories automatically when durable facts are detected, filters out transient balance/payment snapshots, and **never** overwrites or deletes `explicit` memories.
- **Pre-turn injection:** `turnContextMiddleware` loads up to 50 non-expired memories per turn (injecting 1–5 directly, or Jev-filtering up to 8 when 6+ exist) inside an untrusted `user-memory` block in the system prompt, and asynchronously updates `lastUsedAt`.
- Deleting a conversation does not touch `agentMemories`. They are removed on explicit forget/delete or with the user account (section 9).

### 4.13 `wishlistContexts`

Groups related `wishlistItems` into named projects or bundles (such as a PC build or trip budget).

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | |
| `name` | string | yes | 1 to 100 chars, trimmed. Unique per user (`{ userId: 1, name: 1 }`). |
| `description` | string | no | Optional description, default `null`. |
| `createdAt`, `updatedAt` | Date | yes | |

Rules:
- Creating a batch via `POST /api/wishlist/batch` (or `createWishlistBatch`) finds an existing context by case-insensitive name or creates a new one, then inserts the batch items with `contextId` in a single MongoDB transaction.
- Deleting a context (`DELETE /api/wishlist/contexts/:id`) removes the context and sets `contextId: null` on any `wishlistItems` that belonged to it.

---

## 5. Indexes

| Collection | Index | Type | Purpose |
|---|---|---|---|
| `users` | `{ email: 1 }` | unique, sparse | Login lookup once auth exists |
| `accountEntries` | `{ userId: 1, name: 1 }` | unique, collation `{ locale: "en", strength: 2 }` | No duplicate account names per user, case-insensitive |
| `accountEntries` | `{ userId: 1, archivedAt: 1 }` | compound | List active accounts in the dialog |
| `entryRecords` | `{ userId: 1, accountEntryId: 1, day: 1 }` | **unique** | One balance per account per day, and upsert target |
| `entryRecords` | `{ userId: 1, day: -1 }` | compound | Load a given day, and the latest days for charts |
| `entryRecords` | `{ userId: 1, recordedDate: -1 }` | compound | Query by `recordedDate` |
| `expenses` | `{ userId: 1, dayOfMonth: 1 }` | compound | List sorted by due day |
| `expenses` | `{ userId: 1, months: 1 }` | compound, multikey | "Expenses for month M" |
| `wishlistItems` | `{ userId: 1, status: 1, priority: 1 }` | compound | Pending list, total by status |
| `wishlistItems` | `{ userId: 1, contextId: 1, priority: 1 }` | **unique, partial** (`status = pending` and `priority in ['asap', 'priority']`) | At most one pending `asap` and one pending `priority` item per context |
| `wishlistContexts` | `{ userId: 1, name: 1 }` | **unique** | Unique context name per user |
| `recordLogs` | `{ userId: 1, date: -1 }` | compound | Default newest-first table, pagination |
| `recordLogs` | `{ userId: 1, recordType: 1, date: -1 }` | compound | Record Type filter |
| `recordLogs` | `{ userId: 1, sourceId: 1 }` | compound | History of one record (optional) |
| `conversations` | `{ userId: 1, lastMessageAt: -1 }` | compound | Right-panel list order |
| `messages` | `{ conversationId: 1, createdAt: 1 }` | compound | Load a thread in order, page by cursor |
| `dailyMetrics` | `{ userId: 1, day: 1 }` | **unique** | One row per user per day, upsert target |
| `dailyMetrics` | `{ userId: 1, day: -1 }` | compound | Last-30-days read (sort by `day` descending) |
| `reminders` | `{ userId: 1, type: 1, status: 1, scheduledDate: 1 }` | compound | Filter reminders by type/status sorted by scheduled date |
| `reminders` | `{ userId: 1, status: 1 }` | compound | Status-filtered reminder queries |
| `reminders` | `{ userId: 1, scheduledDate: 1 }` | compound | Upcoming and due reminder queries |
| `agentMemories` | `{ userId: 1, key: 1 }` | **unique** | One value per key per user, and upsert target |
| `agentMemories` | `{ userId: 1, updatedAt: -1 }` | compound | List recent user memories |
| `agentMemories` | `{ userId: 1, source: 1, lastUsedAt: 1, updatedAt: 1 }` | compound | LRU eviction of `inferred` memories |
| `agentMemories` | `{ userId: 1, expiresAt: 1 }` | compound | Active/non-expired memory queries |

Notes:
- The first key is always `userId`, so every query is scoped to one user and index-supported. The one exception is the agent memory collections (4.10), whose indexes are created by the library.
- The unique `entryRecords` index also serves "latest record for one account" queries by sorting `day` descending.
- Use cursor pagination (`date` plus `_id`) on Record Logs and Messages instead of `skip`.
- Do not add indexes beyond this list ahead of need. Check with `explain()` as data grows.

## 6. Validation and constraints

Enforce rules in **three layers**:

1. **NestJS request validation** (DTO classes with `class-validator`, applied by a global `ValidationPipe`) rejects bad input with clear 400 errors in the shape the Angular error interceptor expects.
2. **Mongoose schemas** (via `@nestjs/mongoose`, with TypeScript types) apply defaults, enums, min/max, trimming, and `timestamps: true`.
3. **MongoDB `$jsonSchema` validators** on each collection as the last line of defense.

| Rule | Where |
|---|---|
| Money fields are numbers, `>= 0`, at most 2 decimals (`> 0` for expense and wishlist amounts) | all layers |
| `day` matches `YYYY-MM-DD` and is a real calendar date | all layers |
| One `entryRecords` document per account per day | unique index |
| `entryRecords.accountEntryId` belongs to the same `userId` | service layer |
| Archived accounts cannot receive new records | service layer |
| Account `type` cannot change once the account has `entryRecords` | service layer |
| One `dailyMetrics` document per user per day | unique index |
| Computed values (`totalFund`, `actualCash`, `health`, `growth`, allowance) are clamped to `>= 0`, `health` and `growth` are also capped at 1 (100%), and a formula that cannot be computed returns 0 | service layer (pure functions) |
| `day` cannot be in the future (in the user's time zone) | service layer |
| Replacing an existing daily balance requires explicit confirmation in the request | service layer (conflict response otherwise) |
| `dayOfMonth` 1 to 31, `months` unique values 1 to 12 | all layers |
| Account name unique per user (case-insensitive) | unique index |
| `isUnemployed = true` forces `baseSalary = 0` | service layer |
| Expense `dayOfMonth` valid for at least one selected month | service layer |
| `recordLogs` insert-only | no update or delete routes, restricted DB role in production |
| Ownership: a user only reads or writes their own documents | every query, via a shared scoped helper |
| Agent memory (`checkpoints`, `checkpoint_writes`) has no `userId`, so ownership is checked through `conversations.userId` before every graph invocation | service layer |
| The assistant never executes any of the 10 write tools without policy check + user confirmation (`writePolicyMiddleware` -> `writeApprovalMiddleware` HITL interrupt) | agent middleware |
| `users.timeZone` is a valid IANA zone name | service layer / `turn-context.ts` |
| `reminders.scheduledDate` is a valid `Date` and not in the past on create/reschedule | all layers (past check in service layer) |
| `reminders.amount >= 0.01`, `type` in `['payable', 'receivable']`, `status` in `['pending', 'done', 'cancelled']` | all layers |
| At most one pending `asap` and one pending `priority` wishlist item per `(userId, contextId)` | partial unique index, plus service-layer 409 (`ConflictException`) |
| `wishlistContexts.name` is unique per user | unique index (`{ userId: 1, name: 1 }`) |
| `agentMemories.key` is unique per user; max 50 total (max 25 inferred, LRU eviction of inferred on explicit cap) | unique index, service layer |

## 7. Derived values and saved metrics

Most values are derived when read. The exceptions are Total Fund, Actual Cash, Health and Growth, which are computed when balances are saved and stored in `dailyMetrics` (4.9). Today's Allowance is derived on read.

"Latest balance per account" means: for each non-archived account, the `entryRecords` document with the greatest `day` up to today (sort by `day` descending, group by `accountEntryId`, take the first).

Terms used in the formulas (section 12, Q1, plus the answers recorded in revision notes 3 and 4). In these formulas, "today" means the day being computed.

- `cash`, `savings`, `credit`: the sum of the latest balances, as of that day, of the non-archived accounts of that type. An account not entered that day uses its most recent earlier balance. A credit balance is the amount owed.
- `expenses` (E): the monthly-equivalent total of all expenses. If an expense has no months selected (`months` is empty) or all 12 months selected, it counts as its `amount` only, with no multiplication or division. Otherwise it counts `amount * m / 12`, where `m` is the number of selected months (`months.length`). Example: a 2-month expense counts 2/12 of its amount. Round to two decimal places after summing. This is not the Expenses page footer, which sums only the expenses that fall in the selected month.
- `B`: `users.baseSalary`. `N = B - B * 0.15` (net income). The 0.15 is the combined deductions: income tax, SSS, PhilHealth and Pag-IBIG.
- `Y = (N / 2) * 0.2`: the amount to set aside each cutoff (used by the assistant safe-to-spend rules in section 7.1). The 0.2 is the share of net income the user should save each month.
- The `3` in the Health formula is the savings target: 3 times the base salary kept in the user's accounts.
- The 0.15, 0.2 and 3 are fixed constants for now, not user settings. Name them in code.
- Two paydays per month are assumed (`N / 2`) for the assistant safe-to-spend rules in section 7.1.
- `C`: the total of `credit`. `R = N - (E + C)` (remaining income).
- `daysUntilNextPayday`: the paydays of a month are `salaryDay1` and `salaryDay2`, and a payday later than the month's last day moves to the last day (day 30 becomes Feb 28 or 29). Count from today to the next payday **strictly after today**, in the user's time zone. Used by the assistant safe-to-spend rules in section 7.1 (minimum 1).
- **Today's Allowance (behavior-based):** derived on read from the user's historical `dailyMetrics.actualCash` snapshots (up to the latest 730 rows `<= effectiveDay`, with `effectiveDay` resolved in `users.timeZone`). Does **not** depend on `baseSalary`, `isUnemployed`, or paydays; any user with latest `actualCash > 0` gets an allowance.
  1. **Derive daily spends (strictly before today, `day < effectiveDay`):** sort past `dailyMetrics` ascending and compute `delta = prev.actualCash - curr.actualCash` between each consecutive logged row (carrying forward across unlogged gaps and assigning the drop to `curr.day`). Filter out `delta <= 0` (zero-spend days and inflow/income days).
  2. **Cold-start pooling & rolling window:** if the target weekday has fewer than 8 positive spend entries (`minWeekdayEntries = 8`), pool all positive spends across all weekdays; otherwise use only the target weekday's spends. Keep only the most recent 52 entries (`maxHistory = 52`). If 0 entries, baseline is 0; if 1 entry, baseline is that entry.
  3. **Dynamic cap & weighted blend:** compute `IQR_eff = max(Q3 - Q1, 0.1 * median, 20)` and `Cap = median + 2.0 * IQR_eff`, then cap each spend `n'_i = min(n_i, Cap)` in chronological order. Compute closeness radius `h = max((Q'_3 - Q'_1) / 2, 10)`, Gaussian density score `d_i = sum_j exp(-(n'_i - n'_j)^2 / (2 * h^2))`, and linear recency score `r_i = 1 - 0.2 * (position_i / (N - 1))` (newest = 0, oldest = N - 1). Blend `Baseline = 0.8 * C + 0.2 * R` where `C = sum(d_i * n'_i) / sum(d_i)` and `R = sum(r_i * n'_i) / sum(r_i)`.
  4. **Same-day spend deduction & `actualCash` ceiling:** if the user has already logged a balance for `effectiveDay`, subtract `spentToday = max(0, prevActualCash - todayActualCash)` from `Baseline` (floored at 0). Finally, cap at the latest `actualCash` (`min(remaining, latestActualCash)`) and round to 2 decimal places.
- `currTtlFund`: the Total Fund (F) of the day being computed. `prevTtlFund`: the Total Fund on the first day of the month that contains the date 90 days before today. Example: today is Oct 26, 90 days earlier is Jul 28, so use the `dailyMetrics` row for Jul 1, or the latest earlier row if Jul 1 has none. If no earlier row exists (history is shorter than that), use the oldest available row. **The 90 days are counted back from the day being computed (the saved day), not from the real date. A back-dated save uses the baseline for its own day.**
- **Clamp rules:** every computed value (F, A, Allowance, Health, Growth) is floored at 0 (`max(0, value)`). Health and Growth are also capped at 1 (100%) for the gauges, and Allowance is capped at the latest `actualCash`. When a formula cannot be computed (`B = 0`, `N = 0`, `prevTtlFund = 0`, or no positive spending history / `actualCash <= 0`), the result is 0. Only final values are clamped. Intermediate terms such as `R` stay unclamped.
- Keep each formula as one pure function so it can change without a migration.

| UI value | How to derive |
|---|---|
| Current balance of an account | Latest `entryRecords` for that account |
| Total Fund (F) | Saved in `dailyMetrics`. `F = max(0, cash + savings - credit - expenses)` |
| Actual Cash (A) | Saved in `dailyMetrics`. `A = max(0, cash - credit - expenses)` |
| Today's Allowance | Derived on read, not saved. Behavior-based 80% usual (Gaussian density) + 20% recent blend over IQR-capped historical `actualCash` drops (`day < effectiveDay`), minus `spentToday` if logged today, capped at `latestActualCash` |
| Health gauge | Saved in `dailyMetrics`. `min(1, max(0, ((F / (B * 3)) + (R / N)) / 2))` |
| Growth gauge | Saved in `dailyMetrics`. `min(1, max(0, (currTtlFund - prevTtlFund) / prevTtlFund))` |
| Expenses footer total | `$match` on `userId` and (`months` empty or `months` contains the month), then `$sum` of `amount` |
| Wishlist footer total | `$match` on `userId` and `status = pending`, then `$sum` of `amount` |
| Line chart series | `totalFund` from `dailyMetrics` for the last 30 days (section 12, Q4). Days without a saved row carry forward the latest earlier row. |
| Day-over-day change | Difference between a day's total and the previous recorded day's total |
| Expense recurrence badge | `months.length > 0` |
| "Entered today?" indicator | Whether each active account has an `entryRecords` document for today |

Allowance, current balances and the footer totals are queries or pure functions, so changing them never needs a migration. The four saved metrics are snapshots taken when balances are saved, so a formula change affects only rows saved afterwards (see 4.9).

### 7.1 Safe-to-spend rules (assistant)

The assistant uses these rules for "can I afford this now or next month?", "is this weekend's spending safe?" and "when can I buy this?". They are read-only. They live in one pure function (`safeToSpend`) that reuses A, N, E, Y and Today's Allowance from above, so they change in one place and need no migration. Results are clamped at 0 and are estimates, not guarantees. `SAFE_SHARE`, `MAX_PAYDAYS_AHEAD` and `STALE_DAYS` are fixed named constants for now (confirmed).

Terms:
- `S = max(0, min(N / 2, A) - Y)`: the money that can be spent until the next payday. It is the numerator of Today's Allowance, so `Allowance = S / daysUntilNextPayday`. A already holds back the monthly expense reserve and Y is the set-aside, so upcoming expenses are not subtracted a second time.
- `SAFE_SHARE = 0.5`: the share of S that one purchase may use and still count as safe, so daily life stays funded.
- `u = max(0, N / 2 - E / 2 - Y)`: what is left per payday after bills (E split over two paydays) and the set-aside.
- `MAX_PAYDAYS_AHEAD = 12` (about 6 months) and `STALE_DAYS = 3`.

Rules for an amount `x` (a Wishlist item or any amount the user names):
1. **Purchase now.** Safe if `x <= S * SAFE_SHARE`. Tight if `x <= S`: it is covered, but the daily allowance after it, `(S - x) / daysUntilNextPayday`, falls below half of today's. Not safe if `x > S`. The assistant always states the daily allowance after the purchase.
2. **Spending over d days (for example a weekend).** The safe range is 0 to `Allowance * d`. Up to S is tight. Above S is not safe. When the amount is outside the safe range, the assistant gives the range. If `d` is longer than `daysUntilNextPayday`, only the days up to payday are checked, and the assistant says so.
3. **When can I buy it.** For k = 0, 1, 2, ... up to `MAX_PAYDAYS_AHEAD`, the pool is `S * SAFE_SHARE + k * c`, where `c = SAFE_SHARE * u`. If the user states an amount to set aside per payday, that amount is used as `c`, capped at `u`. The first k where the pool reaches `x` gives the answer: k = 0 is now, and k >= 1 is the k-th payday after today (paydays and month-end rule as in `daysUntilNextPayday`). If no k works, the answer is "not within about 6 months at the current numbers".
4. **Assumptions stated in every "when" answer:** salary stays at B, expenses stay as saved, the user spends at the allowance pace except for the amount set aside, and there is no new income. Expected payments in `reminders` are not counted, and no one-off costs are assumed.
5. **Edge cases.** If `S = 0` (no cash left, base salary 0, or a missing payday), nothing is safe, and the assistant says which reason applies. If `x` is missing or not above 0, the assistant asks for it.
6. **Stale data.** If the latest `entryRecords.day` is more than `STALE_DAYS` before today, the assistant says its numbers may be out of date and offers to update the balances first.
7. Every answer shows safe, tight or not safe, the numbers behind it (S and the allowance), and a short line that this is an estimate from the user's own entries and not financial advice.

## 8. Transactions and consistency

MongoDB multi-document transactions require a **replica set**, including in development. Run a single-node replica set locally (for example through Docker or `mongod --replSet`), and use a managed cluster such as Atlas in production.

| Operation | Steps in one transaction |
|---|---|
| Save Add Amounts dialog | Upsert every changed `entryRecords` document for the day, insert one `recordLogs` entry per changed balance, then recompute and upsert that day's `dailyMetrics` |
| Purchase a wishlist item | Update `wishlistItems` (`status`, `purchasedAt`), insert `recordLogs` |
| Undo a purchase | Revert the item, then insert a compensating log (do not delete the old one) |
| Update base salary | Update `users`, insert `recordLogs` (`dailyMetrics` is not recomputed) |
| Create, edit or delete an expense | Write `expenses`, insert `recordLogs` (`dailyMetrics` is not recomputed) |
| Mark an expense as paid | Insert `recordLogs` (`action: 'paid'`, `sourceCollection: 'expenses'`) after duplicate-date check |
| Create wishlist batch | Find or create `wishlistContexts`, then insert all `wishlistItems` under `contextId` in one transaction |
| Delete a conversation | Delete the `conversations` document and its `messages` in one transaction. Then delete the thread's `checkpoints` and `checkpoint_writes` with the checkpointer's `deleteThread(threadId)`. This step may use a different client, so it cannot join the transaction. Make it idempotent and safe to retry. |
| Delete an account that has no records | Delete `accountEntries` document (a single write, no transaction needed) |
| Swap wishlist priorities | In one transaction, update the item that leaves the shared level first (so the partial unique index never sees two), then the other. No `recordLogs` entry. |
| Create, edit, complete or delete a reminder | Single write on `reminders`. No transaction, no `recordLogs` entry. |
| Save or forget an agent memory | Single upsert or delete on `agentMemories`. No transaction. |

The unique index on `entryRecords` also protects against a double-click or two tabs creating duplicate daily records.

## 9. Deletion policy

- **Accounts (`accountEntries`):** hard delete only if the account has no `entryRecords`. Otherwise set `archivedAt`. Archived accounts disappear from the dialog and from current totals, but their past records still feed history and charts. The delete button in the dialog calls one endpoint, and the server picks delete or archive.
- **Daily records (`entryRecords`):** editing overwrites. Deleting a single day's record is allowed (the balance then carries forward from the previous day), and it is logged.
- **Expenses, wishlist items, conversations, messages:** hard delete. History survives in `recordLogs` snapshots.
- **Wishlist contexts (`wishlistContexts`):** hard delete; unassigns `contextId: null` on any `wishlistItems` linked to that context.
- **Reminders:** hard delete. They are not logged, so nothing remains in `recordLogs`. A `done` reminder stays until the user deletes it.
- **Agent memories (`agentMemories`):** hard delete, one or all, when the user asks the assistant to forget. Removed with the user account.
- **Agent memory (`checkpoints`, `checkpoint_writes`):** deleted with their conversation, and trimmed by the retention policy in 4.10.
- **Record logs:** never deleted, except when the whole user account is deleted.
- **Daily metrics (`dailyMetrics`):** snapshots. A row is replaced only when balances for that same day are saved again, is never edited by the user, and is removed with the user account.
- **Account deletion (later):** removes all documents with that `userId`.

## 10. API mapping (NestJS controllers)

All routes are under `/api` (matching the dev proxy) and scoped to the authenticated user via `CurrentUserGuard` (except `@Public()` auth routes).

| Resource | Endpoints |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/confirm-email`, `POST /api/auth/resend-verification`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/auth/me` |
| Profile | `GET /api/user`, `PATCH /api/user` (salary, unemployed flag) |
| Account entries | `GET/POST /api/account-entries`, `GET/PATCH/DELETE /api/account-entries/:id` |
| Entry records | `GET /api/entry-records`, `POST /api/entry-records`, `POST /api/entry-records/upsert`, `DELETE /api/entry-records/:id`, `DELETE /api/entry-records` |
| Expenses | `GET/POST /api/expenses`, `GET/PATCH/DELETE /api/expenses/:id`, `GET /api/expenses/total?month=`, `GET /api/expenses/pending-payables`, `POST /api/expenses/:id/pay` |
| Wishlist | `GET/POST /api/wishlist`, `GET/PATCH/DELETE /api/wishlist/:id`, `PATCH /api/wishlist/:id/type`, `POST /api/wishlist/:id/purchase`, `POST /api/wishlist/:id/undo-purchase`, `GET/POST /api/wishlist/contexts`, `DELETE /api/wishlist/contexts/:id`, `POST /api/wishlist/batch` |
| Reminders | `GET/POST /api/reminders`, `GET/PATCH/DELETE /api/reminders/:id`, `PATCH /api/reminders/:id/status`, `POST /api/reminders/:id/reschedule`, `POST /api/reminders/:id/payments`, `DELETE /api/reminders/:id/payments/:paymentId`, `POST /api/reminders/:id/notes`, `DELETE /api/reminders/:id/notes/:noteId` |
| Agent memories | `POST /api/agent-memories`, `GET /api/agent-memories`, `DELETE /api/agent-memories/:key`, `DELETE /api/agent-memories` |
| Record logs | `GET /api/record-logs` (read-only) |
| Daily metrics | `POST /api/daily-metrics/compute`, `GET /api/daily-metrics/allowance?day=` |
| Dashboard | `GET /api/dashboard/summary` (latest `dailyMetrics` row plus today's allowance), `GET /api/dashboard/trend` (`dailyMetrics` for the last 30 days, with missing days carried forward) |
| Conversations | `GET/POST /api/conversations`, `GET/PATCH/DELETE /api/conversations/:id` |
| Messages | `GET/POST /api/conversations/:conversationId/messages`, `POST /api/conversations/:conversationId/messages/send`, `POST /api/conversations/:conversationId/messages/send/stream`, plus auto-conversation aliases `POST /api/conversations/messages/send[ /stream ]` and `POST /api/chat/messages/send[ /stream ]` |

Mapping rules (done in the Angular repository layer, per T19):
- The API returns `_id` (string) and ISO date strings. The repository layer maps `_id` to `id`.
- The API sends and receives direct numeric values.
- `day` stays a `YYYY-MM-DD` string end to end. The frontend must not convert it through a `Date` object, to avoid time zone shifts.
- Enum strings match the frontend's union types exactly.

## 11. Seed data

Seed the development database so the frontend and backend show the same data:
- 1 user: "User A", base salary PHP 30,000, time zone Asia/Manila.
- Accounts: "BDO Debit" (cash), "BDO Credit" (credit), "GCash" (cash), "BPI" (savings).
- Daily balances for each account over the last 30 days, with a few skipped days to exercise the carry-forward logic.
- 5 expenses, one of them month-specific (months `[1, 12]`).
- 5 wishlist items, one for each priority.
- Sample reminders covering `payable` and `receivable` types, all with future `scheduledDate` values.
- 2 agent memories, for example `reminder_lead_time` and `weekend_spending_habit`.
- Record logs covering each record type.
- `dailyMetrics` rows for each seeded day, computed with the section 7 formulas.
- 2 conversations with a few messages each. Do not seed `checkpoints` or `checkpoint_writes`. They are created by the checkpointer at runtime.

## 12. Open questions

**Resolved:** balances can be entered for past days, with a warning that the new balance replaces the old one (enforced by the server). Future days cannot be entered. A credit account's balance is the amount owed. The 4 LangGraph checkpointer revisions are confirmed (thread mapping via `conversations._id`, checkpointer as source of truth with `messages` as UI copy, pending permissions via `interrupt()`, and Mongoose connection reuse with TTL retention). The AI chat assistant is permitted to modify base salary, change unemployment status, and delete data, provided it always obtains explicit user confirmation first through graph interrupts.

1. Final formulas for Total Fund, Actual Cash, Today's Allowance, Health, and Growth:

   Let A = (All Cash Amount) - (All Credit Amount) - (All Expenses) = Actual Cash
   Let F = (All Cash Amount) + (All Savings Amount) - (All Credit Amount) - (All Expenses) = Total Funds
   Let B = Base Income
   Let N = B - B * 0.15 = Net Income

   Today's Allowance:
   Derived from historical dailyMetrics.actualCash drops (day < today; delta <= 0 filtered out; gaps assigned to curr.day; cold-start all-weekday pooling below 8 weekday entries; rolling 52-entry window):
   IQR_eff = max(Q3 - Q1, 0.1 * Median, 20), Cap = Median + 2 * IQR_eff, n'_i = min(n_i, Cap)
   h = max((Q'_3 - Q'_1) / 2, 10), Baseline = 0.8 * usual(d_i) + 0.2 * recent(r_i)
   Allowance = min(max(0, Baseline - spentToday), latestActualCash)  (0 if latestActualCash <= 0)

   Health:
   Let E = Total Expenses
   Let C = Total Credit
   Let R = N - (E + C) = Remaining Income
   Health = ((F / (B * 3)) + (R / N)) / 2

   Growth:
   prevTtlFund = Get the total fund for the first day of the month of the past 90 days. Example let's say today is Oct. 26, so the date 90 days before the current date is July 28 but we will get the total fund of the first day of July.
   Growth = (currTtlFund - prevTtlFund) / prevTtlFund
2. Should the account type be locked once balances exist? **Yes.**
3. Does base salary generate monthly income automatically, or is it only a figure for calculations? **Base salary is not recorded repeatedly; there should only be one record per user.**
4. Does the line chart show total fund per day, expenses per month, or something else? **It shows daily total funds for 30 days.**
5. Is a separate `salary` record type needed in `recordLogs`? **No.**
6. Priority sort order for the wishlist. **Yes (ASAP, Priority, Important, Normal, Peripheral).**
7. Single user for now, or multiple users with authentication from the start? **Single user for now.**
8. Should chat messages persist an AI context or system prompt, and does the assistant get read access to the user's financial data? **AI chat should have a LangGraph memory checkpointer. It should have read and write access to financial data, but for write operations, it must ask permission first from the user.**
9. Where do reminders, money owed to the user and expected payments live? **In a new `reminders` collection (4.11).**
10. Where is the time zone for relative dates stored? **In `users.timeZone` (4.1). Every relative date is resolved there.**
11. Does the assistant confirm before swapping wishlist priorities? **Yes. One confirmation, one action (4.5, section 8).**
12. How does the assistant decide what is safe to spend? **The rules in section 7.1 (confirmed).**
13. Is the "am I spending too much" check stored? **No. It is conversational only (4.8).**
14. Is cross-conversation memory part of the design? **Yes, as `agentMemories` (4.12), because `memory.tool.ts` needs it. Saves need a confirm turn.**
15. Which wishlist level allows only one pending item? **`asap` and `priority` (one each per `(userId, contextId)`, updated from `priority`-only in 4.5).**
16. How are reminders delivered? **In-app only: listed on request and at the first message of a new conversation (4.11).**

### Still open

**Deferred**
1. Push or email delivery for reminders (needs a scheduler), if wanted.
