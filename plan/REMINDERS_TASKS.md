# Savvist — Reminders Module Task Plan

> **Target Coding Agent:** `gemini-3.5-flash-lite` (Free Tier) — One task per fresh session.

---

## Agent Rules (Follow Strictly)

1. **One task per session:** Read this document from top to bottom and pick the **first** task whose title does **not** start with `[DONE]`.
2. **Focus on this task only:** Do not work ahead, do not refactor unrelated modules, and follow the existing patterns already used in the repository.
3. **Core Product Rules (apply across all tasks):**
   - Reminders are completely independent of daily balances and **must never affect Actual Cash, Total Fund, Today's Allowance, Financial Health, Growth, or Daily Metrics**.
   - Calendar dates follow the user's local date (`Asia/Manila`, date-only precision without timezone off-by-one shifts).
   - Every reminder belongs to the authenticated user and cannot be accessed or modified by another user.
   - Frontend confirmations, warnings, and alerts must use Savvist's existing shared dialog standard rather than ad-hoc modals or browser alerts.
4. **Verify before finishing:** Make sure the app compiles, lints cleanly, and relevant unit tests pass.
5. **Mark `[DONE]` and STOP:** When the current task is complete and verified, update **only** that task's title in this document by adding `[DONE]` right before the task title (for example: `## [DONE] Task 1: ...`). **Stop immediately and do not proceed to the next task.**

---

## Product Overview — What Reminders Do

The Reminders module lets a user track money they **owe someone** (**Payable**) and money **owed to them** (**Receivable**) — such as personal loans, lending cash to friends/coworkers, split bills, or one-off commitments — including reschedules, partial payments, and follow-up notes.

Every reminder tracks:
- **Description** (what the commitment is for)
- **Optional person / counterparty** (who the user owes or who owes the user)
- **Total amount** (positive monetary value)
- **Type:** `payable` or `receivable`
- **Status:** `pending`, `done`, or `cancelled`
- **Scheduled dates history:** a chronological list of scheduled dates so every reschedule is preserved (the first date is the original promise; the latest date is the active due date)
- **Partial payment transactions:** a list of `{ amount, date }` entries recording partial or full repayments
- **Notes:** a list of note entries (ideally with timestamps) recording commitments, excuses, or failed partial payments

Derived information (calculated rather than manually maintained):
- **Paid total:** sum of all recorded partial payment amounts
- **Remaining amount:** total amount minus paid total (never below zero)
- **Reschedule count:** number of times the date was moved after the initial scheduled date
- **Overdue indicator:** true when status is `pending` and the active scheduled date is before today

---

## [DONE] Task 1: Backend Data Model & Validation Rules

### What to Implement
- Define the persistent database model for user-owned reminders supporting all fields in the Product Overview: description, optional counterparty, amount, type (`payable` or `receivable`), status (`pending`, `done`, or `cancelled`), scheduled dates list, active/current scheduled date (kept in sync with the latest scheduled date for fast sorting/filtering), partial payment transactions (each identifiable so an individual entry can be removed), notes list (each identifiable), and completion timestamp.
- Add appropriate database indexes to support querying by user, type, status, and active scheduled date.
- Define request validation rules for:
  - Creating a reminder (description, positive amount, type, initial scheduled date, optional counterparty, optional initial note)
  - Editing core reminder details (description, counterparty, amount, type)
  - Changing status (`pending`, `done`, `cancelled`)
  - Rescheduling (new scheduled date plus optional note)
  - Recording a partial payment (positive amount and payment date)
  - Adding a note (non-empty text)
  - Filtering/searching reminders (by type, status, due date cutoff, search text, and limit)

### Acceptance Criteria
- All validation rules reject empty descriptions, non-positive amounts, invalid types/statuses, and malformed dates.
- Backend compiles cleanly with no type errors.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 2: Backend Reminder Business Logic, API & Unit Tests

