# Savvist — Full UI Redesign & Responsive Polish Task Plan

> **Target Coding Agent:** `gemini-3.5-flash-lite` (Free Tier) — One task per fresh session.

---

## Agent Rules (Follow Strictly)

1. **One task per session:** Read this document from top to bottom and pick the **first** task whose title does **not** start with `[DONE]`.
2. **Focus on this task only:** Do not work ahead, do not refactor unrelated backend modules, and preserve all existing business logic, API contracts, routes, and reactive state flows.
3. **Core Product & Engineering Rules (apply across all tasks):**
   - Follow the **Design System Specification** below strictly so every screen, card, spacing rhythm, corner radius, and color stays consistent across sessions.
   - Use Savvist's existing styling stack (pure SCSS with CSS custom properties and Angular Material M3 theming — do not introduce utility CSS frameworks).
   - Keep all confirmations, warnings, and alerts routed through Savvist's existing shared dialog standard rather than ad-hoc modals or browser alerts.
   - Keep components standalone, zoneless-compatible (signals), and `OnPush`.
   - Whenever introducing or updating service calls or reactive hooks on component initialization, ensure all required service mocks are stubbed in the corresponding unit tests before component creation.
   - Maintain WCAG AA contrast (at least 4.5:1 for normal text, 3:1 for large text), visible keyboard focus outlines, and at least `40px` touch targets on desktop (`44px` on mobile).
4. **Verify before finishing:** Make sure the frontend compiles cleanly, lints cleanly, and all relevant unit tests pass.
5. **Mark `[DONE]` and STOP:** When the current task is complete and verified, update **only** that task's title in this document by adding `[DONE]` right before the task title (for example: `## [DONE] Task 1: ...`). **Stop immediately and do not proceed to the next task.**

---

## Design System Specification (Single Source of Truth)

Every task in this plan must adhere to the exact visual tokens, measurements, and interaction patterns below.

