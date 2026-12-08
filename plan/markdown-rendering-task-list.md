# Markdown Rendering Improvement: Task List (for a coding agent)

**Stack:** Angular 22, SCSS / Vanilla CSS, Angular Material, Ignite UI Web Components
**Goal:** Render the assistant's markdown replies (tables, lists, bold, emoji) properly in the chat UI.
**Executor:** a coding agent running a small model (Gemini 3.5 Flash-Lite, free tier). Tasks are written to be literal and checkable.

---

## How to read this file

| Tag | Meaning |
|---|---|
| **[AGENT]** | The coding agent does this. |
| **[HUMAN]** | A real person must do or check this. The agent cannot (needs a browser, a real LLM reply, or a product decision). |
| **[HUMAN DECISION]** | A person must decide something and give the answer to the agent before the next task. |
| **[DONE]** | Written at the start of a task heading once it is fully finished and its "Done when" check passes. The agent tags its own tasks. A person tags **[HUMAN]** and **[HUMAN DECISION]** tasks. |

## Rules for the agent (read first, follow always)

1. Do **one task at a time, in order**. Do not start the next task until the "Done when" check of the current one passes.
2. **Do not guess names or paths.** Use `grep`/search to find files and symbols. If you cannot find something after searching, **stop and ask the human**.
3. **Do not edit `reply.prompt.ts`.** It is finished. If a task seems to need a prompt change, stop and tell the human.
4. **Never use `bypassSecurityTrustHtml`** (or any `bypassSecurityTrust*`) on LLM text. Bind with `[innerHTML]` only, so Angular sanitizes it.
5. After every task, run the project's existing build and test scripts (look in `package.json`; do not invent script names). Fix errors you introduced before continuing.
6. Keep changes small. **Do not refactor unrelated code.** Do not upgrade existing dependencies.
7. Do not hardcode colors. Reuse theme variables that already exist in the project (find them with `grep`, see Task 3.1).
8. When a task is done, report: the files you changed and the result of the "Done when" check.
9. **Tag finished tasks.** Once an **[AGENT]** task is fully implemented and its "Done when" check passes, edit this file and put `[DONE]` at the start of that task's heading. Example:
   - Before: ``### Task 0.1 [AGENT] Find where literal `\n` could come from``
   - After: ``### [DONE] Task 0.1 [AGENT] Find where literal `\n` could come from``

   Tagging rules:
   - Tag only after the code is written, the build and tests pass, and the "Done when" check is true. Do not tag partly finished, blocked, or untested work; leave the heading as it is and report what is missing.
   - Do not change anything else in this file, and do not tag **[HUMAN]** or **[HUMAN DECISION]** tasks. A person tags those.
   - Before starting a task, check that every earlier **[AGENT]** task is tagged `[DONE]` (or is waiting on a **[HUMAN]** task). Never start a task whose earlier required task is not done.

## Human checkpoints (summary)

| # | Task | Why a person is needed |
|---|---|---|
| 0.2 | Reproduce the `\n` problem with the real backend | Needs a running app and a real LLM reply |
| 0.5 | Define the formulas for derived money figures | Product decision |
| 0.7 | Spot-check emoji consistency | Needs real LLM replies |
| 3.5 | Visual check of tables, light/dark mode, phone width | Needs eyes on a browser |
| 4.1 | Decide whether replies stream | Product knowledge |
| 5.2 | Final end-to-end check with 5 real questions | Needs real LLM replies |
| 5.3 | Optional accessibility check | Needs a screen reader or devtools |
| 6.1 | Decide whether emoji drift is a problem | Needs a judgment after real use |

---

## Phase 0: Fix the data before the UI

### [DONE] Task 0.1 [AGENT] Find where literal `\n` could come from

1. Find the code that receives the assistant reply from the backend (HTTP service or stream handler) and the code that passes it to `marked`.
2. Look for double encoding: `JSON.stringify` applied to a string that is already JSON, or a response parsed with `JSON.parse` twice, or text built by string concatenation with escaped `\\n`.
3. Report what you found (file, line, what it does). Fix it at the source **only if the cause is clear**. If unclear, do not guess; leave it for Task 0.2 and the safety net in Task 1.2.

**Done when:** you have reported either a confirmed cause (with a fix) or "no cause found in code".

### Task 0.2 [HUMAN] Reproduce the `\n` problem with the real backend

