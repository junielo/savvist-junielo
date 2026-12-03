# Multi-Agent Implementation Plan: Authentication, Registration, Email Confirmation & Password Reset

This plan is structured for concurrent Backend and Frontend implementation with disjoint write scopes, aligned with the existing Savvist Nx monorepo (`apps/savvist-backend` and `apps/savvist-frontend`).

> **Key Architectural Note:** The codebase already has a `User` schema (`displayName`, `email`, `passwordHash`), `UsersService`, `UsersController`, and `CurrentUserGuard` wired across 9 backend feature modules. Rather than building an isolated auth island, this plan upgrades `CurrentUserGuard` and `UsersController` to enforce JWT authentication across all existing endpoints while keeping existing module DI and `*.controller.spec.ts` guard overrides intact.

---

## Codebase Gaps & Breaking Changes Discovered During Audit

Before implementation begins, both tracks must account for these concrete behaviors found in the current codebase:

| Area | Current Behavior in Repo | Impact / Required Action |
|---|---|---|
| **`CurrentUserGuard` DI & `dashboard.controller.spec.ts`** | `CurrentUserGuard` currently has `@Optional() usersService?: UsersService`. `DashboardController` uses `@UseGuards(CurrentUserGuard)`, and `dashboard.controller.spec.ts` does **not** call `.overrideGuard(CurrentUserGuard)` (unlike the other controller specs). Also `daily-metrics.controller.ts` has no `daily-metrics.controller.spec.ts`. | Adding non-optional `JwtService` / `Reflector` / `UsersService` to `CurrentUserGuard` will cause `dashboard.controller.spec.ts` to fail DI compilation unless `.overrideGuard(CurrentUserGuard).useValue({ canActivate: () => true })` is added to `dashboard.controller.spec.ts`. |
| **Backend Seeders ("John Doe" & `WishlistSeederService`)** | `UsersService.onModuleInit()` seeds `"John Doe"`, and `WishlistSeederService.onModuleInit()` calls `usersService.findCurrent()` to seed 11 purchased wishlist items. `users.service.spec.ts` tests `updateCurrent()`. | **Confirmed:** Remove all backend seeders (`UsersService.onModuleInit()`, `findCurrent()`, `updateCurrent()`, `WishlistSeederService` and its spec). Update `WishlistModule` and `users.service.spec.ts`. |
| **`UsersService.findById` throws `404`** | `UsersService.findById()` throws `NotFoundException` (`404`) when missing. | `CurrentUserGuard` must return `UnauthorizedException` (`401`)—not `404`—when a JWT's `sub` user no longer exists. Add `findByIdOrNull(id)` in `UsersService` for guard lookups. |
| **Mongoose `select: false` still leaks on `.save()` / explicit `+` select** | `select: false` only omits fields on default queries; `userModel.create()` / `.save()` and `+passwordHash` queries keep secret fields on the returned in-memory document. | Add an explicit `toSanitizedUser(user)` mapper in `UsersService`/`AuthService` (stripping `passwordHash`, `emailVerificationTokenHash`, `emailVerificationExpires`, `emailVerificationLastSentAt`, `passwordResetTokenHash`, `passwordResetExpires`, `passwordResetLastSentAt`) and use it on all `/api/auth/*` and `/api/user` responses. |
| **`ApiErrorBody` missing `code` field** | `apps/savvist-frontend/src/app/core/http/api-error.ts` defines `ApiErrorBody` without `code?: string`. | Add `code?: string` to `ApiErrorBody` and `get code()` to `ApiError`. (`HttpExceptionFilter` already spreads `...body`, so backend `{ message, code }` passes through automatically.) |
| **Interceptor Pipeline Order (`authInterceptor` + `errorInterceptor`)** | `withInterceptors([authInterceptor, errorInterceptor])` means `errorInterceptor` wraps the inner `next()` call and converts `HttpErrorResponse` into `ApiError` **before** `authInterceptor`'s `catchError` sees it. | In `authInterceptor`, extract HTTP status across **both** `ApiError` and `HttpErrorResponse` (`err instanceof ApiError ? err.status : err instanceof HttpErrorResponse ? err.status : null`). Guard against simultaneous `401` logout/redirect stampedes from multiple `httpResource` calls. |
| **Eager `httpResource` calls while logged out** | `UserService` (`core/services/user.service.ts`) and 6 feature services (`AccountEntriesService`, `DashboardService`, `ConversationsService`, `ExpenseService`, `RecordLogService`, `WishlistService`) use `httpResource(() => '/api/...')` unconditionally. `TopBar` / `Shell` inject `UserService` (`@Service()`, root-scoped). | Gate `httpResource` request factories on `authService.isAuthenticated()` (e.g. `() => (this.authService.isAuthenticated() ? '/api/user' : undefined)`). Returning `undefined` prevents unauthenticated `401` requests on `/login` and automatically loads/clears resources when auth state changes. |
| **Global `styles.scss` `overflow: hidden` clips auth pages** | `apps/savvist-frontend/src/styles.scss` sets `html, body { height: 100%; overflow: hidden; }` and `body { background-color: black; }`. Auth pages live **outside** `Shell`. | Auth pages must wrap content in a full-height scrollable container (`height: 100%; overflow-y: auto;`) with an explicit Material surface background so tall forms like `/register` remain scrollable on smaller viewports. |
| **`shell.spec.ts` has no service mocks** | `Shell` renders `TopBar`, which injects `UserService` (and will inject `AuthService`). `shell.spec.ts` currently only imports `Shell` with no stubs. | Update `shell.spec.ts` and `top-bar.spec.ts` to stub `AuthService` (and `UserService` in `shell.spec.ts`) before component creation per `GEMINI.md`. |
| **`configuration.ts` vs `env.validation.ts` port mismatch & `.env.example`** | `env.validation.ts` validates `PORT`, while `configuration.ts` reads `API_PORT`. `.env.example` does not list any JWT/APP_URL/SMTP variables. | Align `configuration.ts` (`PORT`), add `auth` & `mail` config sections, and update `.env.example`. |