### What to Implement
- Implement authenticated, user-scoped backend operations and REST API endpoints for the full reminder lifecycle:
  - **Create:** Rejects an initial scheduled date in the past (today or future allowed). Starts in `pending` status with the initial scheduled date stored in the scheduled dates list and synced as the current scheduled date. If an initial note is provided, saves it in the notes list.
  - **List & Filter:** Supports filtering by type (`payable` / `receivable`), status, due-on-or-before date, and keyword search across description, counterparty, and notes. Orders active (`pending`) reminders first, then by soonest scheduled date. Returns derived values (paid total, remaining amount, reschedule count, overdue flag).
  - **View Single & Edit:** Allows updating description, counterparty, type, and amount. Rejects lowering the total amount below what has already been paid. If the edited amount equals the paid total while pending, marks the reminder `done`.
  - **Reschedule:** Allowed only for `pending` reminders. Rejects past dates (today or future allowed). Appends the new date to the scheduled dates list, updates the active scheduled date, and appends the optional reason to the notes list.
  - **Partial Payments (Add & Remove):**
    - Adding a payment rejects `cancelled` reminders and rejects overpayments (sum of payments cannot exceed total amount). Past payment dates are allowed so users can log a payment received earlier. When remaining amount reaches zero, automatically marks the reminder `done` and records completion time.
    - Removing a mistyped payment recalculates totals; if the reminder was `done` and now has a remaining balance, automatically reopens it to `pending`.
  - **Notes (Add & Remove):** Appends a commitment/follow-up note or deletes a specific note.
  - **Status Change & Delete:** Supports marking `done`, `cancelled`, reopening to `pending`, or permanently deleting a reminder.
- Ensure none of these operations read from or modify daily balances, daily metrics, or Actual Cash.
- Write unit tests covering creation, past-date rejection, rescheduling, partial payments, overpayment rejection, auto-completion on full payment, reopening when removing a payment, notes, status updates, and filtering.

### Acceptance Criteria
- All backend unit tests for reminders pass.
- Backend compiles cleanly and does not affect any Actual Cash or daily metrics calculation.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 3: AI Chat Assistant Reminder Tools

### What to Implement
- Connect the AI chat assistant to the real reminders backend so users can query and manage their reminders conversationally.
- Provide the assistant with tool capabilities to:
  - **Read/Search reminders:** Filter by type (`payable` / `receivable`), status, due-on-or-before date, and search keyword; include derived paid totals, remaining balances, reschedule counts, overdue flags, and notes, plus aggregate remaining totals for payables and receivables.
  - **Create a reminder:** Description, amount, type (`payable` / `receivable`), scheduled date, optional counterparty, and optional note.
  - **Reschedule a reminder:** Target by ID or description/counterparty match, append a new scheduled date, and optionally attach a note explaining the reschedule. Handle ambiguous matches safely by asking the user to clarify.
  - **Record a partial payment:** Target a reminder and record `{ amount, date }`, reporting remaining balance and whether it automatically completed.
  - **Add a note:** Attach a commitment or missed-payment note to an existing reminder.
  - **Update reminder status:** Mark `done`, `cancelled`, or reopen to `pending`.
- Ensure all write actions follow the assistant's confirmation-before-write policy (the assistant proposes the change and waits for user confirmation before executing).
- Register human-readable step labels for the new reminder tools so reasoning/activity logs stay clean and user-friendly.
- Update the assistant's guidance so it knows reminders do not affect Actual Cash.
- Add or update unit tests covering the new reminder tools and tool-label translations.

### Acceptance Criteria
- All agent tool and translator unit tests pass without breaking existing agent tests.
- Backend compiles cleanly.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 4: Local Demo Server Support for Reminders

### What to Implement
- Mirror the reminder API endpoints in the local in-memory development server so the frontend can be run and tested end-to-end without an external database.
- Seed a few realistic sample reminders for the demo user (at least one rescheduled receivable with a partial payment and note, one pending payable, and one completed reminder) so all states are immediately visible.
- Enforce the same core rules locally (past-date rejection on create/reschedule, overpayment rejection, auto-done when fully paid, reopen when a payment is removed, and zero impact on Actual Cash or daily metrics).
- Enhance the local demo chat responder so asking about reminders, loans, payables, or receivables summarizes the user's live in-memory reminders.

### Acceptance Criteria
- The local server starts cleanly without syntax or runtime errors.
- All reminder endpoints behave consistently with the backend contract and do not alter Actual Cash.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 5: Frontend Data Layer, Routing & Navigation

### What to Implement
- Create the frontend domain models and reactive reminder service wired to the reminders API, following Savvist's existing service and signal/resource conventions.
- Expose reactive state for all reminders, loading/error states, and derived lists separated into Payables and Receivables, along with methods for all reminder actions (create, edit, status change, reschedule, add/remove partial payment, add/remove note, delete) that keep the UI synchronized after mutations.
- Register a lazy-loaded `Reminders` route inside the authenticated app shell with a minimal placeholder page (the full UI will be built in later tasks).
- Add a `Reminders` item to the main sidebar navigation.
- Add unit tests for the reminder service and ensure existing shell/navigation tests continue to pass.

