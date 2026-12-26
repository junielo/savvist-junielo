# Savvist — Project Description

A personal finance tracker for managing funds, daily allowance, recurring expenses, a wishlist, and payable/receivable reminders, with an AI assistant chat and an audit log of every financial change. Built as an Nx monorepo containing an Angular frontend and a NestJS backend.

---

## 1. Purpose

Savvist helps users answer: *how much money do I have, how much can I spend today, and what is coming up?*

- Sign up and sign in securely with **email verification and password reset**.
- Save money sources once as **account entries** (for example BDO, BPI, GCash), then record each account's **balance every day** as **entry records**.
- Track a **base salary** and paydays that feed health, growth, and assistant safe-to-spend calculations.
- Track **expenses** that repeat every month or apply only to chosen months, and mark bills as paid.
- Track a **wishlist** of purchases ranked by priority (optionally grouped into project/bundle contexts), and mark items as bought.
- Track **reminders** for personal payables and receivables with reschedule history, partial payments, and notes.
- Chat with an **AI assistant** about finances and product prices with real-time SSE reasoning steps, human-in-the-loop write approvals, and persistent cross-conversation memory.
- Review a read-only **record log** of everything that changed.
- See a **dashboard** with totals, today's allowance, health and growth gauges, and a 30-day trend chart.

## 2. Modules and screens

