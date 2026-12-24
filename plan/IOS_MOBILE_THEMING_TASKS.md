# Savvist — Mobile iOS-Blended UI & Light/Dark Theme Template Plan

Transforms the existing Savvist frontend into a mobile-first, touch-ergonomic experience that blends Savvist's established layout and components with Apple iOS Human Interface Guidelines across both desktop and mobile viewports, powered by an extensible Light and Dark theme template architecture with instantaneous switching.

---

## Agent Execution & Progress Tracking Rules (Follow Strictly)

> **Target Coding Agent:** Free-tier `gemini-3.5-flash-lite` — Every task below is self-contained and designed to be completed independently in a fresh session with no prior conversation context.

1. **Complete only one task per session:** Read this document from top to bottom and select the **first** task whose title does **not** begin with `[DONE]`.
2. **Work strictly within the current task:** Do not work ahead, do not refactor unrelated backend or frontend modules, and preserve all existing business logic, API contracts, routes, and reactive state flows.
3. **Mark `[DONE]` and STOP:** Once the current task is fully implemented and verified, prefix **only** that task's heading with `[DONE]` (for example: `## [DONE] Task 1: ...`). **Stop immediately after marking the task done; do not proceed to the next task.**
4. **Always leave the workspace green:** Every task must finish with the frontend compiling cleanly, passing linting, and passing all relevant unit tests before marking `[DONE]`.
5. **Cross-cutting Savvist engineering standards (apply to every task):**
   - Route all confirmations, warnings, alerts, and errors through Savvist's pre-built `SharedDialog` component rather than ad-hoc modals or browser alerts.
   - Keep components standalone, zoneless-compatible, and built on Savvist's existing styling and Material component stack (do not introduce utility CSS frameworks).
   - Whenever introducing or updating service calls or reactive initialization hooks on a component, proactively stub all required service mocks in that component's unit tests before component creation.
   - Maintain WCAG AA contrast (at least `4.5:1` for normal text and `3:1` for large text) in **both** Light and Dark themes, visible keyboard focus outlines, `tabular-nums` for all monetary and numeric figures, and minimum `40px` desktop / `44px` mobile touch targets.
   - Adhere strictly to the **Design System & Theme Template Specification** below so every fresh session stays visually consistent.

---

## User Review & Confirmed Decisions

> [!IMPORTANT]
> The following product and design choices were confirmed before drafting this plan and govern every task below.

- **Mobile Navigation Pattern:** Fixed translucent iOS-style **bottom navigation bar displaying icons only** (no text labels under icons, with accessible screen-reader labels and clear active-icon states) providing direct single-tap access to all six primary sections on mobile and tablet viewports.
- **Theme Default & Switching Behavior:** Default to the **Light** theme on first load, persist user selection across sessions, and make switching between Light and Dark **instantaneous** (zero transition delay, zero flash on reload, and zero half-themed lag across surfaces, dialogs, or charts).
- **Visual Direction:** A cohesive **blend** of Savvist's existing design template/components and iOS design principles applied consistently across **both** desktop and mobile layouts and **both** Light and Dark themes.
- **Theme Extensibility:** Structure theming as a reusable **Theme Template** system shipping with Light and Dark templates now, designed so additional named themes can be registered later without rewriting feature screens.

---

## 1. Overview & Core Concept

- **What It Does:** Upgrades every authenticated and authentication view in Savvist so mobile users get a native-feeling iOS experience (icon-only translucent bottom tab bar, inset grouped surfaces, bottom-sheet dialogs, thumb-zone actions, safe-area support) while preserving Savvist's existing multi-module desktop workspace and adding instant Light/Dark theme switching across the entire application.
- **Target Persona:** Personal finance users checking daily allowances, logging balances, reviewing upcoming bills, managing wishlists/reminders, or chatting with Savvist quickly on a smartphone as well as managing deeper reviews on desktop.
- **Key Value:** Eliminates mobile layout friction and cramped controls while introducing an eye-friendly Dark theme and an extensible theme template foundation without breaking Savvist's familiar workflows.

---

## 2. Design System & Theme Template Specification (Single Source of Truth)

Every task in this plan must adhere to the exact visual tokens, proportions, and behavioral rules below. Never hardcode raw single-theme hex colors inside feature views or charts—always bind to semantic theme tokens.

### A. Theme Template Architecture
- **Semantic Token Contract:** Every theme template defines the same complete set of semantic tokens: grouped canvas, primary elevated surface, secondary grouped surface, subtle hover surface, translucent frosted bar surface, hairline border, internal divider, strong input border, primary/secondary/muted/disabled text, brand primary accent (fill, hover, active, icon/link tint, soft background, soft border, focus ring), semantic status sets (success, warning, danger), elevation shadows, and chart palette tokens.
- **Built-in Templates:** `light` (default on first visit) and `dark`.
- **Persistence & Zero-Flash Boot:** Persist the selected theme key in browser storage. Apply the saved theme synchronously before the first paint (falling back to `light` if missing or unrecognized) so reloading in Dark mode never flashes a white canvas.
- **Instantaneous Switching Rule:** Switching themes must update the root theme attribute, browser color-scheme, Material surfaces, overlays, and live chart configurations synchronously with **no** global color/background/border transition animation.

### B. Light Theme Template (iOS Grouped Daylight × Savvist)
- **Canvas & Surfaces (60% neutral / 30% structural):**
  - App Grouped Canvas: `#F2F2F7`
  - Primary Elevated Card / Sheet Surface: `#FFFFFF`
  - Secondary Grouped Fill / Segmented Track: `#E5E5EA`
  - Subtle Surface (Desktop Sidebar, Table Header, Hover Fill): `#F5F5F9`
  - Translucent Frosted Bar (Top Bar & Mobile Bottom Nav): `rgba(255, 255, 255, 0.82)` with frosted backdrop blur (`20px`, `180%` saturation)
  - Hairline Card / Panel Border: `rgba(60, 60, 67, 0.14)` (solid fallback `#E0E0E6`)
  - Internal Hairline Row Divider: `rgba(60, 60, 67, 0.09)` (solid fallback `#ECECF0`)
  - Strong Input / Hover Border: `rgba(60, 60, 67, 0.24)` (solid fallback `#C7C7CC`)
