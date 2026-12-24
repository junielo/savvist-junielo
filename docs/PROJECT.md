# Savvist — Project Description

A small personal finance tracker for managing funds, daily allowance, recurring expenses and a wishlist, with an AI assistant chat and an audit log of every record. Built as an Nx monorepo containing an Angular frontend and a NestJS backend.

---

## 1. Purpose

Savvist helps one user answer: *how much money do I have, how much can I spend today, and what is coming up?*

- Save money sources once as **account entries** (for example BDO, BPI, GCash), then record each account's **balance every day** as **entry records**.
- Track a **base salary** that feeds the balance shown in the top bar.
- Track **expenses** that repeat every month or apply only to chosen months.
- Track a **wishlist** of purchases ranked by priority, and mark items as bought.
- Chat with an **assistant** about finances, with multiple saved conversations.
- Review a read-only **record log** of everything that changed.
- See a **dashboard** with totals, today's allowance, health and growth gauges, and a trend chart.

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
| Charts | **ApexCharts** via `ng-apexcharts` |
| Fonts and icons | Roboto and Material Symbols Outlined |
| Testing | **Vitest** (Angular's default runner), Material component harnesses |
| Code quality | ESLint with `angular-eslint`, Prettier |
| Dev server | Angular dev server with a proxy forwarding `/api` to the backend port |

### Backend (`apps/savvist-backend`)
| Area | Choice |
|---|---|
| Framework | **NestJS 11** |
| Language | TypeScript 6 (strict mode) |
| Database | **MongoDB** (ODM via **Mongoose**) |
| Architecture | Modular REST API under `/api` |
| Testing | Jest |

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
- **Shell layout route** as parent, five feature routes as children.
- **Component input binding** so route data arrives as signal inputs.
- **Route titles and `data`** feeding the browser tab and top bar heading.

### HTTP and data
- **`HttpClient`** with the fetch backend and functional interceptors (base URL, auth stub, error normalization, retry for reads).
- **Backend API Integration**: Fully implemented NestJS backend REST endpoints backing all frontend services.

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
├── libs/                    # Shared libraries (if any)
└── docs/                    # Architecture, database, and project documentation
```

### Feature-based folder layout (`savvist-frontend/src/app/`)
```
src/app/
  core/        singletons: layout (shell, sidebar, top-bar, dialogs), http (error interceptor),
               models (account-entry, user), services (account-entries, entry-records, user)
  shared/      reusable, domain-free UI: charts (basic-radial-bar), layout (dialog-shell, shared-dialog, aria-select),
               models, pipes (ordinal-pipe)
  features/    chat, dashboard, expenses, wishlist, record-logs, reminders
```

### Rules
- A feature may import from `core` and `shared`, but not from another feature.
- `shared` never imports from `features`.
- Feature-only stores stay in the feature. Only data used by several areas goes in `core`.
- Modern CLI naming: files without the `.component` suffix, classes without `Component`.

## 6. Current status

- **Done:** Nx monorepo setup, Angular 22 frontend feature implementation (`dashboard`, `chat`, `expenses`, `wishlist`, `record-logs`, `reminders`, shell layout, global dialogs, shared primitives, Vitest testing setup), complete NestJS backend implementation (`savvist-backend`) including Mongoose schemas/models, REST API controllers, services, transaction management, and comprehensive Jest unit tests, and comprehensive documentation update for the Reminders module.
- **Next steps:** Production deployment hardening and end-to-end integration testing.
