# Savvist Chat Assistant

Architecture and implementation status of the AI chat assistant module (`apps/savvist-backend/src/app/modules/chat`).

**Contents**

1. [Overview](#1-overview)
2. [Directory Structure](#2-directory-structure)
3. [Workflow](#3-workflow)
4. [Design Decisions](#4-design-decisions)
5. [Node Reference](#5-node-reference)
6. [Open Points](#6-open-points)

---

## 1. Overview

The assistant is a **LangGraph state machine** inside **NestJS**.

- **Jev (TypeSafe AI)** classifies intent, checks semantic policy, detects follow-ups/wishlist domain/pending payables, resolves confirmations, and matches entity names (`resolveEntityMatch`).
- **Google Gemini** extracts slots, rewrites follow-up queries, writes replies, searches products, and drives an autonomous tool-calling agent lane (`agent-plan` / `agent-tools`).
- **Deterministic code** handles policy, routing, risk, financial analysis (`analysis/` pure functions), and all numbers.
- **MongoDB checkpoints** persist state, and writes need an explicit human confirmation.

It is a daily-money assistant for one user: balances, spending, expenses, wishlist and reminders. Large purchases, loans, investing, and tax or legal advice are out of scope ([4.6](#46-boundaries-and-legal-safety)).

---

## 2. Directory Structure

Most files have a `.spec.ts` sibling, omitted here. Files marked **stub** are empty or placeholders.

```
chat/
|-- chat.module.ts                  # Imports conversations, messages and agent
|-- conversations/                  # Conversation CRUD (controller, service, DTOs, schema)
|-- messages/                       # Message persistence and agent invocation (controller, service, DTOs, schema)
\-- agent/
    |-- agent.module.ts             # Wires graph, classifiers, LLM services, tools, observability
    |-- agent.service.ts            # Entry point: pause detection, compound-query splitting, per-thread queue
    |
    |-- graph/
    |   |-- agent.graph.ts          # StateGraph builder: 5 nodes, edges, checkpointer
    |   |-- agent.state.ts          # State schema (Annotation.Root)
    |   |-- agent.routers.ts        # Conditional routing functions
    |   |-- pending-action.schema.ts# Zod schema for PendingAction and ConflictItem
    |   |-- turn-context.ts         # TurnContext, UserProfile, todayIn(), isValidTimeZone()
    |   |-- studio.ts               # LangGraph Studio dev entrypoint
    |   \-- nodes/
    |       |-- load-context        # Profile, time zone, today, context loading
    |       |-- state-guard         # Reset or preserve state between turns
    |       |-- agent-plan          # Autonomous Gemini planner (bound tools, max 8 steps)
    |       |-- agent-tools         # ToolNode wrapper with repeat & loop guards
    |       \-- respond             # Gemini reply writer (every path ends here)
    |
    |-- intent/                     # Intent taxonomy, types, risk tiers, score-to-result, state-guards, assistant-profile
    |   \-- classifiers/            # jev.client.ts, jev.classifier.ts, jev.questions.ts; keyword.classifier.ts (stub)
    |-- llm/                        # gemini.service, agent-model.service, slot-extractor, query-rewriter, reply-writer, prompts/
    |-- capabilities/               # CapabilityCheckService + rules/ (7 rules)
    |-- analysis/                   # Pure financial math: safe-to-spend, cashflow-projection, burn-rate, price-sanity
    |-- tools/                      # read.tool, write.tool, product-search.service, price-lookup.service,
    |                               # research.tools, proposal.tools, tool-registry, tool-envelope, date-utils, data-tools
    |                               # memory.tool.ts is a stub
    |-- observability/              # Per-turn logging (writes logs.json, gitignored)
    |-- eval/                       # Offline eval cases (cases.jsonl); eval-intents.ts and seed-cases.ts are stubs
    \-- persistence/
        |-- mongo-checkpointer.provider.ts     # MongoDBSaver on Mongoose's native client
        \-- mongoose-user-context.provider.ts  # Loads user profile, timeZone, baseSalary, netIncome
```

---

## 3. Workflow

### 3.1 Key decisions

- **Autonomous agent architecture (`agent-plan` / `agent-tools`).** The assistant operates via a streamlined 5-node LangGraph state machine: `load-context` -> `state-guard` -> `agent-plan` <=> `agent-tools` -> `respond`.
- **Gemini planning & tools.** `agent-plan` uses Gemini with bound tools to dynamically handle user queries, data reads, analyses, and multi-step tasks (up to 8 steps), looping through `agent-tools` as needed before concluding at `respond`.

### 3.2 High-level routing and graph execution

```mermaid
flowchart TD
  Start(["User message"]) --> Load["load-context"]
  Load --> Guard["state-guard"]
  Guard --> Plan["agent-plan<br/>Gemini + bound tools"]
  Plan -->|"tool_calls"| Tools["agent-tools"]
  Tools -->|"continue"| Plan
  Plan -->|"done / agentStop"| Resp["respond"]
  Tools -->|"agentStop"| Resp
  Resp --> End(["Reply to user"])
```

The three loops worth knowing:

- **Correction:** `resolve-confirmation` -> `extract-slots`, so changed values pass the capability check again.
- **New request:** `resolve-confirmation` -> `classify-intent`, when the user ignores the pending question.
- **409 conflict:** `execute-write` -> `prepare-action`, for a second confirmation (replace or swap).

---

## 4. Design Decisions

### 4.1 State definition

The graph state in `agent.state.ts` uses `Annotation.Root`, the recommended style for LangGraph JS.

| Field | Type | Description |
|---|---|---|
| `messages` | `BaseMessage[]` | Conversation history (`messagesStateReducer`) |
| `context` | `TurnContext \| null` | userId, today, timeZone, baseSalary, etc. |
| `shoppingDraft` | `any \| null` | In-progress shopping/bundle draft in the autonomous agent lane |
| `agentSteps` | `number` | Planner step counter in the `agent-plan` / `agent-tools` loop |
| `agentStop` | `string \| null` | Loop stop reason (`max_steps`, `model_error`, `repeat_tool`, `max_web_calls`) |
| `agentLane` | `boolean` | Keeps multi-turn threads inside the autonomous agent lane |

### 4.2 MongoDB Checkpointer

`MongoDBSaver` (`@langchain/langgraph-checkpoint-mongodb`) is configured in `mongo-checkpointer.provider.ts` using Mongoose's native `connection.getClient()`. Checkpoints and writes are persisted across turns to maintain conversational continuity.

### 4.3 Autonomous Agent Tools & Configuration

- **Models:** Configured via `AgentModelService` and `GeminiService` using `AGENT_MODEL` / `GEMINI_MODEL` with thinking level settings.
- **Tool Registry:** `ToolRegistry` registers `ExecutableTool` instances executed with `ToolExecutionContext` returning `ToolEnvelope`.
- **Research & Lookup:** `ResearchTools` (web search/fetch with privacy filters, fx rates, build completeness checks) and `PriceLookupService` support autonomous planning.

---

## 5. Node Reference

The agent graph consists of 5 core nodes implemented under `graph/nodes/`:

### `load-context`
Resolves user profile, time zone, today's date, and base salary/net income via `MongooseUserContextProvider`, storing the result in `state.context`.

### `state-guard`
Resets or preserves state between turns (e.g., maintaining clarification state or scoping conversation context).

### `agent-plan`
Autonomous planning node for the agent lane. Enforces `MAX_AGENT_STEPS = 8`, binds tools via `AgentModelService`, and invokes Gemini to plan data reads, analyses, or writes.

### `agent-tools`
Wraps LangGraph's `ToolNode` to execute tool calls requested by `agent-plan`, enforcing repetition guards and maximum web-call limits (`MAX_WEB_CALLS = 6`).

### `respond`
Final node on every path. Formulates and writes the final conversational reply via `ReplyWriter` and `GeminiService`.

---

## 6. Open Points

- Completing stubs such as `memory.tool.ts` (agent memory) and expanding evaluation cases.
- Further enhancing multi-turn conversation memory and contextual agent awareness.