- **Typography Colors:**
  - Primary Text: `#1C1C1E`
  - Secondary Text: `#48484A`
  - Muted Metadata & Captions: `#636366` (WCAG AA compliant on both `#FFFFFF` and `#F2F2F7`)
  - Disabled / Placeholder: `#8E8E93`
- **Brand Primary Accent (10% budget — Accessible iOS Blue × Savvist Azure):**
  - Primary Filled Accent & Links: `#0066D6` (WCAG AA `5.4:1` contrast with white text and on white surfaces)
  - Primary Hover: `#0055B3`
  - Primary Pressed: `#004494`
  - Primary Soft Tint: `rgba(0, 102, 214, 0.10)`
  - Primary Soft Border: `rgba(0, 102, 214, 0.26)`
  - Focus Ring: `0 0 0 3px rgba(0, 102, 214, 0.28)`
- **Semantic Status Colors (Always paired with text or icon—never color alone):**
  - Success / Paid / Purchased / Healthy: Text `#177A3A`, Icon `#248A3D`, Soft Surface `#EAF8EE`, Soft Border `#B8E6C6`
  - Warning / ASAP / Due Soon: Text `#9A5B00`, Icon `#C97A00`, Soft Surface `#FFF6E5`, Soft Border `#FAD9A0`
  - Danger / Overdue / Destructive / Error: Text `#C92A2A`, Icon `#D70015`, Soft Surface `#FFECEC`, Soft Border `#F9BDBD`
- **Elevation:** Cards `0 1px 2px rgba(28, 28, 30, 0.05)`; Hover `0 4px 14px rgba(28, 28, 30, 0.08)`; Modals/Sheets `0 20px 44px -12px rgba(28, 28, 30, 0.22)`; Backdrop `rgba(28, 28, 30, 0.42)`.

### C. Dark Theme Template (iOS Elevated Dark × Savvist)
- **Canvas & Surfaces (60% neutral / 30% structural — brightness stepping <= 12%):**
  - App Grouped Canvas: `#0B0B0F`
  - Primary Elevated Card / Sheet Surface: `#1C1C1E`
  - Secondary Grouped Fill / Segmented Track / Elevated Popover: `#2C2C2E`
  - Subtle Surface (Desktop Sidebar, Table Header, Hover Fill): `#242428`
  - Translucent Frosted Bar (Top Bar & Mobile Bottom Nav): `rgba(28, 28, 30, 0.82)` with frosted backdrop blur (`20px`, `180%` saturation)
  - Hairline Card / Panel Border: `rgba(255, 255, 255, 0.12)` (solid fallback `#2E2E32`)
  - Internal Hairline Row Divider: `rgba(255, 255, 255, 0.08)` (solid fallback `#26262A`)
  - Strong Input / Hover Border: `rgba(255, 255, 255, 0.22)` (solid fallback `#44444A`)
- **Typography Colors (with Dark Mode optical compensation `+0.01em` tracking on muted captions):**
  - Primary Text: `#F5F5F7`
  - Secondary Text: `#C7C7CC`
  - Muted Metadata & Captions: `#98989F` (WCAG AA compliant on `#1C1C1E` and `#0B0B0F`)
  - Disabled / Placeholder: `#636366`
- **Brand Primary Accent (10% budget — iOS Dark Blue × Savvist Azure):**
  - Primary Filled Button Accent: `#0A74E8` (white label `4.8:1` contrast)
  - Primary Interactive Text / Active Icon Accent: `#409CFF` (`6.7:1` contrast on `#1C1C1E`)
  - Primary Hover: `#2485F0`
  - Primary Pressed: `#0860C2`
  - Primary Soft Tint: `rgba(64, 156, 255, 0.16)`
  - Primary Soft Border: `rgba(64, 156, 255, 0.34)`
  - Focus Ring: `0 0 0 3px rgba(64, 156, 255, 0.36)`
- **Semantic Status Colors (Always paired with text or icon—never color alone):**
  - Success / Paid / Purchased / Healthy: Text `#32D74B`, Icon `#30D158`, Soft Surface `rgba(48, 209, 88, 0.15)`, Soft Border `rgba(48, 209, 88, 0.32)`
  - Warning / ASAP / Due Soon: Text `#FFB340`, Icon `#FF9F0A`, Soft Surface `rgba(255, 159, 10, 0.15)`, Soft Border `rgba(255, 159, 10, 0.34)`
  - Danger / Overdue / Destructive / Error: Text `#FF6961`, Icon `#FF453A`, Soft Surface `rgba(255, 69, 58, 0.16)`, Soft Border `rgba(255, 69, 58, 0.34)`
- **Elevation:** Flat surface luminance stepping plus hairline borders (`0 1px 2px rgba(0, 0, 0, 0.25)` on cards; `0 20px 44px -12px rgba(0, 0, 0, 0.65)` on modals/sheets; Backdrop `rgba(0, 0, 0, 0.62)`).

### D. Typography, Geometry, Restraint & Mobile Ergonomics
- **Typeface:** Preserve `Plus Jakarta Sans` with Apple system UI sans fallback (`-apple-system, BlinkMacSystemFont`). Enforce `tabular-nums` on every currency figure (`PHP` / user currency), percentage, day count, and counter.
- **Corner Radius Scale (Soft iOS Continuous Geometry):** `10px` compact buttons/controls, `12px` standard inputs/buttons/segmented tracks/nav rows, `16px` grouped cards and summary strips, `20px` major dashboard panels/dialogs/auth cards, `24px 24px 0 0` mobile bottom sheets, `9999px` circular icon toggles.
- **Visual Restraint:** Single-level card elevation only (never nest bordered cards inside cards), no thick left accent borders, and zero-pill metadata discipline (render static dates, statuses, cycle labels, and priorities as clean unboxed inline text separated by `·` rather than boxed pill capsules).
- **Responsive Breakpoints & Touch Targets:**
  - Mobile `< 640px` (verified at `375px`), Tablet `640px – 1023px` (verified at `768px`), Desktop `>= 1024px` (verified at `1440px`).
  - Minimum interactive hitbox: `44px × 44px` below `1024px`, `40px` on desktop.
  - Safe-area support (`viewport-fit=cover` with top/bottom safe-area insets) on fixed bars, mobile chat composer, and mobile bottom sheets.
  - Sticky chrome budget on mobile: Top bar (`52px`) + bottom icon-only navigation bar (`56px`) = `108px`, staying under `15%` of standard mobile viewport height.