1. Run the app and ask a question that returns a list (for example, "What are my pending bills?").
2. In browser DevTools, open the Network tab and find the reply request. Look at the **parsed** response value (the Preview tab, not the Raw tab).
3. If the text shows the two characters `\` and `n` between lines instead of real line breaks, the problem is real. Tell the agent the result and which request/field contains it.

**Done when:** the person has told the agent whether literal `\n` appears and where.

### [DONE] Task 0.3 [AGENT] Fix the duplicated reply block

Earlier, one bills reply appeared twice in a row. 

1. Find the code that builds the displayed reply text (especially stream chunk handling).
2. Check whether the full text is appended to a buffer that already contains it, or whether the handler runs twice per message.
3. Write a unit test: feed the chunks/response for one message and assert the final text contains the content **once**.
4. Fix the bug if the test fails.

**Done when:** the unit test passes and shows the content only once.

### [DONE] Task 0.4 [AGENT] Set a low temperature on the reply call

1. Find where the backend or app calls the LLM to produce the reply (the call that uses `buildReplyPrompt`).
2. Set `temperature` to `0.2` for that call. If the API or SDK in use does not expose temperature, do not hack around it; report that to the human.
3. Do not change the temperature of any other LLM call (for example, the intent classifier).

**Done when:** only the reply call uses temperature `0.2`, and the build passes.

### [DONE] Task 0.5 [HUMAN DECISION] Define the derived figures

The reply prompt forbids the model from calculating numbers, so any derived number must be computed in code and passed to the model. Write down, in plain words, the exact formulas for each, for example:

- Cash remaining after buying an item = ?
- "Safe to spend" limit = ? (for example, 50% of cash balance, if that is the rule)
- Year-end shortfall for a goal = ?
- Total of a basket of items = ?

Give the list to the agent.

**Done when:** the agent has a written list of formulas.

### [DONE] Task 0.6 [AGENT] Compute derived figures in the backend

1. Implement each formula from Task 0.5 as a small pure function with unit tests (use at least 2 test cases per formula, including a negative result).
2. Add the results to the data object passed as `readResult`, using clear field names (for example `remainingAfterPurchase`, `safeToSpendLimit`, `shortfall`).
3. Do not change `reply.prompt.ts`. Report the final field names to the human.

**Done when:** tests pass and the agent has listed the new field names.

### [DONE] Task 0.7 [HUMAN] Check the prompt still matches the data, and spot-check emoji

1. If new field names were added in Task 0.6, tell Claude (or whoever maintains the prompt) so the prompt can mention them. Without this, the model may ignore them.
2. Ask the same wishlist question 3 to 4 times. Confirm each item keeps the **same emoji**, and that emoji are only used before item names and in the Status column.

**Done when:** the person confirms the emoji look consistent, or notes the drift for Task 6.1.

---

## Phase 1: Parser setup

### [DONE] Task 1.1 [AGENT] Install `marked`

1. Run `npm install marked` (use the project's package manager if it is not npm; check for `pnpm-lock.yaml` or `yarn.lock`).
2. Confirm the installed version in `package.json`.
3. Read the installed version's type definitions or README under `node_modules/marked` before writing code in Task 1.2, because the renderer and `parse` APIs changed between major versions.

**Done when:** `marked` is in `package.json` and the project builds.

### [DONE] Task 1.2 [AGENT] Create the render function

Create a small utility file (for example `markdown.util.ts`, next to other shared utilities; follow the project's existing folder convention). Use this code as the starting point and adjust only what the installed `marked` version requires:

```ts
import { marked } from 'marked';

marked.use({ gfm: true, breaks: true });

/**
 * Safety net: if the text has NO real newlines but contains the literal
 * two characters "\n", convert them. Never touch text that already has real newlines.
 */
export function normalizeNewlines(raw: string): string {
  if (!raw.includes('\n') && raw.includes('\\n')) {
    return raw.replace(/\\n/g, '\n');
  }
  return raw;
}

export function renderMarkdown(raw: string | null | undefined): string {
  return marked.parse(normalizeNewlines(raw ?? ''), { async: false }) as string;
}
```

Write unit tests for `renderMarkdown`:

- A markdown table (header row, separator row `|---|---:|---|`, 2 data rows) produces HTML containing `<table>`, and the right-aligned column cells contain `align="right"`.
- `- item` lines produce `<ul>` and `<li>`.
- `**bold**` produces `<strong>`.
- Text with literal `\n` and no real newlines produces separate list items or paragraphs.
- Text that already has real newlines AND the characters `\n` inside (for example a Windows path) is **not** modified.
- `null` and `undefined` return an empty string without throwing.

**Done when:** all of those tests pass.

### [DONE] Task 1.3 [AGENT] Check that Angular sanitization keeps tables

Write a test (using `TestBed` and a small host component with `[innerHTML]`) that renders the output of a markdown table and asserts the DOM contains `table`, `th`, and `td` elements, and that `<script>alert(1)</script>` and `<img src=x onerror=alert(1)>` do **not** survive as executable content.

If Angular strips the `align` attribute and right-aligned prices lose their alignment, do not use `bypassSecurityTrustHtml`. Instead report this to the human; the CSS in Task 3.2 can right-align the last numeric columns another way.

**Done when:** the tests pass, and the agent reports whether `align="right"` survived.

---

## Phase 2: A reusable rendering piece

### [DONE] Task 2.1 [AGENT] Create a `markdown` pipe

Create a pipe (follow the project's convention for standalone vs module-declared; modern Angular defaults to standalone):

```ts
import { Pipe, PipeTransform } from '@angular/core';
import { renderMarkdown } from './markdown.util';

