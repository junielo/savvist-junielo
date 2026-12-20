# Agent UI Reasoning & Plain English Tool Strategy

This document outlines the architectural approach for handling agent chain-of-thought (thoughts), tool execution logging, and user-facing message formatting in the Savvist chat assistant.

## Objectives
1. **Collapsible Agent Reasoning in Chat UI:** Allow users to view the agent's internal reasoning and steps in the chat bubble without cluttering the main response. This is achieved using standard HTML `<details>` and `<summary>` tags that markdown renderers interpret as collapsible accordions.
2. **Plain English Tool Descriptions:** Translate technical tool identifiers (e.g. `propose_wishlist_swap`) into readable, natural language action descriptions.
3. **Clean Final Answers:** Ensure the final user-facing answer remains concise, direct, and unpolluted by raw JSON states or error codes.

---

## Task 1. Tool Name Translation Map [DONE]

Technical function and tool names are mapped to user-friendly plain English labels:

### Wishlist Tools (`wrapped-tool.wishlist.ts`)
| Technical Tool Name | Plain English Description |
|---------------------|---------------------------|
| `list_wishlist` | Listing wishlist items |
| `aggregate_wishlist` | Aggregating wishlist summary |
| `list_wishlist_contexts` | Listing wishlist contexts |
| `get_wishlist_context_summary` | Checking wishlist context summary |
| `delete_wishlist` | Removing wishlist item |
| `create_wishlist` | Creating wishlist item |
| `create_wishlist_batch` | Creating wishlist batch |
| `update_wishlist` | Updating wishlist item |

### Expense Tools (`wrapped-tool.expenses.ts`)
| Technical Tool Name | Plain English Description |
|---------------------|---------------------------|
| `list_expenses` | Listing expenses |
| `get_expenses_total` | Calculating total expenses |
| `get_pending_payables` | Checking pending payables |
| `delete_expense` | Removing expense record |
| `mark_expenses_paid` | Marking expenses as paid |
| `create_expense` | Recording new expense |
| `update_expense` | Updating expense record |

### Balances & Accounts Tools (`wrapped-tool.balances.ts`)
| Technical Tool Name | Plain English Description |
|---------------------|---------------------------|
| `get_balances` | Checking account balances |
| `get_daily_entry_status` | Checking daily entry status |
| `list_accounts` | Listing accounts |
| `get_account_balance_history` | Checking account balance history |
| `get_daily_deltas` | Calculating daily balance deltas |
| `get_financial_health_breakdown` | Evaluating financial health breakdown |
| `update_account_balance` | Updating account balance |
| `create_account_entry` | Recording account entry |
| `create_account_entry_batch` | Recording account entry batch |

### Profile & Allowance Tools (`wrapped-tool.profile.ts`)
| Technical Tool Name | Plain English Description |
|---------------------|---------------------------|
| `get_profile` | Checking user profile |
| `get_allowance` | Calculating available allowance |
| `update_base_salary` | Updating base salary |

### Reminders, Memories, Metrics & Logs
| Technical Tool Name | Plain English Description |
|---------------------|---------------------------|
| `list_reminders` | Listing reminders |
| `list_memories` | Listing memory notes |
| `get_daily_metrics` | Checking daily performance metrics |
| `get_record_logs` | Checking record logs |

### Analytics Tools (`analytics-tools.ts`)
| Technical Tool Name | Plain English Description |
|---------------------|---------------------------|
| `expense_calendar` | Viewing expense calendar |
| `estimate_burn_rate` | Estimating financial burn rate |
| `spending_pattern` | Analyzing spending patterns |
| `evaluate_basket_affordability` | Evaluating basket affordability |
| `get_safe_spending_range` | Calculating safe spending range |
| `cashflow_projection` | Projecting future cashflow |
| `compare_scenarios` | Comparing financial scenarios |

### Product Research & Utilities (`product-research-tools.ts`)
| Technical Tool Name | Plain English Description |
|---------------------|---------------------------|
| `find_products` | Searching for products |
| `price_lookup` | Looking up product prices |
| `resolve_date_phrase` | Resolving date expression |
| `get_paydays` | Checking upcoming paydays |
| `web_search` | Searching the web |
| `web_fetch` | Fetching web content |
| `fx_rate` | Checking exchange rates |
| `check_build_completeness` | Checking build completeness |

### Proposal & Action Tools (`proposal-tools.ts`)
| Technical Tool Name | Plain English Description |
|---------------------|---------------------------|
| `propose_wishlist_batch` | Preparing wishlist batch creation |
| `propose_wishlist_update` | Proposing wishlist item update |
| `propose_wishlist_purchase` | Proposing wishlist purchase action |
| `propose_wishlist_delete` | Proposing wishlist item removal |
| `propose_wishlist_swap` | Proposing wishlist priority swap |
| `propose_reminder` | Drafting new reminder |
| `propose_memory` | Proposing memory note |
| `propose_wishlist_create` | Proposing wishlist item creation |
| `propose_forget_memory` | Proposing memory removal |
| `propose_reminder_update` | Proposing reminder update |
| `propose_reminder_complete` | Proposing reminder completion |
| `propose_reminder_delete` | Proposing reminder removal |

### Fallback & Internal Telemetry Filtering
- **Unmapped Tool Fallback:** Any future or unmapped tool identifier must be transformed via a deterministic fallback (e.g., converting `snake_case` to `Running <humanized words>`) so raw technical names never reach the UI.
- **Internal Helper Suppression:** Low-level helper telemetry (such as `read-tool` calls logged inside `helper-tool.*.ts`) and raw JSON arguments/database IDs must never be surfaced as user-facing reasoning steps.