- **Motion:** Tactile tap feedback (`scale(0.98)` in `120ms–160ms` compositor-only) and sheet entrance transitions respecting `prefers-reduced-motion`; **0ms instantaneous updates on theme switch**.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Icon-Only Bottom Tab Bar for All 6 Sections (`< 1024px`):**
  - *Chosen Approach:* Display all 6 primary sections (`Dashboard`, `Chat`, `Expenses`, `Wishlist`, `Reminders`, `Record Logs`) directly in a single translucent icon-only bottom navigation bar below `1024px`, removing the mobile hamburger drawer entirely.
  - *Why:* Honors the user's icon-only preference, gives instant one-thumb access to every module with `>= 62px × 44px` hitboxes even on a `375px` phone, and eliminates the extra tap of a "More" sheet.
  - *Alternatives Considered:* A 4-tab bar plus a "More" sheet (adds navigation friction) or keeping a slide-over drawer (poor one-handed mobile ergonomics).
- **Decision 2 — Instantaneous Light-Default Theme Template Registry:**
  - *Chosen Approach:* Centralize Light and Dark color/elevation values into semantic theme templates driven by a reactive theme state service, defaulting to Light and applying changes synchronously with zero transition lag.
  - *Why:* Prevents split-brain contrast bugs, eliminates theme-switch muddiness, keeps charts/dialogs synchronized, and makes adding future themes a simple template addition.
  - *Alternatives Considered:* CSS media-query-only dark mode (cannot toggle independently or default to Light) or animated color transitions across all elements (feels sluggish and desynchronizes SVG charts from DOM surfaces).
- **Decision 3 — Adaptive Dialogs (Centered on Desktop, Bottom Sheets on Mobile):**
  - *Chosen Approach:* Keep form dialogs centered on desktop/tablet (`>= 640px`) and present them as bottom-anchored iOS sheets on mobile (`< 640px`), while keeping `SharedDialog` alerts/confirmations as compact centered iOS alert modals.
  - *Why:* Form inputs and submit actions sit comfortably in the mobile thumb zone while preserving desktop familiarity and `SharedDialog`'s unmistakable confirmation focus.

---

## 4. Layout & Architecture Overview

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                 Theme Template Registry & Theme Service                  │
│   [ light (default) | dark | future themes... ]  ──► Instant Root Sync   │
│   Persisted Preference ──► Semantic CSS Tokens + Material + Live Charts  │
└────────────────────────────────────┬─────────────────────────────────────┘
                                     │
         ┌───────────────────────────┴───────────────────────────┐
         ▼ Desktop (>= 1024px)                                   ▼ Mobile / Tablet (< 1024px)