| Module | What it does |
|---|---|
| **Shell** | Persistent layout: desktop docked sidebar vs mobile/tablet fixed translucent frosted iOS icon-only bottom navigation bar (`< 1024px`), top bar with page title, base salary trigger, instant theme toggle (`☀/☾`), "+ Add Amounts", and logout. |
| **Dashboard** | Welcome message, three stat cards (Total Fund, Actual Cash, Today's Allowance), two open-arc gauges (Health, Growth), a monthly line chart (instant theme-reactive), and a divider list panel. |
| **Add Amounts dialog** | Adaptive modal (centered on desktop, iOS bottom sheet on mobile `< 640px`): list of saved accounts with balance inputs for selected day, past-date warnings, create/edit form for accounts. |
| **Base Salary dialog** | Salary input plus unemployed checkbox inside adaptive modal / bottom sheet. |
| **Expenses** | Unified single-column list with iOS segmented filter, summary strip, compact month labels, cycle status, edit, and `SharedDialog`-confirmed delete. Mobile bottom sheet for create/edit. |
| **Wishlist** | Unified single-column list with iOS segmented filter, summary strip, circular purchase toggle, inline priority `aria-select`, mark bought/undo, edit, and `SharedDialog`-confirmed delete. Mobile bottom sheet for create/edit. |
| **Chat** | Messages-inspired chat workspace with user/assistant bubbles, markdown tables, reasoning accordions, sessions sidebar/sheet, and mobile composer anchored above bottom tab bar. |
| **Record Logs** | Framed data grid on desktop/tablet, and responsive iOS inset grouped list on mobile (`< 768px`) with type filtering and search. |
| **Reminders** | Two-column board on desktop (Payables & Receivables) and iOS segmented switcher on mobile (`< 1024px`), status filters, history, and 4 adaptive dialogs (Create/Edit, Record Payment, Reschedule, Add Note) using `SharedDialog` for confirmations. |
| **Authentication** | Sign In, Create Account, Forgot Password, Confirm Email, and Reset Password views styled with Savvist × iOS semantic tokens, elevated auth cards, and top-right instant theme toggle. |

## 3. Tech stack

### Frontend (`apps/savvist-frontend`)
| Area | Choice |
|---|---|
| Framework | **Angular 22**, standalone components only |
| Language | TypeScript 6 (strict mode) |
| Runtime and tooling | Node 22+, Angular CLI 22, Nx 24, npm |
| UI components | **Angular Material** (Material 3 theming) and **Angular CDK** |
| Headless accessibility primitives | **Angular Aria** (`@angular/aria`) |
| Styling | **Pure SCSS** (`@use` / `@forward`, semantic CSS custom properties for Light & Dark theme templates). No utility CSS frameworks. |
| Theming & Mobile UI | Extensible **Theme Template** architecture (`light` default, `dark`), zero-flash startup persistence, instantaneous switching across DOM and charts, frosted glass translucency, mobile bottom sheets, icon-only bottom navigation (`< 1024px`), and WCAG AA compliance. |
| Charts & data grid | **ApexCharts** via `ng-apexcharts`, **ApexGrid** (`apex-grid`), **Marked** (chat Markdown) |
| Fonts and icons | Roboto and Material Symbols Outlined |
| Testing | **Vitest** (Angular's default runner), Material component harnesses |
| Code quality | ESLint with `angular-eslint`, Prettier |
| Dev server | Angular dev server with a proxy forwarding `/api` to the backend port |

### Backend (`apps/savvist-backend`)
| Area | Choice |
|---|---|
| Framework | **NestJS 11** |
| Language | TypeScript 6 (strict mode) |
| Database | **MongoDB** (ODM via **Mongoose 9**) |
| AI & Agent stack | **LangChain** (`createAgent` + middleware), **LangGraph** (`@langchain/langgraph-checkpoint-mongodb`), **Google Gemini** (`@langchain/google-genai`, `@langchain/google`), **Jev / TypeSafe AI** (`@langchain/typesafe`), **Zod** |
| Auth & Security | JWT (`@nestjs/jwt`), `bcrypt`, `@nestjs/throttler`, `nodemailer` (email verification & password reset) |
| Architecture | Modular REST + SSE API under `/api` (12 feature modules + `DatabaseModule`) |
| Testing | **Jest 30** |

## 4. Angular features in use

### Core architecture
- **Standalone components, directives and pipes.** No NgModules.
- **Zoneless change detection.** No zone.js. Every view update comes from signals.
- **OnPush by default.** In v22, new components are OnPush and the old Default strategy is named Eager. Eager is not used.
- **`inject()` for dependency injection**, and the **`@Service()` decorator** for services.
- **`injectAsync()`** for lazy-loading rarely used services.
- **Functional guards, interceptors and resolvers.**

### Reactivity and state
- **Signals:** `signal`, `computed`, `linkedSignal`.
- **Signal-based component API:** `input`, `input.required`, `output`, `model`, `viewChild`, `viewChildren`, `contentChild`.
- **`resource`, `rxResource` and `httpResource`** for async reads, with reactive `params`, `status`, `error`, `value` and `reload`.
- **`afterNextRender` and `afterRenderEffect`** for DOM-touching work such as chart creation and chat auto-scroll. `effect` is reserved for true side effects.

### Templates
- **Built-in control flow:** `@if`, `@for` (with `track`), `@switch`, `@empty`, `@let`.
- **`@defer`** with viewport triggers, placeholders and loading blocks.
- **`animate.enter` and `animate.leave`** for list row transitions.
- **Host metadata** in place of `@HostBinding` and `@HostListener`.

### Forms
- **Signal Forms** (`@angular/forms/signals`, stable in v22): `form()` with schemas, built-in and custom validators, cross-field rules, conditional states, and submit helpers.
- **Custom form controls** built on `FormValueControl` and `FormCheckboxControl`: pill dropdown, month-chip multi-select, currency input.

### Routing
- **Lazy routes** with `loadComponent` and `loadChildren`, one chunk per feature.
- **Public auth routes** (`features/auth`) alongside an `authGuard`-protected **Shell layout route** with six feature child routes (`dashboard`, `chat`, `expenses`, `record-logs`, `wishlist`, `reminders`).
- **Component input binding** so route data arrives as signal inputs.
- **Route titles and `data`** feeding the browser tab and top bar heading.

### HTTP and data
- **`HttpClient`** with the fetch backend and functional interceptors (JWT auth token attachment, error normalization, retry for reads) plus `fetch`-based SSE streaming for chat reasoning.
- **Backend API Integration**: Fully implemented NestJS backend REST and SSE endpoints backing all frontend services.

### Platform and i18n
- **Locale setup** for the Philippines with PHP as the default currency.
- Currency and date pipes, plus a custom ordinal-day pipe using `Intl.PluralRules`.
- **CDK layout breakpoints** for the responsive sidebar drawer.

## 5. Architecture and conventions

### Monorepo structure (`Nx 24`)
```
savvist-junielo/
├── apps/
│   ├── savvist-frontend/    # Angular 22 standalone SPA
│   └── savvist-backend/     # NestJS REST API with Mongoose
├── libs/                    # Shared libraries (`libs/models` for shared enums/types like `AccountType`)
└── docs/                    # Architecture, database, chat assistant, and project documentation
```

### Feature-based folder layout (`savvist-frontend/src/app/`)
```
src/app/
  core/        singletons: guards (authGuard), layout (shell, sidebar, top-bar, dialogs),
               http (auth & error interceptors), models, services (account-entries, entry-records, user, theme)
  shared/      reusable, domain-free UI: charts (basic-radial-bar), layout (dialog-shell, shared-dialog, aria-select),
               models, pipes (ordinal-pipe)
  features/    auth, chat, dashboard, expenses, wishlist, record-logs, reminders
```

### Rules
- A feature may import from `core` and `shared`, but not from another feature.
- `shared` never imports from `features`.
- Feature-only stores stay in the feature. Only data used by several areas goes in `core`.
- Modern CLI naming: files without the `.component` suffix, classes without `Component`.

## 6. Current status

- **Done:** Nx monorepo setup; Angular 22 frontend implementation (`auth`, `dashboard`, `chat` with SSE reasoning, `expenses`, `wishlist`, `record-logs`, `reminders`, adaptive shell/theme system, global dialogs, shared primitives, Vitest setup); complete NestJS 11 backend (`auth`, `mail`, `users`, `account-entries`, `entry-records`, `expenses`, `wishlist` + contexts, `reminders`, `agent-memories`, `record-logs`, `daily-metrics`, `dashboard`, and `chat` with LangChain `createAgent` middleware, HITL write approvals, dynamic tool filtering, and background memory consolidation); Jest unit test suites; and synchronized `docs/` (`PROJECT.md`, `DATABASE.md`, `CHAT_ASSISTANT.md`).
- **Next steps:** Production deployment hardening and end-to-end integration testing.