---

## Confirmed Decisions & Implementation Defaults

### Confirmed Decisions
1. **Remove all backend seeders:** Remove `UsersService.onModuleInit()` ("John Doe"), `findCurrent()`, `updateCurrent()`, and `WishlistSeederService` (`apps/savvist-backend/src/app/modules/wishlist/seed/`). Clean databases start empty and require registration.
2. **Email as sole login identifier (no separate `username`):** Users register and log in using their **email address** (`email`, normalized lowercase) + password. No separate `username` field is collected or stored.
3. **No security questions & no field-level encryption in this scope:** Drop `securityQuestion` / `securityAnswer` and defer any client/field encryption out of this milestone. (For tester privacy in production/staging, set `LANGSMITH_TRACING=false` and avoid logging chat prompts or financial payloads.)
4. **Email-link password reset:** `POST /api/auth/forgot-password` sends a time-limited reset link (`${APP_URL}/reset-password?token=...`) to the user's email via `MailService` (Brevo SMTP in deployed/live testing, NestJS `Logger` fallback when `SMTP_HOST` is omitted), and `POST /api/auth/reset-password` verifies the token and sets the new password.
5. **Immutable `email`:** `email` cannot be modified once the profile is created (`UpdateUserDto` and `UserProfileDialog` only edit `displayName`, `baseSalary`, `salaryDay1`, `salaryDay2`, `isUnemployed`).
6. **Environment secrets:** Developer will configure `JWT_SECRET` (min 32 chars), `APP_URL`, and Brevo `SMTP_*` values in `.env`.

### Default Implementation Choices (Override Only If Needed)
- **Post-confirmation UX:** `POST /api/auth/confirm-email` activates the account and displays a link to `/login` (rather than auto-logging in).
- **Session storage & startup validation:** Store JWT (`7d`) in `localStorage` (`savvist_access_token`), validate cached tokens on boot via `provideAppInitializer` -> `GET /api/auth/me`, and revoke older JWTs automatically on password reset (`tokenVersion++`).
- **New user onboarding & form style:** Newly registered users start with `isUnemployed: true`, `baseSalary: 0`, `currency: 'PHP'`, `locale: 'en-PH'`, `timeZone: 'Asia/Manila'` and land on `/dashboard` (where `TopBar` shows `"Update Salary"`). Auth forms use **Reactive Forms** (`FormGroup`/`FormControl`) matching `UserProfileDialog` and `ExpenseDialog`.
- **Rate limiting:** Throttle `POST /api/auth/*` at 10 req/min per IP (`@nestjs/throttler`), with a 60-second cooldown per user on `resend-verification` and `forgot-password`.

---

## Phase 0: Shared Prerequisites & Dependencies (Completed)

### Dependencies to Install
- **Runtime**: `@nestjs/jwt`, `nodemailer`, `@nestjs/throttler`
  - Already in `package.json`: `bcrypt`, `class-validator`, `class-transformer`, `@nestjs/config`
- **Dev**: `@types/bcrypt`, `@types/nodemailer`

### Environment Configuration (`apps/savvist-backend` & Root)
- Modify `apps/savvist-backend/src/app/config/env.validation.ts`:
  - `JWT_SECRET`: `@IsString() @IsNotEmpty() @MinLength(32)` (required).
  - `JWT_EXPIRES_IN`: `@IsOptional() @IsString() @IsNotEmpty()` (default `'7d'`).
  - `APP_URL`: `@IsOptional() @IsString() @IsNotEmpty()` (default `'http://localhost:4200'` — base URL used to build `${APP_URL}/confirm-email?token=...` and `${APP_URL}/reset-password?token=...`).
  - `EMAIL_VERIFICATION_TTL_HOURS`: `@IsOptional() @IsInt() @Min(1) @Max(168)` (default `24`).
  - `PASSWORD_RESET_TTL_MINUTES`: `@IsOptional() @IsInt() @Min(5) @Max(1440)` (default `60`).
  - Optional SMTP config:
    - `SMTP_HOST`: `@IsOptional() @IsString() @IsNotEmpty()`
    - `SMTP_PORT`: `@IsOptional() @IsInt() @Min(1) @Max(65535)` *(handle empty strings via `@Transform` before `enableImplicitConversion` so `SMTP_PORT=` does not coerce to `0` and fail `@Min(1)`)*
    - `SMTP_SECURE`: `@IsOptional() @IsBoolean()` (default `false`; `true` for port `465`)
    - `SMTP_USER`: `@IsOptional() @IsString()`
    - `SMTP_PASS`: `@IsOptional() @IsString()`
    - `SMTP_FROM`: `@IsOptional() @IsString()` (default `'Savvist <no-reply@savvist.local>'`)
- Modify `apps/savvist-backend/src/app/config/configuration.ts`:
  - Fix `port` to read `PORT` (`process.env['PORT'] ?? '3000'`).
  - Add `auth` (`jwtSecret`, `jwtExpiresIn`, `appUrl`, `emailVerificationTtlHours`, `passwordResetTtlMinutes`) and `mail` (`host`, `port`, `secure`, `user`, `pass`, `from`) blocks.