┌───────────────────────────────┐                     ┌──────────────────────────────┐
│ ┌────────┐ ┌────────────────┐ │                     │ [Title]   [☀/☾][PHP][+][⎋]  │ ◄─ Frosted Top Bar (52px)
│ │ Brand  │ │ Frosted TopBar │ │                     ├──────────────────────────────┤
│ ├────────┤ │ [☀/☾][PHP][+][⎋]│ │                     │                              │
│ │ Dash   │ ├────────────────┤ │                     │   Scrollable Inset Grouped   │
│ │ Chat   │ │                │ │                     │   Module Viewport            │
│ │ Exp    │ │ Centered Page  │ │                     │   (Bottom clearance for bar) │
│ │ Wish   │ │ Workspace      │ │                     │                              │
│ │ Remind │ │ (iOS-Blended)  │ │                     │   [Bottom Sheet for Forms]   │
│ │ Logs   │ │                │ │                     ├──────────────────────────────┤
│ └────────┘ └────────────────┘ │                     │ [⊞] [💬] [🧾] [🎁] [🔔] [≡] │ ◄─ Icon-Only Bottom Nav (56px + safe-area)
└───────────────────────────────┘                     └──────────────────────────────┘
```

---

## [DONE] Task 1: Extensible Theme Template Foundation & Global iOS Design Tokens

### What to Implement
- Establish a reusable **Theme Template** architecture supporting `light` and `dark` templates now and structured so future named themes can be registered without modifying feature components.
- Implement a reactive frontend theme service responsible for:
  - Exposing the active theme identifier and available registered theme templates as reactive state.
  - Defaulting strictly to the **Light** theme when no saved preference exists (do not auto-switch to Dark based on OS preference on first load).
  - Persisting the chosen theme key in browser storage and restoring it synchronously on startup so reloading in Dark mode causes zero light flash (gracefully falling back to `light` if stored data is missing, corrupt, or unrecognized).
  - Switching between themes **instantaneously** with zero transition delay across root attributes, browser `color-scheme`, Material surfaces, and reactive consumers.
- Update the global styling foundation and viewport setup to match the **Design System & Theme Template Specification**:
  - Define the complete semantic token sets for both the Light and Dark theme templates (canvas, primary/secondary/hover/frosted surfaces, borders, dividers, text hierarchy, accessible brand accent, semantic status sets, radius scale, elevation scale, and chart palette tokens).
  - Configure Angular Material M3 theming so built-in Material controls (buttons, form fields, inputs, checkboxes, menus, overlays, ripples, and dialogs) honor both Light and Dark themes accurately with zero split-brain contrast issues (never use brittle global `!important` color-inversion hacks).
  - Update the HTML viewport configuration to support notch/home-indicator safe areas (`viewport-fit=cover`) and define reusable safe-area inset tokens.
  - Ensure global utility baselines (focus-visible outline, custom scrollbars, `tabular-nums`, error banner, skeleton shimmer respecting `prefers-reduced-motion`, and markdown styles) consume semantic tokens cleanly in both themes, and ensure Dark mode applies subtle optical tracking compensation (`+0.01em`) on muted metadata text.
- Write unit tests for the theme service covering default `light` initialization, persistence, instantaneous toggling between `light` and `dark`, invalid/corrupted stored theme fallback, and safe-reapplication behavior.

### Edge Cases
- Browser storage unavailable or throwing security errors (e.g., restricted privacy mode) must degrade gracefully to in-memory `light` theme without crashing initialization.
- Unknown stored theme keys (e.g., from a removed or mistyped value) must safely reset to `light`.
- Switching themes rapidly multiple times in a row must never leave stale theme classes/attributes or mismatched `color-scheme` values on the document root.

### Acceptance Criteria
- Application boots in Light mode by default with the updated iOS-blended Light tokens and zero visual regressions.
- Activating Dark mode via the theme service updates the document root, surfaces, text, borders, and Material baselines instantaneously with zero transition lag and passes WCAG AA contrast.
- Reloading after selecting Dark mode renders Dark immediately with no white flash.
- Frontend builds cleanly, lints cleanly, and all theme service and existing unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 2: Responsive App Shell, Frosted Top Bar & Icon-Only Mobile Bottom Navigation

### What to Implement
- Upgrade the **Authenticated App Shell** to blend Savvist's desktop sidebar with a native-feeling iOS mobile navigation experience across Light and Dark themes:
  - **Desktop (`>= 1024px`):** Retain the fixed `248px` docked left sidebar using semantic theme surfaces and hairline right border, refined iOS-blended rounded navigation rows (`12px` radius, `44px` height), Savvist brand lockup, and clean active accent highlight in both Light and Dark themes. Hide the bottom navigation bar on desktop.
  - **Mobile & Tablet (`< 1024px`):** Hide the sidebar drawer and hamburger button completely. Render a fixed translucent frosted-glass **iOS bottom navigation bar** anchored to the bottom of the viewport (`56px` base height plus bottom safe-area inset) displaying **icons only** (no visible text labels) for all six sections in order: `Dashboard`, `Chat`, `Expenses`, `Wishlist`, `Reminders`, and `Record Logs`.
    - Every tab item must provide at least a `44px × 44px` interactive hitbox, clear accessible `aria-label` and `title` identifying the destination, and `aria-current="page"` when active.
    - Active tab icon displays the active brand accent color with a subtle soft-tinted pill/rounded backdrop behind the icon (`44px × 36px`, `12px` radius); inactive icons use the muted secondary label token with tactile pressed feedback (`scale(0.95)`).
    - Ensure the scrollable main content viewport adds sufficient bottom clearance below `1024px` so the last card or action button on any page is never obscured behind the bottom navigation bar.
- Upgrade the **Top Application Bar** into a translucent frosted iOS navigation header (`60px` desktop, `52px` + top safe-area inset on mobile `< 640px`, sticky at the top with subtle hairline bottom separator):
  - **Left zone:** Truncated single-line current page title (no hamburger menu icon below `1024px`).
  - **Right zone:**
    - **Instant Theme Toggle button:** Clean icon-only button (`40px` desktop / `44px` mobile hitbox, `10px` radius) displaying a moon icon in Light mode and a sun icon in Dark mode, with dynamic accessible label (`Switch to Dark theme` / `Switch to Light theme`). Clicking flips themes instantaneously.
    - **Base Salary trigger:** Compact outlined/grouped control displaying `PHP` amount in `tabular-nums` (or `Update Salary` when unemployed), staying single-line and compact on `375px` mobile without overflowing.
    - **`+ Add Amounts` trigger:** Primary tinted action button showing full label on desktop and compact `+ Add` (or icon + compact label) on narrow mobile without wrapping.
    - **`Log Out` trigger:** Ghost action button collapsing to an accessible icon-only `44px` touch target below `640px`.
- Add/update unit tests for the app shell and top bar (proactively stubbing all injected services, including the theme service, before component creation) verifying desktop sidebar vs mobile icon-only bottom navigation switching, active route highlighting, accessible labels on icon-only tabs, instant theme toggle interaction, and existing dialog/logout triggers.

### Edge Cases
- At `375px` viewport width with a long page title (e.g., `Record Logs`) and a large salary figure (e.g., `PHP 150,000.00`), the top bar must never wrap onto two rows or cause horizontal overflow.
- Switching viewport width dynamically across the `1024px` breakpoint must cleanly toggle between the desktop sidebar and the mobile icon-only bottom navigation without leaving an orphaned drawer backdrop.
- Combined fixed top bar (`52px`) and bottom navigation bar (`56px`) must not exceed `15%` of standard mobile viewport height (`812px`).

### Acceptance Criteria
- Desktop (`1440px`) displays the docked sidebar and frosted top bar with theme toggle; mobile (`375px`) and tablet (`768px`) display the frosted top bar (without hamburger) and the icon-only bottom navigation bar for all 6 modules.
- Clicking the theme toggle switches the entire shell between Light and Dark instantaneously.
- Every interactive control meets `40px` desktop / `44px` mobile touch target minimums with zero horizontal overflow down to `375px`.
- Frontend builds cleanly, lints cleanly, and all shell/top-bar unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 3: iOS-Blended Shared Dialogs, Mobile Bottom Sheets & Custom Controls

### What to Implement
- Upgrade Savvist's global dialog infrastructure and shared interactive controls so they embody the blended Savvist × iOS visual language and work seamlessly in both Light and Dark themes:
  - **Adaptive Modal & Mobile Bottom Sheet Presentation:**
    - On desktop and tablet (`>= 640px`): Centered elevated modal (`20px` radius, semantic elevated card surface, hairline border, theme-appropriate shadow and backdrop, width capped cleanly to viewport).
    - On mobile (`< 640px`): Form dialogs (including `Add Amounts` and `Base Salary`, plus shared dialog shell consumers) automatically present as **iOS bottom sheets** anchored to the bottom edge of the screen with `24px 24px 0 0` top corners, a centered subtle grabber bar (`36px × 5px` rounded indicator) at the top, full viewport width, maximum height capped (`88dvh`) with smooth internal body scrolling, pinned footer actions with bottom safe-area padding, and reduced-motion-safe entrance.
    - Keep `SharedDialog` (Confirmation, Alert, Warning, Error) as a crisp centered **iOS alert modal** (`20px` radius, `min(380px, calc(100vw - 32px))`) on all viewports so urgent confirmations stay unmistakably focused.
  - **Shared Dialog & Modal Shell Polish:**
    - Replace all hardcoded light colors with semantic Light/Dark tokens for header, body, hairline dividers, close button (`44px` touch target on mobile), semantic icon badges, and footer buttons.
    - Ensure destructive confirmations use the theme-appropriate danger filled CTA (`#C92A2A` Light / danger red Dark with crisp white text) and cancel actions use clean secondary styling.
  - **Custom Accessible Select (`aria-select`):**
    - Update trigger and dropdown popover to consume semantic Light/Dark tokens (`12px` radius, `44px` height on mobile / `40px`–`44px` standard, `36px` compact inline mode, elevated popover surface with hairline border, smooth keyboard navigation, visible focus ring, and high-contrast selected option highlight in both themes).
  - **Global `Add Amounts` & `Base Salary` Dialogs:**
    - Style account balance rows as clean iOS inset grouped rows separated by hairline dividers with right-aligned `tabular-nums` numeric inputs (`>= 44px` touch height on mobile).
    - Ensure the past-date warning banner uses semantic warning surface/border/text tokens readable in both Light and Dark themes.
    - Ensure all form inputs, checkboxes, validation errors, and buttons maintain WCAG AA contrast in both themes and stack cleanly to 1 column on narrow mobile.
