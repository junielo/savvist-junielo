# Savvist — Architecture Documentation

This document outlines the architectural patterns, structural design, reactivity model, and technical standards used across the Savvist monorepo application.

---

## 1. Architectural Overview

Savvist is built as a modern full-stack personal finance application structured as an **Nx Monorepo**. It features:
- **Frontend (`apps/savvist-frontend`):** Built with **Angular 22**, emphasizing strict modularity, high performance via **Zoneless Change Detection**, and fine-grained reactivity powered by **Angular Signals**.
- **Backend (`apps/savvist-backend`):** Built with **NestJS 11**, providing a structured, modular REST API communicating with MongoDB, JWT-based authentication, transactional email delivery, and a LangChain/LangGraph AI assistant.
- **Shared Libraries (`libs/`):** Workspace-level shared TypeScript domain types (such as `libs/models/account-type.ts`).

Key architectural tenets:
- **Standalone Components Only (Frontend):** Zero use of `NgModule`. Every component, directive, and pipe is standalone and explicitly imports its dependencies.
- **Zoneless Operation (Frontend):** Zone.js is omitted. UI updates are driven deterministically by signal notifications and reactive primitives.
- **Feature-Based Vertical Slicing:** Domain logic is organized into self-contained feature modules, supported by global singletons (`core`) and reusable primitives (`shared`).
- **Strict Layering & Dependency Boundaries:** Clear directional dependencies prevent circular imports and tight coupling.

---

## 2. Directory Structure & Layering

The monorepo workspace is organized as follows:

```
savvist-junielo/
├── apps/
│   ├── savvist-backend/     # NestJS 11 REST API & LangChain/LangGraph AI agent
│   └── savvist-frontend/    # Angular 22 SPA application
├── libs/
│   └── models/              # Shared TypeScript domain models (e.g., account-type.ts)
├── docs/                    # Architecture, chat assistant, database, and project documentation
├── langgraph.json           # LangGraph Studio / CLI configuration
├── nx.json                  # Nx workspace configuration
├── proxy.conf.json          # Dev server proxy forwarding /api requests to the backend
├── tsconfig.base.json       # Base TypeScript compiler configuration
└── package.json             # Root workspace dependencies and scripts
```

---

## 3. Frontend Project Structure (`apps/savvist-frontend`)

The frontend source code is located under `apps/savvist-frontend/src/app/`. Below is the detailed directory and file breakdown with their respective descriptions:

```
apps/savvist-frontend/src/app/
├── app.config.ts            # Application-wide providers (router, HTTP interceptors, session initializer)
├── app.html                 # Root application HTML template
├── app.routes.ts            # Root router configuration defining auth and lazy-loaded feature routes
├── app.scss                 # Root application component styles
├── app.ts                   # Root application component class
├── core/                    # Global singletons and application-wide infrastructure
│   ├── guards/              # Functional route guards
│   │   ├── auth.guard.ts    # Protects authenticated application routes
│   │   └── guest.guard.ts   # Redirects authenticated users away from public auth pages
│   ├── http/                # HTTP interceptors and error models
│   │   ├── api-error.ts     # Standardized API error class/interface
│   │   ├── auth.interceptor.ts  # Attaches JWT Bearer token and handles 401 session expiration
│   │   └── error.interceptor.ts # Normalizes HTTP errors into ApiError instances
│   ├── layout/              # Persistent shell layout components & global dialogs
│   │   ├── dialogs/         # Core application dialogs
│   │   │   ├── add-entry-dialog/      # Dialog for adding account balances / entries
│   │   │   ├── create-entry-dialog/   # Dialog for creating/editing account entries
│   │   │   └── user-profile-dialog/   # Dialog for managing user salary / profile settings
│   │   ├── shell/           # Main container layout (responsive navigation + top-bar + router outlet)
│   │   └── top-bar/         # Header bar with base salary display/edit, theme toggle, and global actions
│   ├── models/              # Global models and data types
│   │   ├── account-entry.ts # Account entry definitions
│   │   ├── auth.ts          # Authentication request/response models
│   │   ├── entry-types.ts   # Entry type enums and definitions
│   │   └── user.ts          # User profile model
│   └── services/            # Global singleton services
│       ├── account-entries.service.ts # Account entries HTTP service
│       ├── auth.service.ts            # JWT authentication, session state, and auth flows
│       ├── entry-records.service.ts   # Entry records HTTP service
│       ├── theme.service.ts           # Light/dark theme state, data-theme attribute, and persistence
│       └── user.service.ts            # User profile HTTP service
├── features/                # Vertical feature modules encapsulating domain logic
│   ├── auth/                # Public authentication and account recovery flows
│   │   ├── auth.routes.ts   # Auth feature routing (login, register, forgot/reset password, confirm email)
│   │   └── pages/           # Auth page views
│   │       ├── confirm-email-page/
│   │       ├── forgot-password-page/
│   │       ├── login-page/
│   │       ├── register-page/
│   │       └── reset-password-page/
│   ├── chat/                # AI assistant chat interface feature (see docs/CHAT_ASSISTANT.md)
│   │   ├── chat.routes.ts   # Chat feature routing module
│   │   ├── components/      # Chat UI components
│   │   │   ├── message-bubble/   # Markdown-aware message bubble component
│   │   │   ├── message-composer/ # Message input and send composer
│   │   │   ├── message-thread/   # Scrollable thread container
│   │   │   └── sessions-panel/   # Conversation list sidebar panel
│   │   ├── models/          # Chat TypeScript models
│   │   │   ├── chat-message.ts
│   │   │   └── chat-session.ts
│   │   ├── services/        # Chat HTTP services
│   │   │   ├── conversations.service.ts
│   │   │   └── messages.service.ts
│   │   └── pages/           # Chat page views (chat-page)
│   ├── dashboard/           # Financial metrics, gauges, line charts, and overview
│   │   ├── dashboard.routes.ts # Dashboard feature routing
│   │   ├── components/      # Dashboard-specific widgets
│   │   │   ├── apex-gauge-label/     # Custom gauge label component
│   │   │   ├── apex-line-chart/      # ApexCharts trend line chart component
│   │   │   ├── apex-table-data/      # Financial data table summary widget
│   │   │   └── card-computed-amount/ # Computed amount stat card component
│   │   ├── services/        # Dashboard services
│   │   │   └── dashboard.service.ts # Dashboard HTTP and metrics service
│   │   └── pages/           # Dashboard page views (dashboard-page)
│   ├── expenses/            # Recurring and monthly expense management
│   │   ├── expenses.routes.ts # Expenses feature routing
│   │   ├── components/      # Expense list item widgets
│   │   │   └── expense-list-item/
│   │   ├── dialogs/         # Expense creation/editing dialogs
│   │   │   └── expense-dialog/
│   │   ├── models/          # Expense-specific TypeScript models and interfaces
│   │   │   ├── expense-list-tem.ts
│   │   │   └── expense.model.ts
│   │   ├── services/        # Expense HTTP service
│   │   │   └── expense.service.ts
│   │   └── pages/           # Expenses page views (expenses-page)
│   ├── record-logs/         # Read-only audit log of financial events
│   │   ├── record-logs.routes.ts # Record logs feature routing
│   │   ├── models/          # Record log models
│   │   │   └── record-log-list-item-model.ts
│   │   ├── services/        # Record log HTTP service
│   │   │   └── record-log.service.ts
│   │   └── pages/           # Record logs page views (record-logs-page)
│   ├── reminders/           # Payables and receivables tracking with schedules, payments, and notes
│   │   ├── reminders.routes.ts # Reminders feature routing
│   │   ├── components/      # Reminder display widgets
│   │   │   └── reminder-card/
│   │   ├── dialogs/         # Reminder management dialogs
│   │   │   ├── reminder-dialog/
│   │   │   ├── reminder-note-dialog/
│   │   │   ├── reminder-payment-dialog/
│   │   │   └── reminder-reschedule-dialog/
│   │   ├── models/          # Reminder data models
│   │   │   └── reminder.model.ts
│   │   ├── services/        # Reminders HTTP service
│   │   │   └── reminders.service.ts
│   │   └── pages/           # Reminders page views (reminders-page)
│   └── wishlist/            # Priority-ranked wishlist purchases
│       ├── wishlist.routes.ts # Wishlist feature routing
│       ├── components/      # Wishlist item display widgets
│       │   └── wishlist-list-item/
│       ├── dialogs/         # Wishlist management dialogs
│       │   └── wishlist-dialog/
│       ├── models/          # Wishlist data types and interfaces
│       │   ├── wishlist-list-item.ts
│       │   └── wishlist-type.ts
│       ├── services/        # Wishlist HTTP service
│       │   └── wishlist.service.ts
│       └── pages/           # Wishlist page views (wishlist-page)
└── shared/                  # Domain-free, reusable UI primitives and utilities
    ├── charts/              # Generic chart wrappers
    │   └── basic-radial-bar/# Radial bar progress chart component
    ├── layout/              # Reusable layout primitives
    │   ├── aria-select/     # Accessible custom select dropdown (@angular/aria + CDK overlay)
    │   ├── dialog-shell/    # Reusable modal dialog shell wrapper
    │   └── shared-dialog/   # Reusable confirmation, alert, warning, error dialog component
    ├── models/              # Shared types and utility interfaces
    │   └── aria-select-option.ts
    ├── pipes/               # Custom formatting pipes
    │   ├── markdown.pipe.ts # Pipe for rendering Markdown to sanitized HTML
    │   └── ordinal-pipe.ts  # Pipe for formatting ordinal days (e.g., 21st)
    └── utils/               # Shared pure utility functions
        └── markdown.util.ts # Markdown parsing/rendering utilities
```

