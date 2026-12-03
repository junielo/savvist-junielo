# Savvist — Project Context for Gemini

Savvist is a personal finance app in an Nx monorepo: an Angular frontend (`apps/savvist-frontend`, Nx project `savvist-frontend`) and a NestJS backend (`apps/savvist-backend`, Nx project `savvist-backend`) using MongoDB through Mongoose.

## Operational Guidelines
- Do not add a summary to the final response or last message to conserve tokens unless explicitly asked.

## Frontend Testing & Reactive Effects Standards
- When introducing new service calls or reactive `effect()` / `toSignal` hooks that execute on component initialization, ensure all required service mocks are proactively stubbed in corresponding unit tests (`*.spec.ts`) before component creation to prevent initialization failures.

## Shared Dialog Standard
- Whenever implementing dialogs, alerts, confirmations, warnings, or error modals in the frontend (`apps/savvist-frontend`), ALWAYS use the pre-built `SharedDialog` component located at `apps/savvist-frontend/src/app/shared/layout/shared-dialog/shared-dialog.ts` (selector `app-shared-dialog`) rather than creating ad-hoc custom dialog components. It supports types (`Confirmation`, `Alert`, `Warning`, `Error`), automatic icon selection, titles, messages, and function callbacks.