- Add/update unit tests for `SharedDialog`, dialog shell, `aria-select`, `Add Amounts`, and `Base Salary` dialogs (with all required service mocks stubbed before component creation).

### Edge Cases
- Tall form dialogs on short mobile screens (e.g., `375px × 667px`) must scroll smoothly inside the sheet body while keeping the header and primary Save/Cancel footer reachable without pushing buttons off-screen.
- Opening a custom `aria-select` dropdown inside a dialog or near the bottom edge of a mobile viewport must keep options visible and readable in both Light and Dark themes.
- Dismissing a dialog via backdrop click or Escape key must continue working identically to existing behavior.

### Acceptance Criteria
- `SharedDialog` renders as a crisp centered iOS alert in both Light and Dark themes; form dialogs render centered on desktop and as bottom sheets on `< 640px` mobile.
- All inputs, labels, warnings, error messages, and `aria-select` popovers pass WCAG AA contrast in both Light and Dark themes with zero hardcoded white/slate flashes.
- All existing validation, submission, past-date warning, and error handling behaviors remain intact.
- Frontend builds cleanly, lints cleanly, and all dialog/control unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 4: Dashboard — Blended iOS Layout, Theme-Reactive Charts & Mobile Ergonomics

### What to Implement
- Upgrade the **Dashboard Page**, **KPI Summary Cards**, **Radial Gauges**, **Monthly Balance Trend Chart**, and **Pending Payables Panel** to the blended Savvist × iOS design system across both Light and Dark themes:
  - **Page Welcome Header & Error State:** Clean left-aligned greeting (`24px` desktop / `22px` mobile, weight `700`) and quiet metadata subtitle (`Personal financial overview · <Date>`) using semantic typography tokens, plus theme-aware error banner styling.
  - **KPI Summary Cards (`Total Fund`, `Actual Cash`, `Today's Allowance`):**
    - Replace any hardcoded light hex colors with semantic Light/Dark tokens (`16px` radius cards, crisp hairline borders, `tabular-nums` currency alignment, `Today's Allowance` given subtle focal accent tinting that reads cleanly in both Light and Dark).
    - Responsive grid: 3 equal columns on desktop (`>= 1024px`), clean 2-column or balanced wrap on tablet (`640px – 1023px`), compact single-column inset cards on mobile (`< 640px`) with comfortable padding (`16px 18px`) so key balances sit above the fold on mobile.
    - Matching theme-aware skeleton placeholders during loading.
  - **Instant Theme-Reactive Charts (Financial Health Gauge, Growth Rate Gauge, Monthly Balance Trend):**
    - Remove hardcoded hex fill colors passed from templates or fixed inside chart configurations; drive gauge tracks, gauge fills, trend line stroke, translucent area gradient, horizontal gridlines, axis label colors, center gauge typography, and hover tooltips reactively from the active theme's semantic chart tokens.
    - Switching between Light and Dark themes must update all three ApexCharts visualizations **instantaneously** with zero unreadable dark-on-dark labels, bright white tooltips in Dark mode, or broken chart layout.
    - Ensure gauges (`210px` mobile / `230px` desktop) and trend chart (`210px` mobile / `260px` desktop) resize smoothly with zero horizontal clipping at `375px`, `768px`, and `1440px`.
  - **Pending Payables Inset Grouped List:**
    - Style as an iOS inset grouped panel (`16px` radius, hairline internal dividers, unboxed `·`-separated metadata with explicit warning icon + `Past Due` text or `Incoming` text—never color alone).
    - On mobile (`< 640px`), organize each payable cleanly with title + metadata above and prominent `tabular-nums` amount + `44px`-tall `Mark Paid` button below so tapping is effortless with one thumb.
    - Maintain theme-aware loading skeletons, error banner, and calm empty state.
- Update dashboard and chart unit tests (stubbing the theme service and all dashboard data services before component creation) verifying theme-reactive chart updates, KPI rendering, loading/error/empty states, and `Mark Paid` workflow.