---

## Task 2. Reasoning Capture & Filtering Rules [DONE]

To prevent leaking raw tool internals or duplicating the final reply inside the reasoning log:
1. **Do Not Log Final Answers as Thoughts:** In `agent-plan.node.ts`, `observability.setThought(content.trim())` is currently called whenever `content` is non-empty—including the final Markdown response (as seen in `logs.json`). Only record intermediate planning thoughts (e.g., Gemini thinking parts or pre-tool reasoning when `tool_calls` are present), never the final assistant reply.
2. **Sanitize Tool Log Strings:** In `agent-tools.node.ts`, replace raw `Executing tool call: ${c.name} with args ${JSON.stringify(c.args)}` thought strings with the plain-English label from the Tool Name Translation Map above (optionally enriched with safe, human-readable summaries—never raw JSON or internal IDs).
3. **Deduplicate & Condense Steps:** Collapse noisy boilerplate (e.g., `Planning agent step 1 with available tools`) into concise phase/action lines so multi-step loops (up to `MAX_AGENT_STEPS = 8`) remain scannable.

---

## Task 3. Response Formatting & Persistence Strategy [DONE]

### Rendering Compatibility (`marked` + Angular `DomSanitizer`)
The frontend (`markdown.util.ts`) uses `marked` with `{ gfm: true, breaks: true }`, and `message-bubble.html` renders via `[innerHTML]="message().content | markdown"` using Angular's built-in `DomSanitizer`:
- **No 4-Space Indentation or `<p>` Wrapping Around Markdown:** Indent-heavy HTML inside `<details>` can interact poorly with `breaks: true` and Markdown block parsing. Emit compact, unindented HTML for the `<details>` block followed by a blank line (`\n\n`) and raw Markdown (do not wrap the final Markdown answer in `<p>...</p>`, or Markdown tables/headings/lists will fail to parse).
- **HTML-Escape Dynamic Step Text:** Escape `<`, `>`, `&`, `"`, and `'` in every reasoning bullet before inserting into `<li>...</li>` to prevent broken markup or XSS.
- **No Inline `style` Attributes:** Angular's default `DomSanitizer` preserves `<details>`, `<summary>`, `<ul>`, `<li>`, and `<b>`/`<strong>`, **but strips inline `style="..."` attributes**. Style the accordion exclusively via CSS classes in `message-bubble.scss` (`.chat-md details`, `.chat-md summary`) rather than bypassing Angular sanitization.

Example compiled output (when persisted as a single Markdown string):

```markdown
<details><summary><strong>Agent Reasoning &amp; Steps</strong></summary><ul><li>Checking account balances</li><li>Evaluating basket affordability</li></ul></details>

AMD Ryzen 9 7950X currently holds the `priority` slot. Would you like me to set the **High Airflow Full Tower Case** to `important` and the **1600W 80+ Titanium PSU** to `normal`?
```

### Persistence, `cleanAgentResponse`, & LangGraph Checkpoint Isolation
1. **Keep LangGraph State & `cleanAgentResponse` Pure:** Never prepend `<details>` into the `AIMessage` saved in LangGraph's MongoDB checkpointer or pass it through `cleanAgentResponse()` (`response-cleaner.util.ts`). `cleanAgentResponse()` performs punctuation spacing and sentence/paragraph deduplication that will corrupt HTML blocks, and storing `<details>` in LangGraph history causes the LLM to mimic `<details>` tags on subsequent turns. Assemble the final UI representation **after** `AgentService.run()` / `cleanAgentResponse()` completes.
2. **Message Schema Size Limit vs. Structured Field:** `Message` (`message.schema.ts`) and `CreateMessageDto` currently enforce `maxlength: 8000` on `content`.
   - **Recommended:** Persist `reasoningSteps?: string[]` as an optional field on `Message` (and `MessageDto` / `ChatMessage`) and render the native `<details><summary>` accordion in `message-bubble.html` (or prepend `<details>` cleanly only in the UI/presenter). This keeps `content` pure Markdown within 8000 chars and avoids fighting `breaks: true`.
   - **Alternative (Single `content` String):** If keeping `<details>` embedded inside `Message.content`, raise `maxlength` in `message.schema.ts` and `create-message.dto.ts` (e.g., to `32000`) so multi-step logs + large Markdown tables do not fail Mongoose validation.

---

## Task 4. Implementation Plan & Real-Time Streaming (Pending Directive)
- **Reference Plan:** For the full end-to-end task breakdown covering concurrency-safe event streaming, live thin reasoning indicators, persistence, and final collapsible accordions, refer to [REALTIME_AGENT_REASONING_PLAN.md](./REALTIME_AGENT_REASONING_PLAN.md).
- **Backend (`ObservabilityService` & Streaming Endpoint):** Scope reasoning events per run/turn (safe for concurrent users and `Promise.all` compound queries), translate tool names via the dictionary map, stream typed SSE events over an authenticated `POST` stream, and persist the final cleaned reply + reasoning steps.
- **Frontend (`savvist-frontend`):** Consume the SSE stream via `fetch()` + `ReadableStream` with `Authorization` header and `AbortController`, display a pulsing thin reasoning status line while `status === 'streaming'`, and render the collapsed `<details>` / `<summary>` accordion on completion and history reload.