### Frontend Dependency Rules
1. **Features** may import from `core` and `shared`, but **never** from another feature.
2. **Shared** is domain-free and must **never** import from `features` or `core`.
3. **Core** houses singletons and infrastructure used across features.

---

## 4. Backend Project Structure (`apps/savvist-backend`)

The backend source code is located under `apps/savvist-backend/src/`. Below is the detailed directory and file breakdown with their respective descriptions:

```
apps/savvist-backend/src/
├── main.ts                  # NestJS bootstrap, global prefix ('api'), ValidationPipe, HttpExceptionFilter, Nx ready-signal
├── assets/                  # Static assets storage directory
└── app/                     # Root application module and core REST domain modules
    ├── app.controller.ts    # Root application controller handling base health / API root endpoint
    ├── app.module.ts        # Root NestJS module (`AppModule`) importing Config, Database, Throttler, and domain modules
    ├── app.service.ts       # Root application service
    ├── common/              # Common decorators, guards, filters, pipes, and validators
    │   ├── current-user/    # Current user decorator and authentication guard
    │   │   ├── current-user.decorator.ts # Extracts authenticated user from request
    │   │   └── current-user.guard.ts     # Validates JWT / user context on protected routes
    │   ├── decorators/      # Route metadata decorators
    │   │   └── public.decorator.ts       # Marks routes as publicly accessible (bypasses auth guard)
    │   ├── filters/         # HTTP exception and error filters
    │   │   └── http-exception.filter.ts  # Global HTTP exception normalization filter
    │   ├── pipes/           # Validation and utility pipes
    │   │   └── parse-object-id.pipe.ts   # MongoDB ObjectId validation pipe
    │   └── validators/      # Custom class-validator constraints
    │       └── match.validator.ts        # Cross-field equality validator (e.g., password confirmation)
    ├── config/              # Configuration schemas and environment validation
    │   ├── configuration.ts # Application configuration factory
    │   └── env.validation.ts# Environment variables validation schema
    ├── database/            # Database configuration and transaction management services
    │   ├── database.module.ts     # Mongoose database configuration and connection module
    │   └── transaction.service.ts # Transaction management service for multi-document sessions
    └── modules/             # Domain feature modules
        ├── account-entries/ # Account entries management
        │   ├── account-entries.controller.ts
        │   ├── account-entries.module.ts
        │   ├── account-entries.service.ts
        │   ├── dto/         # create, find, update DTOs
        │   ├── entities/    # account-entry.entity.ts
        │   └── schemas/     # account-entry.schema.ts
        ├── agent-memories/  # Persistent per-user AI agent memories (explicit & inferred with eviction/limits)
        │   ├── agent-memories.controller.ts
        │   ├── agent-memories.module.ts
        │   ├── agent-memories.service.ts
        │   └── schemas/     # agent-memory.schema.ts
        ├── auth/            # JWT authentication, registration, email verification, and password reset
        │   ├── auth.controller.ts
        │   ├── auth.module.ts
        │   ├── auth.service.ts
        │   └── dto/         # register, login, confirm-email, resend-verification, forgot-password, reset-password
        ├── chat/            # AI assistant chat interface backend module (see docs/CHAT_ASSISTANT.md)
        │   ├── chat.module.ts # NestJS module registering conversations, messages, and agent
        │   ├── agent/       # LangChain `createAgent` loop, middleware pipeline, memory, and tools
        │   │   ├── agent.module.ts
        │   │   ├── agent.service.ts
        │   │   ├── analysis/     # Pure financial analysis (burn-rate, cashflow-projection, basket affordability, expense-calendar, spending-pattern)
        │   │   ├── capabilities/ # CapabilityCheckService & deterministic/semantic policy rules
        │   │   ├── eval/         # Intent & agent evaluation cases and runner
        │   │   ├── graph/        # `buildAgent` (`createAgent`), `studio.ts`, and `turn-context.ts`
        │   │   ├── intent/       # Intent taxonomy, types, and JevClient classifier/questions
        │   │   ├── llm/          # AgentModelService, confirmation-reply utils, and system prompt builder
        │   │   ├── memory/       # MemoryConsolidationService for extracting/consolidating user memories
        │   │   ├── middleware/   # Agent middleware (observability, response-cleaner, turn-context, tool-groups, write-approval, write-policy, repeat-guard)
        │   │   ├── observability/# ObservabilityModule, per-turn logging, and tool-name translation
        │   │   ├── persistence/  # MongoDB checkpointer and MongooseUserContextProvider
        │   │   ├── tools/        # Helper & wrapped domain tools, product search, price lookup, and tool envelopes
        │   │   └── utils/        # Message text and response cleaning utilities
        │   ├── conversations/ # Conversation CRUD controller, service, DTOs, and schema
        │   └── messages/      # Message CRUD controller, service, DTOs, and schema
        ├── daily-metrics/   # Daily financial metrics calculations and tracking
        │   ├── calculations/ # Pure metric formulas (actual-cash, total-fund, health, growth, todays-allowance)
        │   ├── dto/         # compute-daily-metric.dto.ts
        │   ├── entities/    # daily-metric.entity.ts
        │   ├── schemas/     # daily-metric.schema.ts
        │   ├── daily-metrics.controller.ts
        │   ├── daily-metrics.module.ts
        │   └── daily-metrics.service.ts
        ├── dashboard/       # Dashboard metrics and summary aggregation
        │   ├── dashboard.controller.ts
        │   ├── dashboard.module.ts
        │   └── dashboard.service.ts
        ├── entry-records/   # Entry records management (balance snapshots & updates)
        │   ├── entry-records.controller.ts
        │   ├── entry-records.module.ts
        │   ├── entry-records.service.ts
        │   ├── dto/         # delete-balance, find-entry-records, update-balance
        │   ├── entities/    # entry-record.entity.ts
        │   └── schemas/     # entry-record.schema.ts
        ├── expenses/        # Recurring and monthly expense tracking
        │   ├── expenses.controller.ts
        │   ├── expenses.module.ts
        │   ├── expenses.service.ts
        │   ├── dto/         # create-expense, update-expense
        │   ├── entities/    # expense.entity.ts
        │   └── schemas/     # expense.schema.ts
        ├── mail/            # Transactional email delivery via Nodemailer
        │   ├── mail.module.ts
        │   └── mail.service.ts
        ├── record-logs/     # Financial event and action audit logging
        │   ├── record-logs.controller.ts
        │   ├── record-logs.module.ts
        │   ├── record-logs.service.ts
        │   └── schemas/     # record-log.schema.ts
        ├── reminders/       # Payables and receivables tracking with scheduled dates, partial payments, and notes
        │   ├── reminders.controller.ts
        │   ├── reminders.module.ts
        │   ├── reminders.service.ts
        │   ├── dto/         # create, update, status, reschedule, partial-payment, note, filter
        │   └── schemas/     # reminder.schema.ts
        ├── users/           # User profile and management module
        │   ├── users.controller.ts
        │   ├── users.module.ts
        │   ├── users.service.ts
        │   ├── dto/         # update-user.dto.ts
        │   └── schemas/     # user.schema.ts
        └── wishlist/        # Priority-ranked wishlist purchases and contexts
            ├── wishlist.controller.ts
            ├── wishlist.module.ts
            ├── wishlist.service.ts
            ├── wishlist-query.ts
            ├── dto/         # create, batch create, context create, update, update-type
            ├── entities/    # wishlist.entity.ts
            └── schemas/     # wishlist.schema.ts, wishlist-context.schema.ts
```