### Edge Cases
- Very large balances (e.g., `PHP 12,345,678.90`) must not overflow KPI cards or Pending Payables rows on a `375px` screen.
- When trend data is empty or fails to load, the empty state and error banner must remain crisp and legible in both Light and Dark themes.
- Toggling themes while the dashboard is already rendered must update every chart tooltip, axis label, and radial track immediately without requiring a route change or reload.

### Acceptance Criteria
- Every dashboard section (Header, KPIs, Gauges, Balance Trend, Pending Payables) renders cleanly in both Light and Dark themes with zero hardcoded single-theme colors.
- All three charts switch between Light and Dark palettes instantaneously and show zero clipping down to `375px`.
- Marking a pending payable as paid continues to work end-to-end and refreshes dashboard metrics.
- Frontend builds cleanly, lints cleanly, and all dashboard/chart unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 5: Expenses Module — iOS Grouped Workspace, Mobile Ergonomics & Dual Theme

### What to Implement
- Upgrade the **Expenses Page**, **Expense List Item Cards**, and **Expense Add/Edit Dialog** to the blended Savvist × iOS design system across Light and Dark themes while strictly preserving the **unified single-column non-split list** and **compact month text labels**:
  - **iOS Segmented Filter & Toolbar:**
    - Style the filter control (`All`, `Active This Month`, `Off-Cycle`) as an authentic iOS segmented control using semantic secondary grouped track and elevated active segment surface (`12px` outer radius, `9px` active segment radius, `>= 44px` tap height on mobile).
    - On mobile (`< 640px`), stack the toolbar cleanly: full-width equal-segment filter control and a prominent `44px`-tall `+ Add Expense` CTA button (zero awkward wrapping or cramped buttons).
  - **Summary Metric Strip:**
    - Render `Monthly Recurring`, `Due This Month`, and `Total Expenses` inside an iOS inset grouped card (`16px` radius, `tabular-nums` currency alignment) using semantic dividers—3 columns on desktop/tablet, compact responsive 2-over-1 or clean stacked rows on `< 640px` with zero truncation.
  - **Unified Expense Cards (Single Column — Do Not Split into Columns):**
    - Apply semantic Light/Dark card tokens (`16px` radius, hairline border, tactile hover/tap states) and preserve compact month text labels (`Every month` or concise comma-separated abbreviated months) plus unboxed cycle status (`Active this month` / `Off-cycle`).
    - On mobile (`< 640px`), separate the top title/metadata block from the bottom amount + `Edit`/`Delete` action row with a hairline divider, ensuring `Edit` and `Delete` meet `44px` touch targets and `Delete` routes through `SharedDialog`.
  - **Expense Add/Edit Dialog (Mobile Bottom Sheet):**
    - Adapt into the Task 3 mobile bottom-sheet layout below `640px` while staying centered on desktop/tablet.
    - Theme month-selection chips, form fields, helper caption (`Leave all unselected for a monthly recurring expense`), and submit/cancel controls for WCAG AA contrast in both Light and Dark themes, with comfortable touch spacing (`>= 44px` tap height on mobile).
  - **States:** Ensure loading skeletons, inline error banner, and empty state (`+ Add Expense` CTA) adapt seamlessly to both Light and Dark themes.
- Update Expenses page, item card, and dialog unit tests (proactively stubbing required services before component creation).

### Edge Cases
- Expenses with many selected months (e.g., 8–10 specific months) must wrap or summarize cleanly inside metadata text without pushing the amount off-screen at `375px`.
- Switching filters while in Dark mode must keep active segment contrast clear and instantaneous.

### Acceptance Criteria
- Expenses remains a single unified non-split list with compact month labels and full Light/Dark theme support.
- Segmented filter, summary strip, cards, and mobile bottom-sheet dialog work smoothly with zero horizontal overflow at `375px`, `768px`, and `1440px`.
- Create, edit, filter, and `SharedDialog`-confirmed delete workflows pass without regressions.
- Frontend builds cleanly, lints cleanly, and all expenses unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 6: Wishlist Module — Unified iOS Grouped Workspace, Mobile Controls & Dual Theme

### What to Implement
- Upgrade the **Wishlist Page**, **Wishlist Item Cards**, and **Wishlist Add/Edit Dialog** so they share the **exact same blended Savvist × iOS layout anatomy, segmented control, summary strip, card geometry, and Light/Dark token system** as the Expenses module—strictly as a **single unified non-split list**:
  - **iOS Segmented Filter & Toolbar:**
    - Style `All`, `Active`, and `Purchased` using the identical iOS segmented control styling (`>= 44px` mobile touch height, full-width on `< 640px`) paired with a clean `+ Add Wishlist` primary CTA (`44px` tall on mobile).
  - **Summary Metric Strip:**
    - Render `Active Wishlist` (sum + count), `Purchased` (sum + count), and `Total Planned` inside the unified `16px`-radius iOS grouped summary card with `tabular-nums` alignment and clean mobile stacking below `640px`.
  - **Unified Wishlist Cards (Single Column — Do Not Split into Columns):**
    - Apply semantic Light/Dark card surfaces (purchased items adopt the subtle muted grouped surface token with softened text contrast that still satisfies legibility in both Light and Dark modes).
    - Refine the circular purchase status toggle into an iOS-style checklist button: crisp `24px` visual circle wrapped in a `44px × 44px` mobile tap target (green filled check when purchased, clean hairline ring when active).
    - Keep item description clamped cleanly to 2 lines and metadata unboxed (`·`-separated status + priority cue such as `ASAP` in semantic warning text, never boxed pills).
    - **Mobile Card Control Bar (`< 768px`):** Separate cleanly beneath a hairline divider showing the `tabular-nums` `PHP` amount, flexible compact Priority selector (`aria-select`), and touch-friendly `44px` `Mark Purchased`/`Undo`, `Edit`, and `Delete` (via `SharedDialog`) actions without horizontal crowding or two-line button label wrapping at `375px`.
  - **Wishlist Add/Edit Dialog (Mobile Bottom Sheet):**
    - Present as a bottom sheet on `< 640px` and centered modal on `>= 640px`, fully themed in Light and Dark with responsive Amount + Priority stacking.
  - **States:** Theme-aware loading skeletons, error banner, and filter-specific empty states (`All`, `Active`, `Purchased`).