### 1. Color Palette (60–30–10 Light Finance Theme)
- **Canvas & Surfaces (60% neutral canvas / 30% structural surfaces):**
  - App Canvas Background: `#F8FAFC`
  - Primary Card / Elevated Surface: `#FFFFFF`
  - Subtle Secondary Surface (sidebar, inactive filter tracks, table headers, hover fills): `#F1F5F9`
  - Sidebar Navigation Surface: `#F4F7FE` (soft cool ice tint preserving Savvist's brand heritage)
  - Subtle Hover Surface (cards/rows/buttons): `#F8FAFC` or `#EFF6FF` (for primary-tinted interactions)
  - Hairline Border (default card/panel edge): `#E2E8F0`
  - Hairline Divider (internal row/header/footer separator): `#F1F5F9`
  - Strong Input / Hover Border: `#CBD5E1`
- **Typography Colors:**
  - Primary Heading & Body Text: `#0F172A`
  - Secondary Body Text: `#475569`
  - Muted Metadata & Captions: `#64748B`
  - Disabled / Placeholder Text: `#94A3B8`
- **Brand Primary Accent (10% accent budget — primary CTAs, active nav, focused inputs):**
  - Primary Accent: `#2563EB`
  - Primary Hover: `#1D4ED8`
  - Primary Active / Pressed: `#1E40AF`
  - Primary Soft Tint (active nav background, subtle icon badge fill): `#EFF6FF`
  - Primary Soft Border: `#BFDBFE`
  - Focus Ring: `0 0 0 3px rgba(37, 99, 235, 0.18)`
- **Semantic Status Colors (always paired with explicit text or icon — never color alone):**
  - Success / Paid / Purchased / Healthy: Text `#15803D`, Icon `#16A34A`, Soft Surface `#F0FDF4`, Soft Border `#BBF7D0`
  - Warning / ASAP / Due Soon / Moderate: Text `#B45309`, Icon `#D97706`, Soft Surface `#FFFBEB`, Soft Border `#FDE68A`
  - Danger / Overdue / Delete / Error: Text `#B91C1C`, Icon `#DC2626`, Soft Surface `#FEF2F2`, Soft Border `#FECACA`

### 2. Typography Scale & Numeric Discipline
- **Font Family:** Clean geometric/neo-grotesque sans-serif (`Plus Jakarta Sans` loaded cleanly with system sans fallback; keep Roboto only as fallback).
- **Type Scale:**
  - Page Greeting / Hero Heading: `24px` (`20px` on mobile), weight `700`, line-height `1.25`, letter-spacing `-0.02em`
  - Top Bar Page Title / Section Heading: `18px`, weight `600`, line-height `1.3`, letter-spacing `-0.01em`
  - Card Title / Item Name: `15px–16px`, weight `600`, line-height `1.35`
  - Primary Body / Table Cell: `14px`, weight `400`, line-height `1.5`
  - Button / Nav / Tab Label: `14px`, weight `500–600`, line-height `1.2`, single-line (no two-line wrapping)
  - Metadata / Captions / Table Headers: `12px–13px`, weight `400–500`, line-height `1.4`
  - KPI Primary Monetary Figure: `28px–30px` (`24px` on mobile), weight `700`, line-height `1.15`, letter-spacing `-0.02em`
  - Card / Row Monetary Figure: `15px–16px`, weight `600`, line-height `1.3`
- **Tabular Numerals (Mandatory):** Every currency value (`PHP ...`), percentage, date count, and table numeric cell must enforce `tabular-nums` so digits align cleanly.

### 3. Spacing, Border Radius & Elevation Scale
- **Spacing Scale (4px base unit):** `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`.
- **Page Viewport Padding:**
  - Desktop (`>= 1024px`): `24px 32px`
  - Tablet (`640px – 1023px`): `20px 24px`
  - Mobile (`< 640px`): `16px`
- **Content Max Widths:**
  - Dashboard & Record Logs: `1240px` centered
  - Wishlist & Expenses (Unified Single-List Workspace): `1040px` centered
  - Chat Message Thread & Composer: `800px` centered
  - Authentication Cards: `440px` centered
- **Corner Radius Scale:**
  - Small controls / compact badges / inline buttons: `8px`
  - Standard buttons, inputs, segmented filter containers, nav items: `10px`
  - Standard item cards & summary strips: `12px`
  - Major dashboard panels, chart cards, table containers: `14px`
  - Modals / Dialogs & Auth cards: `16px`
  - Circular icon toggles / avatars: `9999px`
- **Single-Elevation Discipline (No heavy shadows, no cards nested inside cards, no thick left accent borders):**
  - Default cards & panels: flat `#FFFFFF` with `1px solid #E2E8F0` border and subtle elevation `0 1px 2px rgba(15, 23, 42, 0.04)`.
  - Interactive card hover: border transitions to `#CBD5E1` with subtle shadow `0 4px 12px rgba(15, 23, 42, 0.06)`.
  - Modals / Dialogs: `0 20px 40px -12px rgba(15, 23, 42, 0.18)` with backdrop `rgba(15, 23, 42, 0.45)`.
  - Separate internal card sections with `1px solid #F1F5F9` hairline dividers and generous whitespace rather than nested bordered boxes.
- **Metadata Restraint:** Avoid wrapping static metadata (dates, statuses, month labels, priorities) in heavy colored pill boxes. Render metadata as clean inline text separated by middle dots (`·`) with subtle semantic color + text/icon cues where status matters.

### 4. Motion & Responsive Breakpoints
- **Transitions:** `150ms–200ms cubic-bezier(0.16, 1, 0.3, 1)` for color, border, background, opacity, and transform only. Respect `prefers-reduced-motion`.
- **Breakpoints:**
  - Mobile: `< 640px`
  - Tablet: `640px – 1023px`
  - Desktop: `>= 1024px`
  - Wide Desktop: `>= 1280px`

---

## [DONE] Task 1: Global Design Tokens, Typography & Surface Foundation

### What to Implement
- Define Savvist's global CSS custom properties for the full color palette, typography scale, spacing scale, border-radius scale, border colors, subtle shadows, focus-visible ring, and transition timing matching the **Design System Specification**.
- Load and configure `Plus Jakarta Sans` (weights `400`, `500`, `600`, `700`) as the primary UI typeface with clean sans-serif fallbacks, and update the global Angular Material M3 theme typography and light surface configuration so default body background is `#F8FAFC` instead of black (`#000000`) and primary text is `#0F172A`.
- Establish global utility/baseline rules for:
  - Consistent `focus-visible` keyboard outline (`2px solid #2563EB` with `2px` offset or `0 0 0 3px rgba(37, 99, 235, 0.18)`).
  - Clean, unobtrusive custom scrollbars (`6px` width, transparent track, `#CBD5E1` thumb darkening to `#94A3B8` on hover).
  - Shared tabular-numeral styling, reusable subtle error banner styling (`#FEF2F2` background, `1px solid #FECACA` border, `#B91C1C` text, `10px` radius, `12px 16px` padding), and skeleton shimmer animation respecting `prefers-reduced-motion`.
  - Clean Material button and form-field baseline overrides (consistent `10px` corner radius on filled/outlined buttons and form inputs, single-line button labels without wrapping).

### Acceptance Criteria
- Global design tokens are available across the entire frontend with no black body flash or broken Material theming.
- All existing pages render cleanly with the updated typography and light canvas without regressions.
- Frontend builds, lints cleanly, and all existing unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 2: Responsive App Shell (Sidebar Navigation & Top Bar)

### What to Implement
- Redesign the **Left Navigation Sidebar**:
  - Desktop (`>= 1024px`): Fixed `248px` wide side drawer with `#F4F7FE` background and a crisp `1px solid #E2E8F0` right border (remove the heavy Material elevation shadow and dark container border).
  - Mobile & Tablet (`< 1024px`): Automatically switches to a slide-over overlay drawer (`over` mode) closed by default, with a smooth backdrop; clicking any navigation item automatically closes the drawer on `< 1024px`.
  - Top Brand Lockup (`padding: 20px 20px 16px`): Displays a crisp Savvist brand mark (clean rounded `32px × 32px` `#2563EB` icon badge with subtle wallet/spark icon + `Savvist` wordmark at `18px` weight `700` `#0F172A`), separated from navigation links by a subtle `1px solid #E2E8F0` bottom divider.
  - Navigation List (`padding: 16px 12px`, `4px` vertical gap): Each navigation item (`Dashboard`, `Chat`, `Expenses`, `Wishlist`, `Record Logs`, and `Reminders` if present) is a full-width single-line button (`height: 44px`, `padding: 0 12px`, `10px` radius, `12px` icon-to-label gap) with a clear Material icon (`20px`) for every module rather than only a chevron on the active item:
    - Inactive state: `#475569` text & icon, transparent background; hover transitions to `#E8EEFC` background and `#0F172A` text.
    - Active state: `#EFF6FF` (or crisp `#FFFFFF` with `1px solid #DBEAFE` and subtle shadow `0 1px 2px rgba(15, 23, 42, 0.05)`), `#1D4ED8` weight `600` text & icon.
- Redesign the **Top Application Bar**:
  - Height `64px` on desktop (`56px` on mobile `< 640px`), `#FFFFFF` background, `1px solid #E2E8F0` bottom border (no heavy drop shadow), horizontal padding `24px` desktop (`16px` mobile).
  - Left zone: Hamburger menu icon button (`40px × 40px`, visible only below `1024px`) + current page title (`18px` desktop / `16px` mobile, weight `600`, `#0F172A`, single-line truncated if narrow).
  - Right zone (`gap: 8px` desktop, `6px` mobile):
    - Base Salary button: clean subtle outlined control (`height: 36px`, `padding: 0 12px`, `8px` radius, `1px solid #E2E8F0`, `#F8FAFC` background on hover) displaying `PHP XX,XXX.XX` in `tabular-nums` (or `Update Salary` with edit icon when unemployed). On narrow mobile (`< 480px`), keep compact without wrapping.
    - `+ Add Amounts` button: clean tonal primary action (`height: 36px`, `padding: 0 14px`, `8px` radius, `#EFF6FF` background, `#1D4ED8` weight `600` text, hover `#DBEAFE`). On `< 640px`, shorten label cleanly or keep single-line without overflowing.
    - `Log Out` button: subtle ghost icon/text button (`height: 36px`, `8px` radius, `#475569` text, hover `#FEF2F2` background and `#B91C1C` text); collapses to an icon-only `36px × 36px` button with accessible `aria-label` below `640px`.
- Ensure the main content viewport area uses `#F8FAFC` background with smooth vertical scrolling and zero horizontal overflow at `375px`, `768px`, and `1440px`.

### Acceptance Criteria
- Sidebar collapses cleanly into a toggleable slide-over drawer below `1024px` and stays docked on desktop.
- Top bar never wraps or overflows horizontally down to `375px` viewport width.
- All existing navigation actions, salary dialog, Add Amounts dialog, and logout confirmation continue working.
- Frontend builds, lints cleanly, and shell/top-bar unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 3: Shared Dialogs, Form Controls & Global Modals Redesign

### What to Implement
- Standardize the visual styling of Savvist's shared dialog shell, shared confirmation/alert dialog (`SharedDialog`), custom accessible select control (`aria-select`), and the two global top-bar dialogs (`Add Amounts / Create Entry` dialog and `Base Salary / User Profile` dialog):
  - **Modal Container Geometry:** `16px` border-radius, `#FFFFFF` surface, `0 20px 40px -12px rgba(15, 23, 42, 0.18)` shadow, backdrop `rgba(15, 23, 42, 0.45)`. Responsive width capping (`min(540px, calc(100vw - 32px))` for form dialogs; `min(420px, calc(100vw - 32px))` for confirmation/alert dialogs) so dialogs never clip off-screen on mobile.
  - **Consistent Header / Body / Footer Structure:**
    - Header: `padding: 20px 24px 16px`, title `18px` weight `600` `#0F172A`, subtle `36px × 36px` rounded close icon button (`#64748B`, hover `#F1F5F9` / `#0F172A`), separated from body by `1px solid #F1F5F9`.
    - Body: `padding: 20px 24px`, vertical spacing `16px` between form controls, responsive 2-column form rows stacking to 1 column below `560px` (`gap: 16px`).
    - Footer Actions: `padding: 16px 24px`, `1px solid #F1F5F9` top border, right-aligned buttons with `10px` gap, `height: 40px`, `padding: 0 18px`, `10px` border-radius. Primary confirm/save uses `#2563EB` (`#DC2626` for destructive confirmations); cancel uses subtle outlined or ghost styling (`#475569`).
  - **Shared Dialog Icon Treatment:** Place the semantic icon (`Confirmation`, `Alert`, `Warning`, `Error`) inside a refined `44px × 44px` soft-tinted circular or `12px`-rounded badge using the semantic palette (`#EFF6FF`/`#2563EB`, `#FFFBEB`/`#D97706`, `#FEF2F2`/`#DC2626`), with clear `15px` body message (`#475569`, line-height `1.5`).
  - **Custom Select Control (`aria-select`):** Match standard form field visual language: `height: 44px` (or `36px` in compact inline card mode), `#FFFFFF` background, `1px solid #CBD5E1` border, `10px` radius (`8px` compact), `#0F172A` `14px` text, subtle chevron icon, azure focus ring on focus, and crisp dropdown popover (`#FFFFFF`, `1px solid #E2E8F0`, `10px` radius, `padding: 4px`, option items `8px` radius with `#F1F5F9` hover and `#EFF6FF`/`#1D4ED8` selected state).
  - **Add Amounts & Base Salary Dialogs:** Polish account balance rows with clean `1px solid #E2E8F0` `10px`-radius cards or hairline-separated rows, tabular numeric alignment on balance inputs, clear warning banner when editing a past date (`#FFFBEB` surface, `#FDE68A` border, `#B45309` text), and clean checkbox + input spacing on the Base Salary dialog.

### Acceptance Criteria
- All shared and global dialogs render with unified spacing, `16px` corners, crisp dividers, and zero clipping at `375px` width.
- Every dialog retains all existing validation, submission, past-date warning, and error handling behaviors.
- Frontend builds, lints cleanly, and dialog/select unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 4: Dashboard Redesign — Page Header, KPI Summary Cards & Financial Gauges

### What to Implement
- Redesign the top two tiers of the **Dashboard Page** inside a centered responsive container (`max-width: 1240px`, padding `24px 32px` desktop / `20px 24px` tablet / `16px` mobile, vertical section gap `24px`):
- **1. Page Welcome Header:**
  - Clean left-aligned greeting (`Welcome back, <DisplayName>`, `24px` desktop / `20px` mobile, weight `700`, `#0F172A`, letter-spacing `-0.02em`).
  - Directly underneath (`4px` gap): subtle formatted current date & context subtitle (e.g., `Personal financial overview · <Formatted Local Date>`, `14px`, `#64748B`).
  - Inline error banner (matching Design System danger styling) if summary fails to load.
- **2. Executive KPI Summary Row (3 Cards):**
  - Responsive CSS Grid: `3` equal columns `>= 1024px`, `2` columns `640px – 1023px` (third card spans full width or flows cleanly), `1` column `< 640px`, `gap: 16px` (`20px` on desktop).
  - Redesign the computed amount KPI card component to replace the oversized `180px`/`400px` centered plain boxes:
    - Card geometry: `#FFFFFF` surface, `1px solid #E2E8F0` border, `14px` radius, `padding: 20px 24px`, `min-height: 128px`, subtle shadow `0 1px 2px rgba(15, 23, 42, 0.04)`, smooth hover border `#CBD5E1`.
    - Left-aligned structured layout (not vertically centered floating text):
      - Top row: Metric label (`Total Fund`, `Actual Cash`, `Today's Allowance`) at `13px` weight `500` `#64748B` on the left; refined `36px × 36px` rounded (`10px`) soft-tinted icon container on the right (wallet/account balance icon in `#EFF6FF`/`#2563EB`, cash icon in `#F0FDF4`/`#16A34A`, allowance/calendar-today icon in `#EFF6FF`/`#1D4ED8`).
      - Middle row (`margin-top: 12px`): Prominent `PHP` currency figure with muted `PHP` prefix (`15px` weight `500` `#64748B`, `margin-right: 6px`) and bold amount (`28px` desktop / `24px` mobile, weight `700`, `#0F172A`, `tabular-nums`, letter-spacing `-0.02em`).
      - Bottom row (`margin-top: 6px`): Quiet 1-line descriptor (`12px` `#64748B`, e.g., `Combined balance across accounts`, `Liquid cash on hand`, `Recommended daily spend limit`).
    - Give **Today's Allowance** subtle visual hierarchy as the primary daily focal anchor (e.g., soft `1px solid #BFDBFE` border or subtle `#F8FAFF` surface tint and `#1D4ED8` amount highlight) while keeping all three cards balanced.
    - Render clean animated skeleton placeholders matching the exact `128px` card height while summary data is loading.
- **3. Financial Health & Growth Rate Gauges Row (2 Cards):**
  - Responsive CSS Grid: `2` equal columns `>= 768px`, `1` column `< 768px`, `gap: 20px`.
  - Each gauge card (`#FFFFFF`, `1px solid #E2E8F0`, `14px` radius, `padding: 20px 24px`) contains:
    - Card Header Row: Title (`Financial Health` / `Growth Rate`, `16px` weight `600`, `#0F172A`) + quiet 1-line subtitle (`13px` `#64748B`) on the left, and a clean semantic status label on the right (e.g., `Strong` / `Steady` / `Needs Focus` in semantic text color — no heavy pill boxes).
    - Refined Radial Gauge (`height: 230px` desktop, `210px` mobile): Smooth open-arc radial bar with `#E2E8F0` track, cohesive Savvist fill color (`#2563EB` for Financial Health, `#10B981` for Growth Rate — removing the harsh dark-to-lime default gradient), rounded stroke caps, and crisp center typography (`32px` weight `700` `#0F172A` `tabular-nums` percentage + `13px` `#64748B` label).
    - Clean loading skeleton state while summary is loading.

### Acceptance Criteria
- KPI cards display `PHP` currency formatting with `tabular-nums`, refined proportions, and crisp visual hierarchy across desktop, tablet, and mobile.
- Both radial gauges render cleanly without clipping or horizontal overflow at any viewport size.
- Loading and error states work gracefully and all existing dashboard unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 5: Dashboard Redesign — Monthly Balance Trend & Pending Payables Panel

### What to Implement
- **1. Monthly Balance Trend Card (Row 3 of Dashboard):**
  - Surface the existing dashboard trend data in a sleek full-width card (`#FFFFFF`, `1px solid #E2E8F0`, `14px` radius, `padding: 20px 24px`) positioned between the Gauges row and the Pending Payables panel.
  - Card Header: Title `Balance Trend` (`16px` weight `600`, `#0F172A`) + quiet subtitle (`Monthly balance progression`, `13px` `#64748B`).
  - Line / Area Chart (`height: 260px` desktop, `220px` mobile): Smooth `#2563EB` stroke (`2.5px` width), subtle translucent azure vertical area fill (`rgba(37, 99, 235, 0.10)` fading to `0`), muted horizontal gridlines (`#F1F5F9`), `12px` `#64748B` axis labels with formatted `PHP` values on the y-axis, and clean light tooltip with `tabular-nums`.
  - Include clean loading skeleton, subtle error banner on trend error, and a quiet empty state (`Record daily balances to visualize your monthly trend.`) when no trend points exist.
- **2. Pending Payables Action Panel (Row 4 of Dashboard):**
  - Replace the nested grey-boxes-inside-white-card appearance with a crisp unified list card (`#FFFFFF`, `1px solid #E2E8F0`, `14px` radius, `overflow: hidden`):
    - **Card Header (`padding: 18px 24px`, `1px solid #F1F5F9` bottom border):** Left side displays `Pending Payables` (`16px` weight `600`, `#0F172A`) + quiet subtitle (`Upcoming and overdue bills for this cycle`, `13px` `#64748B`); right side displays live count and combined PHP total in `tabular-nums` (e.g., `3 pending · PHP 14,500.00`).
    - **Payables Rows:** Full-width rows (`padding: 16px 24px`, `padding: 14px 16px` on mobile) separated by `1px solid #F1F5F9` hairline dividers with `#F8FAFC` hover background (no nested rounded inner cards):
      - Left zone: Payable name (`15px` weight `600`, `#0F172A`), followed by a quiet single-line metadata row (`13px` `#64748B`, `·` separated): formatted due date, days remaining/overdue text, and semantic status text (`Incoming` in `#1D4ED8` or `Past Due` with a `14px` warning icon in `#B91C1C` — never color alone).
      - Right zone (`display: flex; align-items: center; gap: 16px;` — stacks neatly beneath left zone on `< 640px`): Prominent right-aligned amount (`15px` weight `600`, `#0F172A`, `tabular-nums`) + sleek `Mark Paid` button (`height: 36px`, `padding: 0 14px`, `8px` radius, `#F0FDF4` background, `1px solid #BBF7D0` border, `#15803D` weight `600` text with `16px` check icon; hover `#DCFCE7` / `#166534`).
    - **Loading, Error & Empty States:** 3 clean skeleton rows while loading; inline danger error banner if loading fails; calm centered empty state (`padding: 40px 24px`) with a subtle `44px` check-circle icon in `#F0FDF4`/`#16A34A` and text `All caught up — no pending payables right now.`

### Acceptance Criteria
- Dashboard displays a cohesive 4-section vertical rhythm (Header → KPI Cards → Gauges → Balance Trend → Pending Payables) with zero card-inside-card clutter.
- Marking a pending payable as paid works identically to before and refreshes dashboard figures.
- Layout is clean and responsive down to `375px`, builds, lints cleanly, and dashboard unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 6: Expenses Module Redesign (Unified Non-Split Card List & Compact Month Labels)

### What to Implement
- Redesign the **Expenses Page**, **Expense List Item Card**, and **Expense Add/Edit Dialog** using the sleek, modern Reminders-inspired visual language — strictly as a **single unified non-split list** (do **not** split into multiple columns):
- **1. Page Container & Workspace Toolbar (`max-width: 1040px` centered, `padding: 24px 32px` desktop / `16px` mobile):**
  - Remove the old `padding: 30px 200px` centered box, solid blue header bar (`rgb(87, 126, 255)`), sky-blue list strips (`rgb(181, 222, 255)`), and heavy black bottom divider footer.
  - **Top Toolbar Row** (flex row on desktop, wrapping cleanly on `< 640px`, `gap: 12px`, `margin-bottom: 16px`):
    - Left — **Segmented Filter Control** (`background: #F1F5F9`, `padding: 4px`, `10px` radius, `gap: 4px`):
      - `All` *(selected by default)*
      - `Active This Month` (monthly recurring expenses plus specific-month expenses that include the current month)
      - `Off-Cycle` (specific-month expenses not active in the current month)
      - Active tab styling: `#FFFFFF` background, `8px` radius, `0 1px 2px rgba(15, 23, 42, 0.08)` shadow, `#0F172A` weight `600`, `height: 32px`, `padding: 0 14px`, single-line. Inactive tabs: `#475569` weight `500`, hover `#0F172A`.
    - Right — Primary CTA button: `+ Add Expense` (`height: 40px`, `padding: 0 18px`, `10px` radius, `#2563EB` background, `#FFFFFF` weight `600`, hover `#1D4ED8`, `18px` add icon).
  - **Inline Summary Metric Strip** (`margin-bottom: 20px`, `#FFFFFF`, `1px solid #E2E8F0`, `12px` radius, `padding: 16px 24px`):
    - Displays key summary metrics horizontally with `1px solid #E2E8F0` vertical dividers on desktop (responsive 2-column or stacked grid on `< 640px`):
      - **Monthly Recurring:** Sum of recurring monthly expenses (`PHP X,XXX.XX / mo`, `tabular-nums`)
      - **Due This Month:** Sum of expenses active in the current month (`PHP X,XXX.XX`, `tabular-nums`, highlighted in `#0F172A` bold)
      - **Total Expenses:** Count of displayed / total expenses (e.g., `8 expenses`)
- **2. Unified Expense Card List (`display: flex; flex-direction: column; gap: 12px;` — NO column splitting):**
  - Each **Expense Card** (`#FFFFFF`, `1px solid #E2E8F0`, `12px` radius, `padding: 16px 20px`, subtle shadow `0 1px 2px rgba(15, 23, 42, 0.04)`, hover border `#CBD5E1` + `0 4px 12px rgba(15, 23, 42, 0.06)`):
    - **Left Content Zone (title + metadata):**
      - Expense Name: `15px–16px` weight `600`, `#0F172A`.
      - Quiet single-line metadata row directly beneath (`margin-top: 4px`, `13px`, `#64748B`, separated by `·`):
        - Schedule day: Ordinal day of month (e.g., `Every 1st`, `Every 15th`, `20th`).
        - **Compact Month Text Label (Required — do NOT render a 12-month visual strip or cryptic icon circle):**
          - When `months` is empty: display `Every month`.
          - When specific `months` are selected: display compact abbreviated month names separated by commas (e.g., `Mar, Jun, Sep, Dec` or `Aug only` for a single month; if more than 6 months, show concise formatted abbreviations cleanly without wrapping awkwardly).
        - Current-month cycle status text: `Active this month` (subtle `#15803D` text) or `Off-cycle` (muted `#64748B` text) — clean unboxed typography.
    - **Right Action & Amount Zone** (`display: flex; align-items: center; gap: 16px;` on desktop; cleanly separated row with `1px solid #F1F5F9` top border on `< 640px`):
      - Prominent right-aligned amount: `PHP X,XXX.XX` (`16px` weight `600`, `#0F172A`, `tabular-nums`).
      - Clean inline action buttons (`gap: 6px` — replace `matMiniFab` circles):
        - `Edit` button (`height: 36px`, `padding: 0 12px`, `8px` radius, `1px solid #E2E8F0`, `#475569`, hover `#F8FAFC` / `#0F172A`, `16px` edit icon).
        - `Delete` button (`height: 36px`, `padding: 0 12px`, `8px` radius, subtle `#475569` or `#B91C1C`, hover `#FEF2F2` background and `#B91C1C` border/text, `16px` delete icon) — triggers Savvist's `SharedDialog` confirmation.
- **3. Expense Add/Edit Dialog & States:**
  - Align the Expense Add/Edit dialog with the Task 3 modal standard (`16px` radius, `16px` field spacing, responsive 2-column Amount + Day row stacking on `< 560px`, refined month selection chips with clear helper caption `Leave all unselected for a monthly recurring expense`, clear active `#EFF6FF`/`#1D4ED8` chip state).
  - Add clean loading skeleton cards (`3` cards matching card height), inline danger error banner, and inviting empty state with `+ Add Expense` button.

### Acceptance Criteria
- Expenses displays as a clean unified single-column card list (no two-column split) with compact month text labels (`Every month` or abbreviated months).
- Filter tabs (`All`, `Active This Month`, `Off-Cycle`), summary totals, create, edit, and delete (via `SharedDialog`) work accurately.
- Layout is sleek and responsive down to `375px`, builds, lints cleanly, and expenses unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 7: Wishlist Module Redesign (Shared Unified Non-Split Card List)

### What to Implement
- Redesign the **Wishlist Page**, **Wishlist Item Card**, and **Wishlist Add/Edit Dialog** so they share the **exact same layout anatomy, spacing, corner radii, toolbar, summary strip, and card geometry** as the redesigned Expenses module — strictly as a **single unified non-split list** (do **not** split into multiple columns):
- **1. Page Container & Workspace Toolbar (`max-width: 1040px` centered, `padding: 24px 32px` desktop / `16px` mobile):**
  - Remove the old `padding: 30px 200px` centered box, solid blue header bar, sky-blue row strips, oversized radial bar icon, and heavy black bottom footer.
  - **Top Toolbar Row** (identical geometry to Expenses):
    - Left — **Segmented Filter Control** (`#F1F5F9` track, `4px` padding, `10px` radius):
      - `All`
      - `Active` *(selected by default — unpurchased items)*
      - `Purchased` *(completed items)*
    - Right — Primary CTA button: `+ Add Wishlist` (`height: 40px`, `padding: 0 18px`, `10px` radius, `#2563EB`, `#FFFFFF` weight `600`, hover `#1D4ED8`).
  - **Inline Summary Metric Strip** (identical geometry to Expenses — `#FFFFFF`, `1px solid #E2E8F0`, `12px` radius, `padding: 16px 24px`):
    - **Active Wishlist:** Sum of unpurchased items (`PHP X,XXX.XX`, `tabular-nums`, bold `#0F172A`) + active item count.
    - **Purchased:** Sum of purchased items (`PHP X,XXX.XX`, `tabular-nums`) + purchased item count.
    - **Total Planned:** Combined sum of all wishlist items (`PHP X,XXX.XX`, `tabular-nums`).
- **2. Unified Wishlist Card List (`display: flex; flex-direction: column; gap: 12px;` — NO column splitting):**
  - Each **Wishlist Card** (`#FFFFFF`, `1px solid #E2E8F0`, `12px` radius, `padding: 16px 20px`, identical elevation & hover behavior to Expenses; purchased cards adopt a subtly muted surface `#F8FAFC` with slightly softened opacity on text):
    - **Left Content Zone:**
      - Clean circular purchase status toggle (`24px × 24px` interactive check button, `9999px` radius: `1.5px solid #CBD5E1` border when active with hover `#2563EB`; filled `#16A34A` with white checkmark when purchased) aligned cleanly beside the item title.
      - Item Name (`15px–16px` weight `600`, `#0F172A`; muted `#64748B` with line-through when purchased).
      - Optional Description (`margin-top: 3px`, `13px`, `#64748B`, clamped cleanly to 2 lines with full text on tooltip/expand if long).
      - Quiet single-line metadata (`margin-top: 4px`, `12px–13px`, `#64748B`, `·` separated): status text (`Active` or `Purchased <Formatted Date>` in subtle `#15803D` text) + priority cue (`ASAP` highlighted in subtle `#B45309` text when applicable — no loud pill capsules).
    - **Right Controls & Amount Zone** (`display: flex; align-items: center; gap: 12px;` on desktop; responsive bottom action row with `1px solid #F1F5F9` divider on `< 768px`):
      - Prominent right-aligned amount: `PHP X,XXX.XX` (`16px` weight `600`, `#0F172A`, `tabular-nums`).
      - Compact inline Priority Selector (`app-aria-select` in compact `36px` height, `136px` width on desktop / flexible on mobile, `8px` radius, `1px solid #E2E8F0`) allowing instant switching between `Priority`, `ASAP`, `Important`, `Normal`, and `Peripheral`.
      - Clean inline action buttons (`gap: 6px`, replacing `matMiniFab` circles):
        - `Mark Purchased` (or `Undo` when purchased): `height: 36px`, `padding: 0 12px`, `8px` radius; tonal emerald `#F0FDF4`/`#15803D` for `Mark Purchased`, subtle neutral `#F1F5F9`/`#475569` for `Undo`.
        - `Edit` (`height: 36px`, `8px` radius, `1px solid #E2E8F0`, `#475569`).
        - `Delete` (`height: 36px`, `8px` radius, crimson hover `#FEF2F2`/`#B91C1C`) — triggers Savvist's `SharedDialog` confirmation.
- **3. Wishlist Add/Edit Dialog & States:**
  - Align the Wishlist Add/Edit dialog with the Task 3 modal standard (`16px` radius, consistent field spacing, responsive Amount + Type row stacking below `560px`).
  - Include clean loading skeleton cards, inline danger error banner, and clear empty states tailored to the active filter (e.g., `No active wishlist items` with `+ Add Wishlist` button, or `No purchased items yet`).

### Acceptance Criteria
- Wishlist and Expenses share an unmistakably unified visual design, spacing, toolbar, summary strip, and card system with zero column splitting.
- Filtering (`All`, `Active`, `Purchased`), inline priority changes, mark purchased/undo, create, edit, and delete (via `SharedDialog`) work end-to-end.
- Layout is clean and responsive down to `375px`, builds, lints cleanly, and wishlist unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 8: Chat & Record Logs Pages Redesign

### What to Implement
- **1. Chat Workspace Redesign:**
  - **Sessions Panel (`268px` desktop, slide-over drawer `< 768px`):**
    - Soft `#F8FAFC` background with `1px solid #E2E8F0` right border.
    - Top header (`padding: 16px`): full-width `+ New Chat` button (`height: 40px`, `10px` radius, `#2563EB` fill or sleek `#FFFFFF` with `1px solid #CBD5E1` + subtle shadow, weight `600`).
    - Session list items (`padding: 10px 12px`, `10px` radius, `4px` gap): clean single-line truncated title (`14px` `#334155`), hover `#F1F5F9`, active `#EFF6FF` with `#1D4ED8` weight `600`, subtle hover-visible rename/delete icon buttons (`28px × 28px`, `6px` radius, always accessible on touch devices, using `SharedDialog` for delete confirmation).
  - **Mobile Chat Sub-Header (`< 768px`):** Height `48px`, `#FFFFFF`, `1px solid #E2E8F0` bottom border, sessions drawer toggle button + truncated active session title (`15px` weight `600`).
  - **Message Thread (`#FFFFFF` or soft `#F8FAFC` canvas, centered `max-width: 800px`, `padding: 24px` desktop / `16px` mobile, `gap: 16px`):**
    - User message bubble: right-aligned, `#2563EB` background, `#FFFFFF` `14px` text (line-height `1.55`), `padding: 12px 16px`, border-radius `16px 16px 4px 16px`, `max-width: 78%`.
    - Assistant message bubble: left-aligned, `#FFFFFF` background, `1px solid #E2E8F0` border, `#0F172A` `14px` text (line-height `1.6`), `padding: 14px 18px`, border-radius `16px 16px 16px 4px`, `max-width: 90%`, subtle shadow `0 1px 2px rgba(15, 23, 42, 0.04)`.
    - Polish markdown tables inside assistant responses (`#F8FAFC` sticky header, `1px solid #E2E8F0` borders, `tabular-nums` right-aligned numeric columns) and reasoning/steps accordions (`#F8FAFC` surface, `8px` radius, `12px` muted `#64748B` text).
    - Refined Empty / New Chat State: centered welcome heading (`Ask Savvist about your finances`, `20px` weight `600`, `#0F172A`) + quiet subtitle + 3–4 clickable starter prompt buttons (`#FFFFFF`, `1px solid #E2E8F0`, `10px` radius, `padding: 10px 14px`, hover `#EFF6FF`/`#BFDBFE`) that send or pre-fill a query.
  - **Message Composer:**
    - Anchored cleanly at bottom (`padding: 12px 24px 16px` desktop, `10px 12px` mobile) with `#FFFFFF` / subtle top border `1px solid #E2E8F0`.
    - Centered `max-width: 800px` rounded input container (`14px` radius, `#FFFFFF`, `1px solid #CBD5E1`, focus-within `#2563EB` border + `0 0 0 3px rgba(37, 99, 235, 0.14)`), auto-growing textarea (`14px`, min-height `44px`, max-height `140px`), and crisp `36px × 36px` `#2563EB` send button (`10px` radius, disabled `#CBD5E1`).
- **2. Record Logs Page Redesign:**
  - Replace the bare raw grid (`margin: 50px 50px`) with the standard Savvist page layout (`max-width: 1240px` centered, `padding: 24px 32px` desktop / `16px` mobile).
  - **Header & Filter Bar (`margin-bottom: 16px`):**
    - Left: Quiet section context (`Audit log of all recorded balances, expenses, and wishlist updates`, `14px`, `#64748B`) + live record count (`tabular-nums`).
    - Right / Filter Row: Clean segmented or horizontal scrollable Record Type filter (`All`, `Cash`, `Savings`, `Credit`, `Expense`, `Wishlist`) plus a compact search input (`height: 36px`, `10px` radius, `1px solid #CBD5E1`) to filter records quickly by name.
  - **Data Grid Container (`#FFFFFF`, `1px solid #E2E8F0`, `14px` radius, `overflow: hidden`, subtle shadow `0 1px 2px rgba(15, 23, 42, 0.04)`):**
    - Theme the grid surface cleanly (`#F8FAFC` header background, `#475569` `12px` weight `600` header text, `44px` comfortable row height, `#F1F5F9` row borders, `#F8FAFC` row hover, `tabular-nums` right-aligned `Amount` column, responsive horizontal scroll wrapper on narrow mobile screens).
    - Include clean loading skeleton state and empty state (`No matching records found.`) when no rows exist.

### Acceptance Criteria
- Chat sessions, messaging, retry, markdown rendering, and mobile drawer work seamlessly with crisp modern styling.
- Record Logs displays inside a framed, filterable, responsive white table container with aligned tabular numbers.
- Frontend builds, lints cleanly, and chat/record-logs unit tests pass.
- Mark this task `[DONE]` and **STOP**.

---

## [DONE] Task 9: Authentication Pages Redesign & Full Cross-Viewport Polish

### What to Implement
- **1. Authentication Pages Redesign (`Sign In`, `Create Account`, `Forgot Password`, `Confirm Email`, `Reset Password`):**
  - Place all 5 authentication views on a cohesive calm backdrop (`#F8FAFC` with a very subtle soft top radial tint `rgba(37, 99, 235, 0.06)`, centered vertically and horizontally, minimum `16px` outer padding on mobile).
  - **Auth Card (`width: 100%`, `max-width: 440px`, `#FFFFFF`, `1px solid #E2E8F0`, `16px` radius, `padding: 36px 32px` desktop / `28px 20px` mobile, shadow `0 10px 30px -12px rgba(15, 23, 42, 0.10)`):**
    - Top Savvist brand lockup (`36px × 36px` `#2563EB` icon mark + `Savvist` `20px` weight `700` `#0F172A`).
    - Clear heading (`22px` weight `700`, `#0F172A`, `margin-top: 20px`) + concise 1-line subtitle (`14px`, `#64748B`, `margin-top: 6px`).
    - Clean stacked form fields (`gap: 16px`, `margin-top: 24px`), `10px` radius inputs, clear validation/error banners (`#FEF2F2`/`#FECACA`/`#B91C1C`) and confirmation/success banners (`#F0FDF4`/`#BBF7D0`/`#15803D`).
    - Full-width primary submit CTA (`height: 44px`, `10px` radius, `#2563EB`, `#FFFFFF` weight `600`, hover `#1D4ED8`, clear loading state while submitting).
    - Clean centered footer links (`14px`, `#64748B` with `#2563EB` weight `600` action links, hover underline) separated by `margin-top: 20px`.
- **2. Final Cross-Viewport Audit & Consistency Polish:**
  - Verify every page (`Login`, `Register`, `Dashboard`, `Expenses`, `Wishlist`, `Chat`, `Record Logs`, plus all dialogs) across three viewports: Desktop (`1440px`), Tablet (`768px`), and Mobile (`375px`):
    - Zero horizontal scrollbar or clipped controls.
    - Consistent `PHP` formatting and `tabular-nums` on every monetary figure.
    - Consistent `1px solid #E2E8F0` borders, `12px`/`14px`/`16px` radius scale, `#F8FAFC` canvas, `#FFFFFF` cards, and `#2563EB` primary accent across every route.
    - Consistent loading, empty, and error states across every data-driven view.
    - Accessible focus-visible indicators and at least `40px` (`44px` mobile) touch targets on interactive controls.
  - Run full frontend build, linter, and complete unit test suite to ensure zero warnings or regressions.

### Acceptance Criteria
- All 5 authentication pages match the Savvist visual identity and respond cleanly down to `375px`.
- Every frontend screen passes visual, responsive, accessibility, build, lint, and unit test verification.
- Mark this task `[DONE]` and **STOP**.