@Pipe({ name: 'markdown' })
export class MarkdownPipe implements PipeTransform {
  transform(raw: string | null | undefined): string {
    return renderMarkdown(raw);
  }
}
```

Pure pipes only re-run when the input string changes, so this does not re-parse on unrelated change detection.

**Done when:** the pipe compiles and has one unit test calling `transform` with a small table string.

### [DONE] Task 2.2 [AGENT] Replace existing markdown rendering

1. Search the project for existing `marked.parse`, `innerHTML` bindings of chat text, or any other markdown handling.
2. Replace each usage that renders an assistant reply with:

```html
<div class="chat-md" [innerHTML]="message.text | markdown"></div>
```

(Use the real property name instead of `message.text`; find it in the existing template.)

3. Do not change how **user** messages are shown unless they were also rendered as markdown before.

**Done when:** no assistant reply is rendered any other way, and the build passes. List every template you changed.

---

## Phase 3: Styling (Angular scopes component styles, so this needs care)

### [DONE] Task 3.1 [AGENT] Find existing theme variables

1. Search the project's global styles and theme files (`styles.scss`, theme partials) for CSS variables that Angular Material or Ignite UI define (for example names starting with `--mat-sys-` or `--ig-`).
2. Write down the exact variable names for: text color, muted text color, border/outline color, surface background color. Use only names that **actually exist** in the project.

**Done when:** the agent has a list of 4 verified variable names (or reports that none exist, in which case use the fallbacks in Task 3.2 only).

### [DONE] Task 3.2 [AGENT] Write the styles

Angular does not apply component-scoped styles to HTML injected through `[innerHTML]`. Use one of these (choose the one that matches the project; prefer option A):

- **A.** Put the styles in the global `styles.scss` under the `.chat-md` class.
- **B.** Put them in the component's SCSS and set `encapsulation: ViewEncapsulation.None` on that component, scoping **every** selector under `.chat-md`.

Every rule must be under `.chat-md`. Use the verified variable names from Task 3.1, with a plain fallback, for example `var(--VERIFIED-BORDER-NAME, rgba(128, 128, 128, 0.3))`. Starter styles:

```scss
.chat-md {
  line-height: 1.5;
  overflow-wrap: anywhere;

  p { margin: 0 0 0.75em; }
  p:last-child { margin-bottom: 0; }

  ul, ol { margin: 0 0 0.75em; padding-left: 1.5em; }
  li { margin: 0.25em 0; }

  strong { font-weight: 600; }

  hr {
    border: 0;
    border-top: 1px solid rgba(128, 128, 128, 0.3);
    margin: 1em 0;
  }

  code {
    padding: 0.1em 0.35em;
    border-radius: 4px;
    background: rgba(128, 128, 128, 0.15);
    font-size: 0.9em;
  }

  pre {
    overflow-x: auto;
    padding: 0.75em;
    border-radius: 8px;
    background: rgba(128, 128, 128, 0.12);
  }
  pre code { padding: 0; background: none; }

  blockquote {
    margin: 0 0 0.75em;
    padding-left: 0.75em;
    border-left: 3px solid rgba(128, 128, 128, 0.4);
  }

  a { text-decoration: underline; }

  /* Tables: scroll sideways inside the bubble instead of widening the page */
  table {
    display: block;
    max-width: 100%;
    overflow-x: auto;
    border-collapse: collapse;
    margin: 0.75em 0;
    font-size: 0.9em;
  }
  th, td {
    padding: 0.5em 0.75em;
    text-align: left;
    border-bottom: 1px solid rgba(128, 128, 128, 0.25);
  }
  th {
    font-weight: 600;
    border-bottom-width: 2px;
  }
  tbody tr:nth-child(even) td { background: rgba(128, 128, 128, 0.06); }

  /* marked writes align="right" for the ---: columns */
  th[align="right"], td[align="right"] {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
}
```

**Done when:** the styles are in one place, all under `.chat-md`, and the build passes.

### [DONE] Task 3.3 [AGENT] Do not use heavy components for markdown tables

Do **not** use Angular Material tables or Ignite UI grids for markdown output. Plain styled HTML is intended. If you see this being used for replies, report it instead of changing it.

**Done when:** the agent confirms no such component is used for markdown output.

### [DONE] Task 3.4 [AGENT] Make sure long emoji and text do not break the layout

Check that the chat bubble container has `min-width: 0` (when it is inside a flex or grid layout) so a wide table scrolls inside the bubble. Add only that, and only if needed.

**Done when:** the container can shrink; report what you changed (or "no change needed").

### Task 3.5 [HUMAN] Visual check

Open the app and look at a real reply with a table and a list. Confirm:

- [ ] The table has a visible header, row separators, and prices aligned to the right.
- [ ] Lists are indented with bullets or numbers.
- [ ] No raw `|`, `**`, or `\n` characters are visible.
- [ ] Light mode and dark mode both look readable.
- [ ] On a phone-width window (about 375px), the table scrolls sideways inside the message instead of stretching the page.

Report any failures to the agent with a screenshot.

**Done when:** every box is ticked, or failures have been reported and fixed.

---

## Phase 4: Streaming (skip if replies do not stream)

### Task 4.1 [HUMAN DECISION] Do replies stream?

Tell the agent "yes, streaming" or "no, full replies only". If "no", skip to Phase 5.

### Task 4.2 [AGENT] Make partial markdown safe

1. Keep the accumulated reply text in one signal or property that the template reads.
2. Write a test that passes progressively longer prefixes of a table reply into `renderMarkdown` and asserts it never throws.
3. Do not add custom buffering unless the human asks for it.

**Done when:** the test passes.

### Task 4.3 [HUMAN] Watch a streaming reply

Ask a question that returns a table. A brief flash of raw `|` characters while it streams is acceptable. Tell the agent if it looks broken (for example, the whole page jumps or the table never renders after streaming finishes).

**Done when:** the person confirms the final rendered table is correct after streaming ends.

---

## Phase 5: Verification

### Task 5.1 [AGENT] Add fixture tests from the five known replies

Create unit tests that render these sample replies (with **real** newlines) and assert the expected HTML elements. Use these samples:

1. A verdict line, then two bullet lines (`- GPU ...`, `- Qatar budget ...`). Expect: `<ul>` with 2 `<li>`.
2. A sentence, then a table with the header `| Item | Price | Status |`, separator `|---|---:|---|`, and 4 data rows. Expect: `<table>`, 1 `<th>` row, 4 body rows, and `align="right"` on the Price cells (if it survives sanitization; see Task 1.3).
3. A single paragraph with one `**bold**` phrase. Expect: `<p>` and `<strong>`.
4. A sentence, then a table with 2 data rows (Meralco, Maynilad). Expect: 2 body rows, and the text "Meralco" appears **once**.
5. A sentence, then a 2-item bullet list. Expect: `<ul>` with 2 `<li>`.

**Done when:** all five fixture tests pass.

### Task 5.2 [HUMAN] End-to-end check with real replies

Ask these five questions in the real app and confirm each reply looks right:

- [ ] "Can I afford the GPU and the Qatar budget?" (verdict first, ❌ / ⚠️ / ✅ markers, emoji before item names)
- [ ] "What can I afford today?" (table with Item, Price, Status)
- [ ] A product-detail question about one wishlist item
- [ ] "What are my pending bills?" (table, no duplicated block, overdue item first)
- [ ] A spending-pattern question (the odd peak-day figure is flagged, not stated as fact)

Also check that every number matches the data. The model may still occasionally do its own math, so look for numbers that do not come from your data.

**Done when:** all five look correct, or issues are written down.

### Task 5.3 [HUMAN] Optional accessibility check

- [ ] Tables use real header cells (inspect one in DevTools: the first row should be `<th>`).
- [ ] With a screen reader (or the browser's accessibility tree), a table is announced as a table and emoji are not read out in a confusing way.

**Done when:** the person is satisfied, or notes issues for the agent.

---

## Phase 6: Optional follow-up

### Task 6.1 [HUMAN DECISION] Is emoji drift a problem?

After real use, decide whether the same item sometimes gets different emoji across replies. If **no**, you are finished. If **yes**, tell the agent to do Task 6.2.

### Task 6.2 [AGENT] Store the emoji when an item is saved (only if asked)

1. Add an `emoji` field to wishlist and bill items in the database and types.
2. When an item is created, make one short LLM call (temperature `0`, output exactly one emoji, `maxOutputTokens` around 8). Validate that the result is one emoji using `/\p{Extended_Pictographic}/u`; otherwise use `🛍️` for products and `🧾` for bills. If the call fails, use the fallback and still save the item.
3. Add a one-time backfill script for existing items.
4. Do **not** edit `reply.prompt.ts`. It already uses an item's `emoji` field when present.

**Done when:** new items have a stored emoji, existing items are backfilled, and tests pass.