- Update Wishlist page, item card, and dialog unit tests (stubbing all required services before component creation).

### Edge Cases
- Long wishlist item names and multi-sentence descriptions must never push the purchase toggle, amount, or priority selector out of bounds at `375px`.
- Changing an item's priority inline via `aria-select` on mobile must open cleanly without overlapping or clipping behind the bottom navigation bar.

### Acceptance Criteria
- Wishlist matches Expenses' unified Savvist × iOS visual design across Light and Dark themes with zero column splitting.
- Filtering, inline priority changes, circular purchase toggle, mark purchased/undo, create, edit, and `SharedDialog`-confirmed delete all function end-to-end.
- Zero horizontal overflow and `>= 44px` mobile touch targets verified down to `375px`.
- Frontend builds cleanly, lints cleanly, and all wishlist unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 7: Reminders Module — iOS Redesign, Mobile Segment Switcher & Dual Theme

### What to Implement
- Redesign the **Reminders & Commitments Page**, **Reminder Cards**, and all **four Reminder Dialogs** (`Create/Edit Reminder`, `Record Payment`, `Reschedule Due Date`, `Add Note`) to align completely with Savvist's blended iOS design system and semantic Light/Dark tokens:
  - **Page Header, Status Filter & Primary Action:**
    - Replace raw Material toggle-group styling with the unified iOS segmented status filter (`All`, `Pending`, `Done`, `Cancelled`) that scrolls or fits cleanly on mobile without wrapping, paired with a clean `+ Add Reminder` primary CTA (`44px` mobile touch height).
    - Display Payables and Receivables summary totals formatted consistently with `PHP` (or user currency) and `tabular-nums`.
  - **Responsive Payables / Receivables Layout:**
    - **Desktop (`>= 1024px`):** Preserve the side-by-side two-column `Payables` and `Receivables` workspace inside clean `16px`-radius iOS grouped containers with unified headers, live item counts (rendered cleanly, not garish pills), remaining balance totals, and quick-add buttons.
    - **Mobile & Tablet (`< 1024px`):** Introduce a prominent full-width **iOS Segmented Switcher** (`Payables (<count>)` | `Receivables (<count>)`) at the top of the workspace so mobile users view one focused list at a time without excessive vertical scrolling, showing that section's remaining total and quick-add button cleanly above the cards.
  - **Reminder Cards:**
    - Eliminate hardcoded light backgrounds/borders and apply semantic Light/Dark tokens, `16px` radius, hairline dividers, unboxed `·`-separated metadata (due date, counterparty, remaining vs total amount in `tabular-nums`, status text with explicit icon/text cue—never color alone), clean expandable/readable payment & note history sections without nested card-in-card clutter, and `44px` mobile action targets.
    - Route all destructive, mark-done, or cancel confirmations through `SharedDialog`.
  - **All 4 Reminder Dialogs:**
    - Apply the Task 3 adaptive modal / mobile bottom-sheet pattern (`< 640px` bottom sheet with grabber and safe-area footer; `>= 640px` centered modal) and full Light/Dark semantic tokens across `Create/Edit`, `Record Payment`, `Reschedule`, and `Note` dialogs, preserving all validation rules and duplicate-submit protection.
  - **States:** Replace plain text loading indicators with clean theme-aware skeleton cards, plus clear error banner and inviting empty states per column/segment.
- Update Reminders page, card, and dialog unit tests (proactively stubbing all required service mocks before component creation), including tests for the mobile Payables/Receivables segment switcher.

### Edge Cases
- Switching between `Payables` and `Receivables` on mobile while a status filter (e.g., `Pending`) is active must preserve the active status filter and display accurate filtered counts on both segments.
- Cards with multiple partial payments, rescheduled due dates, and notes must remain clean, readable, and non-overflowing at `375px` in both Light and Dark themes.

### Acceptance Criteria
- Reminders visually matches the rest of Savvist's blended iOS Light/Dark design system across all viewports.
- Desktop shows side-by-side Payables and Receivables; mobile/tablet switches cleanly between them via an iOS segmented control with zero horizontal overflow at `375px`.
- All 4 dialogs render as bottom sheets on mobile and work cleanly in both Light and Dark themes.
- Frontend builds cleanly, lints cleanly, and all reminders unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 8: Chat & Record Logs — iOS Mobile Ergonomics, Responsive Log Cards & Dual Theme

### What to Implement
- **1. Chat Workspace (iOS Messages-Inspired Blend & Dual Theme):**
  - Apply semantic Light/Dark tokens across the sessions sidebar (`268px` desktop), mobile sessions slide-over drawer/sheet (`< 768px`), mobile chat sub-header (`48px` translucent bar with sessions toggle and truncated title), message thread, and composer.
  - **Message Bubbles & Rich Content:**
    - User messages: right-aligned iOS-inspired accent bubble (`#0066D6` Light / `#0A74E8` Dark with `#FFFFFF` text, `18px 18px 4px 18px` radius).
    - Assistant messages: left-aligned elevated card bubble (`18px 18px 18px 4px` radius, semantic elevated surface + hairline border, crisp primary text).
    - Ensure rendered markdown elements (tables with sticky headers, zebra striping, right-aligned `tabular-nums` numeric columns, inline code, code blocks, blockquotes, links, and collapsible reasoning/tool-steps accordions) are completely legible in **both** Light and Dark themes with horizontal scroll wrappers for wide tables on mobile.
    - Theme empty-state welcome heading and clickable starter prompt cards cleanly for both Light and Dark themes (`>= 44px` tap height on mobile).
  - **Mobile Composer Clearance (Critical):**
    - Anchor the translucent message composer cleanly **above** the mobile fixed icon-only bottom navigation bar below `1024px` (so the input and circular iOS-style send button are never covered by the bottom tab bar), keeping smooth scrolling inside the message thread and `44px` touch targets on send/retry/session controls.
    - Keep session rename/delete actions accessible on touch devices without requiring hover, routing delete confirmations through `SharedDialog`.