- Update `.env.example`:
  - Document `JWT_SECRET`, `JWT_EXPIRES_IN`, `APP_URL`, `EMAIL_VERIFICATION_TTL_HOURS`, `PASSWORD_RESET_TTL_MINUTES`, and optional `SMTP_*` keys (including commented Brevo defaults).

### Recommended Free SMTP Provider (No Credit Card Required): Brevo
For sending real verification and password reset emails without a credit card (and without needing a custom domain initially), use **Brevo**'s free SMTP relay (300 emails/day):
```env
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<Brevo SMTP login from SMTP & API settings>
SMTP_PASS=<Generated Brevo SMTP key (not your Brevo login password)>
SMTP_FROM="Savvist <your-verified-sender@example.com>"
```
- **Sender verification required:** The `SMTP_FROM` address **must** be verified in Brevo (**Senders, Domains & Dedicated IPs** -> **Senders** or **Domains**), otherwise Brevo rejects the send.
- **Deliverability note:** Single-sender verification (e.g., a `@gmail.com` address) works for dev/early testing, though DMARC alignment rules may route some emails to Spam. Adding a custom domain (SPF/DKIM/DMARC) is recommended for production, or switching `SMTP_*` to **Resend** once a domain is attached.
- **Local dev / CI fallback:** Leave `SMTP_HOST` unset so `MailService` logs the clickable verification and reset URLs to the NestJS console.

---

## Phase 1: Backend Auth, Schema, Mail & Guard Upgrade (Completed)

### Agent 1 (Backend Track)
**Goal**: Remove all backend seeders, extend `User` schema, implement `MailModule` and `AuthModule` (register, login, email confirmation, resend verification, email-link password reset, `/me`), and upgrade `CurrentUserGuard` + `UsersController` to enforce JWT authentication across all user-scoped endpoints.

#### Tasks & Exact File Paths:

1. **Remove Seeders & Update User Schema / `UsersService` / `UsersController`**:
   - **Remove Seeders**:
     - Remove `OnModuleInit` / `onModuleInit()` ("John Doe" seeding), `findCurrent()`, and `updateCurrent()` from `apps/savvist-backend/src/app/modules/users/users.service.ts`.
     - Delete `apps/savvist-backend/src/app/modules/wishlist/seed/wishlist-seeder.service.ts` and `wishlist-seeder.service.spec.ts` (and remove `WishlistSeederService` from `apps/savvist-backend/src/app/modules/wishlist/wishlist.module.ts`).
   - Modify `apps/savvist-backend/src/app/modules/users/schemas/user.schema.ts`:
     - Keep existing `displayName`, `email` (`trim: true, lowercase: true`, sparse unique index), `passwordHash` (`select: false`), `baseSalary`, `salaryDay1`, `salaryDay2`, `isUnemployed`, `currency`, `locale`, `timeZone`.
     - Add fields:
       - `isEmailVerified: boolean` (`default: false`)
       - `emailVerificationTokenHash?: string` (`select: false`) — SHA-256 hex digest of raw token; never store plaintext.
       - `emailVerificationExpires?: Date` (`select: false`)
       - `emailVerificationLastSentAt?: Date` (`select: false`) — enforces resend cooldown.
       - `passwordResetTokenHash?: string` (`select: false`) — SHA-256 hex digest of raw password-reset token.
       - `passwordResetExpires?: Date` (`select: false`)
       - `passwordResetLastSentAt?: Date` (`select: false`) — enforces reset-email cooldown.
       - `tokenVersion: number` (`default: 0`) — embedded in JWT; incremented on password reset to invalidate prior tokens.
   - Update `apps/savvist-backend/src/app/modules/users/users.service.ts`:
     - Add `toSanitizedUser(user: UserDocument)` mapper stripping all secret/internal fields (`passwordHash`, `emailVerificationTokenHash`, `emailVerificationExpires`, `emailVerificationLastSentAt`, `passwordResetTokenHash`, `passwordResetExpires`, `passwordResetLastSentAt`).
     - Add `findByIdOrNull(id: Types.ObjectId): Promise<UserDocument | null>` (used by `CurrentUserGuard` so missing users yield `401 Unauthorized` instead of `404 NotFoundException`).
     - Add auth lookup helpers:
       - `findByEmailWithSecrets(email: string)` (matches normalized `email`, selecting `+passwordHash +emailVerificationLastSentAt +passwordResetLastSentAt`)
       - `findByVerificationTokenHash(tokenHash: string)` (selecting `+emailVerificationTokenHash +emailVerificationExpires`)
       - `findByPasswordResetTokenHash(tokenHash: string)` (selecting `+passwordResetTokenHash +passwordResetExpires`)
     - Scope `updateUser(userId: Types.ObjectId, dto: UpdateUserDto)` strictly to `userId` (remove the `findOne().sort({ createdAt: 1 })` fallback).
     - Ensure `UpdateUserDto` (`apps/savvist-backend/src/app/modules/users/dto/update-user.dto.ts`) remains strictly limited to `displayName`, `baseSalary`, `salaryDay1`, `salaryDay2`, `isUnemployed` (never `email`).
   - Update `apps/savvist-backend/src/app/modules/users/users.controller.ts`:
     - Protect `GET /api/user` and `PATCH /api/user` with `@UseGuards(CurrentUserGuard)` and `@CurrentUser() user: UserDocument` (`toSanitizedUser(user)` on `GET`, `toSanitizedUser(await usersService.updateUser(user._id, dto))` on `PATCH`).
   - Update `apps/savvist-backend/src/app/modules/users/users.module.ts`:
     - Keep `UsersModule` <-> `RecordLogsModule` `forwardRef` intact; `AuthModule` imports `UsersModule`, not vice versa.