### Acceptance Criteria
- Navigating to Reminders from the sidebar loads the route cleanly without console errors.
- Frontend builds, lints, and passes unit tests.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 6: Frontend Reminder Dialogs (Create/Edit, Reschedule, Payment & Notes)

### What to Implement
- Build the dialog for **creating and editing a reminder**:
  - Supports choosing type (`Payable` or `Receivable`), entering description, optional counterparty, total amount, and (when creating) initial scheduled date (disallowing past dates) plus an optional initial note.
  - Supports pre-selecting `Payable` or `Receivable` when opened from a specific column.
  - When editing an existing reminder, preserves scheduled-date history by keeping reschedules in the dedicated reschedule flow.
  - Displays server validation errors clearly and disables duplicate submissions while saving.
- Build the dialog(s) for **reminder updates**:
  - **Record Partial Payment:** Displays the remaining balance, lets the user enter an amount (capped at the remaining balance) and a payment date (defaulting to today, allowing past dates).
  - **Reschedule:** Displays the current scheduled date, lets the user pick a new date (today or later) and enter an optional note explaining the reschedule.
  - **Add Note:** Lets the user record a commitment, follow-up, or missed-payment note.
- Write unit tests for all new dialogs, stubbing injected services before component creation.

### Acceptance Criteria
- Form validations prevent invalid dates, empty required fields, and overpayments before submission.
- Frontend builds, lints, and passes unit tests.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 7: Frontend Two-Column Reminders Board & Reminder Cards

### What to Implement
- Build a reusable **Reminder Card** displaying:
  - Description, optional counterparty, status badge (`Pending`, `Done`, `Cancelled`), and an `Overdue` indicator when applicable.
  - Total amount, paid amount, remaining balance, and a visual progress indicator when partial payments exist.
  - Current scheduled date and a `Rescheduled N×` indicator whenever the date has been moved.
  - An expandable details section showing:
    - Full **Scheduled Dates** history (highlighting the active date)
    - Full **Partial Payments** list (date and amount, with a remove action)
    - Full **Notes** timeline (timestamp and text, with a remove action)
  - Clear actions tailored to status:
    - For `pending` reminders: Add Payment, Reschedule, Add Note, Mark Done, Cancel, Edit, Delete
    - For `done` or `cancelled` reminders: Reopen, Add Note, Delete
- Build the **Reminders Page** featuring:
  - Status filter controls (`All`, `Pending` selected by default, `Done`, `Cancelled`) and a primary `+ Add Reminder` button.
  - **Two separate columns side by side** on desktop (stacking cleanly on smaller screens):
    - **Payables column** (money you owe) with item count, total remaining payable amount, quick-add button pre-set to Payable, list of payable cards, and an empty state.
    - **Receivables column** (money owed to you) with item count, total remaining receivable amount, quick-add button pre-set to Receivable, list of receivable cards, and an empty state.
  - Use Savvist's existing **Shared Dialog** for all destructive confirmations (deleting a reminder, cancelling a reminder, removing a partial payment, or removing a note).
- Add unit tests for the reminder card and reminders page, stubbing all required services before component creation.

### Acceptance Criteria
- Payables and Receivables appear in separate columns with accurate totals and responsive layout.
- All reminder interactions (create, edit, partial pay, reschedule, note, status changes, delete) work end-to-end and use the shared confirmation dialog where appropriate.
- Frontend builds, lints, and passes unit tests.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 8: Documentation Update & Final End-to-End Verification

### What to Implement
- Update the project's existing documentation (database design, project overview, and architecture docs) so the Reminders module is documented as implemented rather than planned, accurately reflecting:
  - Payable and Receivable types
  - `pending`, `done`, and `cancelled` statuses
  - Scheduled date history, partial payment transactions, and notes lists
  - That reminders never impact Actual Cash or daily metrics
  - The AI assistant's reminder tool capabilities
- Perform a full verification pass across the frontend build, linter, backend typecheck, reminder unit tests, and local server startup.

### Acceptance Criteria
- Documentation accurately matches the implemented Reminders feature.
- All builds, lint checks, and tests pass cleanly.
- Mark this task `[DONE]` and **STOP**.