- **2. Record Logs Workspace (Framed Desktop Grid + Mobile iOS Inset Card List):**
  - Wrap Record Logs in Savvist's standard centered workspace container (`max-width: 1240px`) with a clean header subtitle, live `tabular-nums` record count, scrollable/segmented Record Type filter (`All`, `Cash`, `Savings`, `Credit`, `Expense`, `Wishlist`), and a compact search input (`>= 44px` tall on mobile) using semantic Light/Dark tokens.
  - **Desktop & Tablet (`>= 768px`):** Render the existing data grid inside a framed `16px`-radius semantic card container styled cleanly for **both** Light and Dark themes (header surface, text color, hairline row borders, subtle row hover, right-aligned `tabular-nums` amounts).
  - **Mobile (`< 768px`):** Render an iOS inset grouped **mobile card/row list** (hiding the wide horizontal grid on narrow screens) where each log row displays the record name, unboxed `·`-separated metadata (record type + formatted date), and right-aligned `tabular-nums` `PHP` amount inside clean hairline-separated rows—eliminating awkward horizontal table scrolling on smartphones.
  - Include theme-aware loading skeletons, error state, and clear empty state (`No matching records found.`).
- Update Chat and Record Logs unit tests (stubbing all required services before component creation), including tests for Record Logs filtering/search and responsive mobile list rendering.

### Edge Cases
- Very long assistant markdown tables or unbroken URLs inside Chat must scroll horizontally inside their own container rather than widening the entire mobile viewport.
- When opening the mobile virtual keyboard in Chat or scrolling to the bottom of a long conversation, the latest message and composer must remain accessible without overlapping the bottom tab bar.
- Switching Light/Dark theme while viewing the Record Logs data grid must immediately restyle grid headers, rows, borders, and text without requiring a reload.

### Acceptance Criteria
- Chat sessions, message thread, markdown tables, reasoning accordions, retry, and composer work smoothly in both Light and Dark themes with zero overlap against the mobile bottom tab bar at `375px`.
- Record Logs displays a cleanly themed framed data grid on desktop/tablet and a readable, filterable iOS grouped list on mobile (`< 768px`) with zero horizontal overflow.
- Frontend builds cleanly, lints cleanly, and all chat and record-logs unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 9: Authentication Views, Documentation & Cross-Viewport Dual-Theme Audit

### What to Implement
- **1. Authentication Views (`Sign In`, `Create Account`, `Forgot Password`, `Confirm Email`, `Reset Password`):**
  - Migrate all five authentication views to the blended Savvist × iOS Light/Dark token system (grouped canvas with subtle top radial brand tint tuned appropriately for both Light and Dark modes, elevated `20px`-radius auth card, Savvist brand lockup, crisp `12px`-radius form fields, semantic error/success banners, full-width `44px` primary CTA, and balanced footer links).
  - Add an unobtrusive top-right **Instant Theme Toggle** icon button (`44px` touch target) on the authentication shell/views so signed-out users can also switch instantaneously between Light and Dark themes, respecting safe-area top inset on mobile.
  - Ensure comfortable mobile spacing (`16px` outer padding, zero clipping on short mobile screens with vertical scroll support when the keyboard opens).
- **2. Project Documentation Update:**
  - Update relevant project architecture and overview documentation so the new mobile iOS-blended layout (icon-only bottom navigation bar, mobile bottom sheets, responsive Record Logs/Reminders patterns) and extensible Light/Dark Theme Template architecture are accurately described.
- **3. Final Cross-Viewport & Dual-Theme Verification Audit:**
  - Audit **every route** (`Sign In`, `Create Account`, `Forgot Password`, `Confirm Email`, `Reset Password`, `Dashboard`, `Chat`, `Expenses`, `Wishlist`, `Reminders`, `Record Logs`, plus every dialog/sheet) across **both Light and Dark themes** and **three viewports (`1440px` desktop, `768px` tablet, `375px` mobile)**:
    - Confirm theme defaults to Light on fresh storage, persists across reload without white flash in Dark mode, and flips instantaneously across every DOM element, Material control, overlay, and chart with zero leftover hardcoded single-theme colors.
    - Confirm zero horizontal overflow and zero clipped text/buttons at `375px`, `768px`, and `1440px`.
    - Confirm icon-only bottom navigation bar works cleanly below `1024px`, desktop sidebar works at `>= 1024px`, and bottom viewport clearance prevents obscured content.
    - Confirm WCAG AA contrast in both themes, visible `focus-visible` keyboard rings, `tabular-nums` currency alignment, zero-pill metadata restraint, `40px` desktop / `44px` mobile touch targets, and `SharedDialog` usage for all alerts/confirmations.
  - Run full frontend build, linter, and complete unit test suite, resolving any warnings or regressions.

### Edge Cases
- Toggling themes on an authentication page and then signing in must carry the selected theme seamlessly into the authenticated app shell without flashing or resetting to Light.
- Long error or confirmation messages on `Confirm Email` and `Reset Password` screens must wrap gracefully inside the auth card on `375px` mobile screens.

### Acceptance Criteria
- All 5 authentication views render cleanly in both Light and Dark themes down to `375px` and include instantaneous theme toggling.
- Project documentation accurately reflects the shipped mobile iOS-blended UI and Light/Dark theme template architecture.
- Every route and dialog passes cross-viewport (`1440px`, `768px`, `375px`) and dual-theme (Light & Dark) verification with zero horizontal overflow, zero contrast failures, and instantaneous theme switching.
- Full frontend build, lint check, and entire unit test suite pass cleanly with zero regressions.
- Mark this task `[DONE]` and **STOP**.