2. **Create Mail Service (with Dev Fallback)**:
   - Create `apps/savvist-backend/src/app/modules/mail/mail.module.ts`
   - Create `apps/savvist-backend/src/app/modules/mail/mail.service.ts`:
     - Uses `nodemailer.createTransport(...)` when `SMTP_HOST` is configured.
     - When `SMTP_HOST` is omitted, logs URLs via NestJS `Logger` so local development and automated tests work without external SMTP.
     - Methods:
       - `sendVerificationEmail(to: string, rawToken: string)`: sends `${APP_URL}/confirm-email?token=${rawToken}` (plain-text + HTML, noting 24h expiry).
       - `sendPasswordResetEmail(to: string, rawToken: string)`: sends `${APP_URL}/reset-password?token=${rawToken}` (plain-text + HTML, noting 60-minute expiry).
     - Handles transport errors cleanly and throws a clear error so callers don't silently fail.

3. **Create Auth DTOs & Custom Match Validator**:
   - Create `apps/savvist-backend/src/app/common/validators/match.validator.ts`:
     - Custom `class-validator` decorator `@Match(property: string)` for cross-field validation (`confirmPassword` === `password`, `confirmNewPassword` === `newPassword`).
   - Create `apps/savvist-backend/src/app/modules/auth/dto/`:
     - `register.dto.ts`:
       - `email`: `@IsEmail()`, `@MaxLength(254)`
       - `displayName`: `@IsOptional()`, `@IsString()`, `@MinLength(1)`, `@MaxLength(60)` (defaults to the local part before `@` of `email`, truncated to 60 chars, if omitted/blank)
       - `password`: `@IsString()`, `@MinLength(8)`, `@MaxLength(72)` *(72-byte bcrypt limit)*
       - `confirmPassword`: `@IsString()`, `@Match('password', { message: 'Passwords do not match' })`
     - `login.dto.ts`:
       - `email`: `@IsEmail()`, `@MaxLength(254)`
       - `password`: `@IsString()`, `@IsNotEmpty()`, `@MaxLength(72)`
     - `confirm-email.dto.ts`:
       - `token`: `@IsString()`, `@IsNotEmpty()`
     - `resend-verification.dto.ts`:
       - `email`: `@IsEmail()`, `@MaxLength(254)`
     - `forgot-password.dto.ts`:
       - `email`: `@IsEmail()`, `@MaxLength(254)`
     - `reset-password.dto.ts`:
       - `token`: `@IsString()`, `@IsNotEmpty()`
       - `newPassword`: `@IsString()`, `@MinLength(8)`, `@MaxLength(72)`
       - `confirmNewPassword`: `@IsString()`, `@Match('newPassword', { message: 'Passwords do not match' })`