### NestJS Backend Architectural Standards
1. **Module-Based Encapsulation:** Each domain feature is organized into dedicated NestJS modules containing controllers, services, DTOs, and Mongoose schema models.
2. **Controller Layer & Global Pipeline:** Controllers handle HTTP routing and response serialization, backed by a global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`), global `HttpExceptionFilter`, `ThrottlerModule` rate limiting, and `CurrentUserGuard` (with `@Public()` opt-out for public auth endpoints).
3. **Service Layer:** Encapsulates business logic, database queries (MongoDB/Mongoose), multi-document transactions (`TransactionService`), and domain calculations (e.g., computed totals, allowance, fund tracking, and AI agent middleware/tools).
4. **Data Models / Schemas:** Mongoose schemas defining collection documents corresponding to the database architecture (`users`, `accountEntries`, `entryRecords`, `expenses`, `wishlistItems`, `wishlistContexts`, `reminders`, `agentMemories`, `recordLogs`, `dailyMetrics`, `conversations`, `messages`), plus LangGraph-managed `checkpoints` and `checkpoint_writes`.

---

## 5. Reactivity, State Management & Theming (Frontend)

Savvist leverages Angular 22's modern reactive primitives for state management and UI synchronization:

- **Signals (`signal`, `computed`, `linkedSignal`):** Used for synchronous local and global state. `linkedSignal` handles derived state that requires mutable overrides (such as editable balance entries in `create-entry-dialog`). `toSignal` bridges RxJS streams like CDK `BreakpointObserver`.
- **Signal-Based Component API:** Components use `input`, `input.required`, `output`, `model`, `viewChild`, and `contentChild` in place of legacy decorators (`@Input`, `@Output`, `@ViewChild`).
- **Asynchronous Resources (`httpResource`, `resource`):** Used across core and feature services (`account-entries`, `user`, `dashboard`, `expenses`, `wishlist`, `reminders`, `record-logs`, `conversations`) for reactive data fetching, loading states, and reloads.
- **Side Effects Control:**
  - `effect()` is reserved for true side effects (e.g., syncing with storage or reactive triggers).
  - `afterNextRender` and `afterRenderEffect` manage DOM-touching operations such as initializing ApexCharts, scrolling active listbox items into view, or auto-scrolling chat threads.
- **Theming (`ThemeService`):** Manages light and dark theme templates via a readonly signal, applying `data-theme` and `color-scheme` on `document.documentElement` with `localStorage` persistence (`savvist_theme`) and CSS custom properties for instantaneous switching.

---

## 6. Routing & Navigation

Routing is configured in `app.routes.ts` using lazy loading and functional route guards:

- **Public Auth Routes:** Top-level routes loaded from `features/auth/auth.routes.ts` (`/login`, `/register`, `/forgot-password` guarded by `guestGuard`, plus `/confirm-email` and `/reset-password`).
- **Protected Parent Shell Route:** The authenticated `''` route is guarded by `authGuard` and loads the persistent `Shell` component, which renders responsive navigation (desktop sidebar / mobile navigation bar via `BreakpointObserver`), the `TopBar`, and a `<router-outlet>`.
- **Lazy Feature Routes:** Feature modules are loaded asynchronously via `loadChildren` under `Shell`:
  - `/dashboard` → `dashboard.routes.ts` (default redirect)
  - `/chat` → `chat.routes.ts`
  - `/expenses` → `expenses.routes.ts`
  - `/reminders` → `reminders.routes.ts`
  - `/wishlist` → `wishlist.routes.ts`
  - `/record-logs` → `record-logs.routes.ts`

---

## 7. Forms & Validation

- **Reactive Forms (`@angular/forms`):** Structured forms (authentication pages and creation/editing dialogs for entries, profile, expenses, wishlist, and reminders) use typed `FormGroup`, `FormControl`, built-in `Validators`, and custom cross-field validators.
- **Template-Driven Forms (`FormsModule`):** Used for lightweight inline inputs such as chat composers, session search/rename fields, and filter controls.
- **Accessible Custom Controls:** Custom selection components (e.g., `AriaSelect`) are built on `@angular/aria` (`Combobox`, `Listbox`, `Option`), `@angular/cdk/overlay`, and Angular Signal `model()` two-way binding.

---

## 8. Data Layer & Backend Integration

- **Injectable HTTP Services:** Data operations live in singleton services under `core/services/` and feature-scoped `features/*/services/`, pairing `httpResource` for reactive reads with `HttpClient` for mutations.
- **NestJS REST API Backend:** Backed by NestJS (`savvist-backend`), providing modular controllers and services for authentication, users, account entries, entry records, expenses, wishlist items, reminders, record logs, daily metrics, the dashboard, mail, agent memories, and chat conversations/messages.
- **HTTP Client & Interceptors:** Configured in `app.config.ts` via `provideHttpClient(withInterceptors([authInterceptor, errorInterceptor]))` to attach JWT Bearer tokens to `/api/` requests, handle `401` session expiration, and normalize errors into `ApiError`. `provideAppInitializer` restores the active user session on startup when a stored token is present. During development, API requests under `/api` are proxied via `proxy.conf.json` to the NestJS backend.

---

## 9. Testing & Quality Assurance

- **Frontend Testing:** **Vitest** configured via `@angular/build:unit-test` in `apps/savvist-frontend/project.json`, running component and service tests in zoneless mode.
- **Backend Testing:** **Jest** configured for NestJS unit and e2e testing.
- **Code Quality:** Enforced via `angular-eslint`, `typescript-eslint`, TypeScript strict compiler options, and Prettier formatting rules.
- **Bundle Budgets:** Defined in `apps/savvist-frontend/project.json` under the `production` build configuration to monitor frontend bundle and component style sizes.