4. **Create Auth Module, Service, Controller & `@Public()` Decorator**:
   - Create `apps/savvist-backend/src/app/common/decorators/public.decorator.ts` (`IS_PUBLIC_KEY = 'isPublic'`, `@Public()`).
   - Create `apps/savvist-backend/src/app/modules/auth/auth.module.ts`:
     - Imports `UsersModule`, `MailModule`, and `JwtModule.registerAsync({ global: true, ... })` configured from `ConfigService` (`auth.jwtSecret`, `auth.jwtExpiresIn`).
     - Marking `JwtModule` **`global: true`** ensures `CurrentUserGuard` resolves `JwtService` in all 9 existing feature modules without modifying each feature module's `imports`.
   - Create `apps/savvist-backend/src/app/modules/auth/auth.service.ts`:
     - **Normalization helper**: `normalizeEmail(val)`: `val.trim().toLowerCase()`.
     - **Register (`POST /api/auth/register`)**:
       - Normalize `email`; derive `displayName` from `dto.displayName?.trim() || email.split('@')[0].slice(0, 60)`.
       - Pre-check for existing `email`; throw `409 Conflict` (`Email is already registered`). Also catch Mongo `11000` race conditions cleanly.
       - Hash `password` with `bcrypt.hash(..., 10)`.
       - Generate `rawToken = randomBytes(32).toString('hex')`, store `sha256(rawToken)` in `emailVerificationTokenHash`, set `emailVerificationExpires = now + 24h`, `emailVerificationLastSentAt = now`, `isEmailVerified = false`, `tokenVersion = 0`.
       - Save user and send verification email via `MailService` (within `TransactionService` or clean rollback if SMTP send fails so an unverified user isn't stranded without an email).
       - Return `201 Created`: `{ message: 'Registration successful. Please check your email to confirm your account.' }`.
     - **Confirm Email (`POST /api/auth/confirm-email`)**:
       - Compute `sha256(token)`.
       - Find user where `emailVerificationTokenHash === hash` and `emailVerificationExpires > new Date()`.
       - If not found or expired: throw `400 Bad Request` `{ message: 'Verification link is invalid or has expired.', code: 'INVALID_OR_EXPIRED_TOKEN' }`.
       - Set `isEmailVerified = true` and `$unset` `emailVerificationTokenHash`, `emailVerificationExpires`, `emailVerificationLastSentAt`.
       - Return `200 OK`: `{ message: 'Email confirmed successfully. You may now log in.' }`.
     - **Resend Verification (`POST /api/auth/resend-verification`)**:
       - Look up user by normalized `email`.
       - If user not found or already `isEmailVerified`: return generic `200 OK` `{ message: 'If an unverified account matches, a new confirmation email has been sent.' }` (prevents enumeration).
       - If `emailVerificationLastSentAt` is within 60s cooldown: throw `429 Too Many Requests` `{ message: 'Please wait before requesting another confirmation email.', code: 'RESEND_COOLDOWN' }`.
       - Generate fresh 32-byte hex token, update `emailVerificationTokenHash`, `emailVerificationExpires`, `emailVerificationLastSentAt`, and call `MailService.sendVerificationEmail`.
     - **Login (`POST /api/auth/login`)**:
       - Look up by normalized `email` with secrets.
       - Verify password FIRST (`bcrypt.compare(password, user.passwordHash)`): if missing or mismatch, throw `401 Unauthorized` `{ message: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' }`.
       - If `!user.isEmailVerified`, throw `403 Forbidden` `{ message: 'Please verify your email address before logging in.', code: 'EMAIL_NOT_VERIFIED' }`.
       - Sign JWT `{ sub: user._id.toString(), email: user.email, tokenVersion: user.tokenVersion ?? 0 }`.
       - Return `200 OK`: `{ accessToken, user: toSanitizedUser(user) }`.
     - **Forgot Password (`POST /api/auth/forgot-password`)**:
       - Look up user by normalized `email`.
       - Always return generic `200 OK` `{ message: 'If an account matches that email, a password reset link has been sent.' }` when user is missing (prevents email enumeration).
       - If `passwordResetLastSentAt` is within 60s cooldown: return the same generic `200 OK` without spamming SMTP.
       - Generate `rawResetToken = randomBytes(32).toString('hex')`, store `sha256(rawResetToken)` in `passwordResetTokenHash`, set `passwordResetExpires = now + 60m`, `passwordResetLastSentAt = now`.
       - Call `MailService.sendPasswordResetEmail(user.email, rawResetToken)`.
     - **Reset Password (`POST /api/auth/reset-password`)**:
       - Compute `sha256(token)`.
       - Find user where `passwordResetTokenHash === hash` and `passwordResetExpires > new Date()`.
       - If not found or expired: throw `400 Bad Request` `{ message: 'Password reset link is invalid or has expired.', code: 'INVALID_OR_EXPIRED_TOKEN' }`.
       - Hash `newPassword` (`bcrypt.hash(..., 10)`), update `passwordHash`, increment `tokenVersion` (`+1`) to revoke all prior JWTs, `$unset` `passwordResetTokenHash`, `passwordResetExpires`, `passwordResetLastSentAt`. (If `!user.isEmailVerified`, mark `isEmailVerified = true` since clicking the reset link proves email ownership.)
       - Return `200 OK`: `{ message: 'Password reset successful. You may now log in with your new password.' }`.
     - **Get Me (`GET /api/auth/me`)**:
       - Return `toSanitizedUser(user)` for `@CurrentUser() user: UserDocument`.
   - Create `apps/savvist-backend/src/app/modules/auth/auth.controller.ts`:
     - `POST /api/auth/register` (`@Public()`, `@HttpCode(201)`)
     - `POST /api/auth/login` (`@Public()`, `@HttpCode(200)`)
     - `POST /api/auth/confirm-email` (`@Public()`, `@HttpCode(200)`)
     - `POST /api/auth/resend-verification` (`@Public()`, `@HttpCode(200)`)
     - `POST /api/auth/forgot-password` (`@Public()`, `@HttpCode(200)`)
     - `POST /api/auth/reset-password` (`@Public()`, `@HttpCode(200)`)
     - `GET /api/auth/me` (`@UseGuards(CurrentUserGuard)`)
     - Apply `@UseGuards(ThrottlerGuard)` with stricter `@Throttle` on auth POST routes.
   - Modify `apps/savvist-backend/src/app/app.module.ts`:
     - Import `AuthModule` and `ThrottlerModule.forRoot(...)`.

5. **Upgrade `CurrentUserGuard`**:
   - Modify `apps/savvist-backend/src/app/common/current-user/current-user.guard.ts`:
     - Inject `JwtService`, `Reflector`, and `UsersService`.
     - Check `@Public()` metadata via `reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])`; if `true`, return `true`.
     - Extract `Authorization` header (`Bearer <token>`); if missing or malformed, throw `UnauthorizedException('Missing or invalid authorization token')`.
     - Verify token via `jwtService.verifyAsync<{ sub: string; email?: string; tokenVersion?: number }>(token)`; catch errors and throw `UnauthorizedException('Invalid or expired token')`.
     - Validate `Types.ObjectId.isValid(payload.sub)` and load user via `usersService.findByIdOrNull(new Types.ObjectId(payload.sub))`; if missing, throw `UnauthorizedException('User not found')`.
     - Verify `(user.tokenVersion ?? 0) === (payload.tokenVersion ?? 0)`; if mismatched, throw `UnauthorizedException('Token has been revoked')`.
     - Attach `request.user = user` and return `true`.
   - Update `apps/savvist-backend/src/app/modules/dashboard/dashboard.controller.spec.ts` to add `.overrideGuard(CurrentUserGuard).useValue({ canActivate: () => true })`.
   - Add `apps/savvist-backend/src/app/modules/daily-metrics/daily-metrics.controller.spec.ts` (with `CurrentUserGuard` override).

6. **Backend Unit Tests**:
   - Create/update:
     - `apps/savvist-backend/src/app/modules/auth/auth.service.spec.ts` (registration duplicate email, hashing, mail rollback on SMTP error, login valid/invalid/unverified, email confirmation valid/expired/invalid, resend cooldown/anti-enumeration, forgot-password anti-enumeration/cooldown, reset-password valid/expired/tokenVersion bump)
     - `apps/savvist-backend/src/app/modules/auth/auth.controller.spec.ts`
     - `apps/savvist-backend/src/app/modules/mail/mail.service.spec.ts` (SMTP transport vs dev Logger fallback for verification & reset emails)
     - `apps/savvist-backend/src/app/common/current-user/current-user.guard.spec.ts` (public bypass, missing header, non-Bearer, invalid/expired JWT, missing user -> 401, revoked `tokenVersion` -> 401, valid token attaches `request.user`)
     - `apps/savvist-backend/src/app/modules/users/users.controller.spec.ts`
     - `apps/savvist-backend/src/app/modules/users/users.service.spec.ts` (update to test `updateUser(userId, dto)` and `toSanitizedUser`, removing `updateCurrent()` tests)
     - `apps/savvist-backend/src/app/modules/dashboard/dashboard.controller.spec.ts` (add `CurrentUserGuard` override)

---

## Phase 2: Frontend Auth State, Interceptor & Guards (Completed)

### Agent 2 (Frontend Track)
**Goal**: Implement signal-based authentication state, Bearer token HTTP interceptor, error code parsing, gated `httpResource` loading, route guards, and session lifecycle in `apps/savvist-frontend` following Angular 22 conventions (`@Service()`, `httpResource`, `core/http/`).

#### Tasks & Exact File Paths:

1. **Extend Error Model & User Model, Create Auth Models**:
   - Modify `apps/savvist-frontend/src/app/core/http/api-error.ts`:
     - Add `code?: string;` to `ApiErrorBody`.
     - Add `get code(): string | undefined { return this.body?.code; }` and `get isUnauthorized(): boolean { return this.status === 401; }` to `ApiError`.
   - Modify `apps/savvist-frontend/src/app/core/models/user.ts`:
     - Extend `UserModel` with `email?: string;`, `isEmailVerified?: boolean;`.
   - Create `apps/savvist-frontend/src/app/core/models/auth.ts`:
     - `LoginRequest`: `{ email: string; password: string }`
     - `RegisterRequest`: `{ email: string; displayName?: string; password: string; confirmPassword: string }`
     - `ConfirmEmailRequest`: `{ token: string }`
     - `ResendVerificationRequest`: `{ email: string }`
     - `ForgotPasswordRequest`: `{ email: string }`
     - `ResetPasswordRequest`: `{ token: string; newPassword: string; confirmNewPassword: string }`
     - `AuthMessageResponse`: `{ message: string }`
     - `AuthResponse`: `{ accessToken: string; user: UserModel }` (mapping `_id` -> `id` via `toUser` helper)

2. **Create `AuthService` & Coordinate `httpResource` Lifecycle**:
   - Create `apps/savvist-frontend/src/app/core/services/auth.service.ts` (`@Service()`):
     - Storage key: `'savvist_access_token'`.
     - Signals:
       - `private readonly _token = signal<string | null>(readInitialToken())` (on startup, inspect JWT `exp` payload safely; if malformed or already expired, clear immediately).
       - `readonly token = this._token.asReadonly();`
       - `readonly currentUser = signal<UserModel | null>(null);`
       - `readonly isAuthenticated = computed(() => Boolean(this._token()));`
       - `readonly isLoading = signal(false);`
     - Methods:
       - `login(dto: LoginRequest): Promise<UserModel>` — `POST /api/auth/login`, normalizes `_id` -> `id`, saves token to `localStorage` & `_token`, sets `currentUser`, returns `user`.
       - `register(dto: RegisterRequest): Promise<AuthMessageResponse>` — `POST /api/auth/register`.
       - `confirmEmail(token: string): Promise<AuthMessageResponse>` — `POST /api/auth/confirm-email`.
       - `resendVerification(email: string): Promise<AuthMessageResponse>` — `POST /api/auth/resend-verification`.
       - `forgotPassword(email: string): Promise<AuthMessageResponse>` — `POST /api/auth/forgot-password`.
       - `resetPassword(dto: ResetPasswordRequest): Promise<AuthMessageResponse>` — `POST /api/auth/reset-password`.
       - `fetchMe(): Promise<UserModel>` — `GET /api/auth/me`, updates `currentUser`.
       - `logout(options?: { navigate?: boolean; returnUrl?: string }): void` — removes token from `localStorage`, clears `_token` and `currentUser` (`null`), and optionally navigates to `/login` (with `returnUrl` if provided).
     - App initialization (`provideAppInitializer` in `app.config.ts`): if a non-expired token exists on boot, call `authService.fetchMe().catch(() => authService.logout({ navigate: false }))` so invalid/revoked tokens are cleared before protected routes render.
   - Modify `apps/savvist-frontend/src/app/core/services/user.service.ts` (and all other `httpResource` services):
     - Inject `AuthService` and gate `httpResource`:
       ```ts
       private readonly resource = httpResource<UserModel>(
         () => (this.authService.isAuthenticated() ? '/api/user' : undefined),
         { parse: (raw) => toUser(raw as UserDto) },
       );
       ```
     - Gate `httpResource` similarly in `AccountEntriesService`, `DashboardService`, `ConversationsService`, `ExpenseService`, `RecordLogService`, and `WishlistService` so switching accounts or logging out clears cached data and never fires unauthenticated requests while on `/login`.
     - Ensure existing `*.spec.ts` files for those services stub `AuthService` (`{ isAuthenticated: signal(true) }`) per `GEMINI.md`.

3. **Create Auth Interceptor & Route Guards**:
   - Create `apps/savvist-frontend/src/app/core/http/auth.interceptor.ts`:
     - Define `PUBLIC_AUTH_PATHS = ['/api/auth/login', '/api/auth/register', '/api/auth/confirm-email', '/api/auth/resend-verification', '/api/auth/forgot-password', '/api/auth/reset-password']`.
     - Only attach `Authorization: Bearer <token>` when `req.url.startsWith('/api/')`, a token exists, and `req.url` is not in `PUBLIC_AUTH_PATHS`.
     - In `catchError`: extract HTTP status from `err instanceof ApiError ? err.status : err instanceof HttpErrorResponse ? err.status : null` *(because `errorInterceptor` runs after `authInterceptor` on request and **before** `authInterceptor` on error)*.
     - On `401` for non-public endpoints: if `authService.isAuthenticated()` is `true`, call `authService.logout({ navigate: true, returnUrl: router.url })` once (preventing redirect loops or duplicate navigations when multiple `httpResource` calls fail simultaneously).
   - Modify `apps/savvist-frontend/src/app/app.config.ts`:
     - Register `provideHttpClient(withInterceptors([authInterceptor, errorInterceptor]))` and `provideAppInitializer(...)` for session hydration.
   - Create `apps/savvist-frontend/src/app/core/guards/auth.guard.ts`:
     - `CanActivateFn`: if `authService.isAuthenticated()`, return `true`; otherwise return `router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } })`.
   - Create `apps/savvist-frontend/src/app/core/guards/guest.guard.ts`:
     - `CanActivateFn`: if `authService.isAuthenticated()`, return `router.createUrlTree(['/dashboard'])`; otherwise return `true`.
     - Note: **do not** apply `guestGuard` to `/confirm-email` or `/reset-password` so link-based flows still work even if an active session exists in the browser.

---

## Phase 3: Frontend Auth Views, TopBar Integration & Routing (Completed)

### Agent 2 (Frontend Track - Continued)
**Goal**: Build Angular Material standalone auth pages (OnPush, Reactive Forms, scrollable layout shell), wire lazy-loaded routes, integrate logout into `TopBar` using `SharedDialog`, and add/update unit tests.

#### Tasks & Exact File Paths:

1. **Create Auth Feature Pages** (matching repo naming without `.component.ts` suffix, `ChangeDetectionStrategy.OnPush`, Reactive Forms + Angular Material):
   - Shared auth layout styling: wrap auth cards in a full-viewport scrollable container (`height: 100%; overflow-y: auto; display: flex; justify-content: center; align-items: safe center; background: var(--mat-sys-surface-container-low);`) so global `styles.scss` (`overflow: hidden`) does not clip `/register` or `/reset-password`.
   - `apps/savvist-frontend/src/app/features/auth/pages/login-page/`:
     - `login-page.ts`, `login-page.html`, `login-page.scss`
     - Fields: `email` (email input + `Validators.email`), `password` (with show/hide visibility toggle).
     - Loading spinner / disabled submit while in-flight.
     - Displays API errors; when `err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED'` (`403`), displays an inline banner with a `"Resend confirmation email"` button calling `authService.resendVerification(email)` and showing feedback.
     - On login success: read `returnUrl` from `ActivatedRoute.snapshot.queryParamMap`; only navigate to `returnUrl` if it is a safe relative path (`returnUrl.startsWith('/') && !returnUrl.startsWith('//')`), otherwise navigate to `/dashboard`.
     - Links to `/register` and `/forgot-password`.
   - `apps/savvist-frontend/src/app/features/auth/pages/register-page/`:
     - `register-page.ts`, `register-page.html`, `register-page.scss`
     - Fields: `email`, `displayName` (optional), `password`, `confirmPassword` (cross-field match validator).
     - On success, opens `SharedDialog` (`type: 'Alert'`, title `'Confirm Your Email'`, message instructing user to check email or server console in dev) via `MatDialog` and navigates to `/login` on close.
   - `apps/savvist-frontend/src/app/features/auth/pages/confirm-email-page/`:
     - `confirm-email-page.ts`, `confirm-email-page.html`, `confirm-email-page.scss`
     - Reads `token` from `ActivatedRoute.snapshot.queryParamMap` once on init.
     - States: `missing-token`, `verifying`, `success` (confirmation + `"Go to Login"`), `error` (invalid/expired/already-used + `"Go to Login"` & resend option).
   - `apps/savvist-frontend/src/app/features/auth/pages/forgot-password-page/`:
     - `forgot-password-page.ts`, `forgot-password-page.html`, `forgot-password-page.scss`
     - Single-step form: enter `email` -> calls `authService.forgotPassword(email)`.
     - Displays generic success notice (`"If an account matches that email, a password reset link has been sent."`) + link back to `/login`.
   - `apps/savvist-frontend/src/app/features/auth/pages/reset-password-page/`:
     - `reset-password-page.ts`, `reset-password-page.html`, `reset-password-page.scss`
     - Reads `token` from `ActivatedRoute.snapshot.queryParamMap`.
     - If token missing: displays invalid-link error state with links to `/forgot-password` and `/login`.
     - Otherwise shows `newPassword` + `confirmNewPassword` (cross-field match validator, visibility toggles) -> calls `authService.resetPassword({ token, newPassword, confirmNewPassword })`.
     - On success: shows `SharedDialog` (`type: 'Alert'`) or inline success state and navigates to `/login`.

2. **Create Auth Routes & Update App Routes**:
   - Create `apps/savvist-frontend/src/app/features/auth/auth.routes.ts` (`AUTH_ROUTES`):
     - `login` (`title: 'Sign In'`, `canActivate: [guestGuard]`)
     - `register` (`title: 'Create Account'`, `canActivate: [guestGuard]`)
     - `forgot-password` (`title: 'Forgot Password'`, `canActivate: [guestGuard]`)
     - `confirm-email` (`title: 'Confirm Email'` — **no** `guestGuard`)
     - `reset-password` (`title: 'Reset Password'` — **no** `guestGuard`)
   - Modify `apps/savvist-frontend/src/app/app.routes.ts`:
     - Mount auth routes outside `Shell` (`loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES)`).
     - Add `canActivate: [authGuard]` to the `Shell` route wrapping `dashboard`, `chat`, `expenses`, `record-logs`, and `wishlist`.
     - Add wildcard fallback `{ path: '**', redirectTo: 'dashboard' }` (unauthenticated users are bounced by `authGuard` to `/login`).

3. **Add Logout & User Identity to `TopBar`**:
   - Modify `apps/savvist-frontend/src/app/core/layout/top-bar/top-bar.ts` & `top-bar.html`:
     - Inject `AuthService`.
     - Add a logout button/menu action (optionally showing `u.displayName` / `u.email`) that opens `SharedDialog` (`apps/savvist-frontend/src/app/shared/layout/shared-dialog/shared-dialog.ts`) with `type: 'Confirmation'`, `title: 'Log Out'`, `message: 'Are you sure you want to log out?'`, `confirmText: 'Log Out'`, and `callback: () => this.authService.logout({ navigate: true })`.
   - Ensure `UserProfileDialog` (`apps/savvist-frontend/src/app/core/layout/dialogs/user-profile-dialog/`) stays strictly scoped to `displayName`, `baseSalary`, `salaryDay1`, `salaryDay2`, `isUnemployed` (never exposing `email`).

4. **Frontend Unit Tests**:
   - Create/update:
     - `apps/savvist-frontend/src/app/core/services/auth.service.spec.ts`
     - `apps/savvist-frontend/src/app/core/http/auth.interceptor.spec.ts` (including verifying `ApiError` from `errorInterceptor` triggers `401` logout)
     - `apps/savvist-frontend/src/app/core/guards/auth.guard.spec.ts`
     - `apps/savvist-frontend/src/app/core/guards/guest.guard.spec.ts`
     - `apps/savvist-frontend/src/app/features/auth/pages/login-page/login-page.spec.ts`
     - `apps/savvist-frontend/src/app/features/auth/pages/register-page/register-page.spec.ts`
     - `apps/savvist-frontend/src/app/features/auth/pages/confirm-email-page/confirm-email-page.spec.ts`
     - `apps/savvist-frontend/src/app/features/auth/pages/forgot-password-page/forgot-password-page.spec.ts`
     - `apps/savvist-frontend/src/app/features/auth/pages/reset-password-page/reset-password-page.spec.ts`
     - `apps/savvist-frontend/src/app/core/layout/top-bar/top-bar.spec.ts` (stub `AuthService` before component creation per `GEMINI.md`, test `SharedDialog` logout confirmation)
     - `apps/savvist-frontend/src/app/core/layout/shell/shell.spec.ts` (stub `UserService` & `AuthService` + `provideRouter([])` per `GEMINI.md`)
     - Update `*.service.spec.ts` for any service whose `httpResource` now injects `AuthService` (`UserService`, `DashboardService`, `AccountEntriesService`, `ConversationsService`, `ExpenseService`, `RecordLogService`, `WishlistService`).

---

## Phase 4: Verification & Acceptance Checklist (Completed)

### Automated Checks
Run after both tracks complete:
- `npx nx test savvist-backend`
- `npx nx test savvist-frontend`
- `npx nx build savvist-backend`
- `npx nx build savvist-frontend`
- `npx nx lint savvist-backend`
- `npx nx lint savvist-frontend`

### Functional Acceptance Scenarios
1. Fresh database has zero seeded users and zero seeded wishlist items.
2. Unauthenticated visit to `/` or `/dashboard` redirects to `/login?returnUrl=%2Fdashboard`.
3. Attempting any `/api/*` data endpoint without a Bearer token returns `401 Unauthorized` (including `/api/user`).
4. Registering with duplicate `email` returns `409 Conflict`; registering with valid details returns `201`, sends verification link via Brevo (or logs to dev console when `SMTP_HOST` unset), and stores bcrypt-hashed password and SHA-256-hashed verification token.
5. Logging in before email verification returns `403` with `code: 'EMAIL_NOT_VERIFIED'`; clicking "Resend confirmation email" resends to the entered `email`.
6. Confirming email via `/confirm-email?token=...` activates account (`isEmailVerified: true`) and clears token so replay fails cleanly.
7. Logging in after confirmation stores JWT, hydrates `UserService` + `DashboardService` scoped strictly to that user's `userId`, and redirects to `returnUrl` or `/dashboard`.
8. Registering a second user produces complete data isolation across Dashboard, Accounts, Expenses, Wishlist, Record Logs, and AI Chat.
9. Forgot-password returns generic `200 OK` (no account enumeration) and sends `/reset-password?token=...`; submitting the reset form updates `passwordHash`, clears the reset token, and increments `tokenVersion` (immediately invalidating older JWTs).
10. `PATCH /api/user` and `UserProfileDialog` cannot mutate `email`.
11. Clicking Logout in `TopBar` opens `SharedDialog` (`type: 'Confirmation'`), clears token + user signals on confirm, and redirects to `/login`.
