# Savvist — Mobile App Design Specification (Google Stitch)

## 1. Purpose & Web Reference Image Instructions

This document defines the mobile app UI/UX design for **Savvist**, a personal finance and AI-assisted cashflow companion app.

> **Important — Reference Images Attached:**  
> Screenshots of the **Savvist web application** have been uploaded alongside this document as visual references. Use those screenshots as the **source of truth for brand identity, visual feel, color hierarchy, typography, iconography, and card styling**, while adapting every screen natively for **mobile portrait viewports (`390×844` / `393×852`)**.
> - **Preserve from web references:** The clean iOS-inspired grouped aesthetic, soft continuous corner radii, frosted translucent bars, high-contrast tabular numbers (`PHP` currency), calm blue primary accent, semantic green/amber/red status tones, and generous whitespace.
> - **Adapt for mobile:** Do **not** shrink desktop grids, sidebars, or wide data tables. Convert desktop sidebars into a bottom navigation bar, desktop modals into slide-up bottom sheets with grabber handles, multi-column layouts into single-column scrollable stacks or horizontal carousels, and wide tables into inset mobile cards.

---

## 2. Design System & Visual Tokens

### Visual Direction
- **Style:** Modern iOS Grouped Daylight (Light Mode) & iOS Elevated Dark (Dark Mode) — calm, trustworthy, crisp financial clarity with zero visual clutter.
- **Typography:** `Plus Jakarta Sans` (fallback: SF Pro / system sans-serif).
  - **Numbers & Currency:** Always use `tabular-nums` (`font-variant-numeric: tabular-nums`) for all `PHP` amounts, percentages, and dates so digits align cleanly.
  - **Hierarchy:** Screen Title `22–24px` Bold · Section Heading `16–18px` SemiBold · KPI Hero Value `24–28px` Bold · Body `14–15px` Regular · Metadata/Chips `12px` Medium.
- **Spacing & Touch Targets:** 4px base grid (`16px` horizontal screen padding, `12px` card-to-card vertical gap, `16px` internal card padding). Minimum `44×44px` tap targets for all buttons and controls.
- **Corner Radius:**
  - Primary Cards: `16px`
  - Buttons, Inputs & Segmented Controls: `10–12px`
  - Bottom Sheets: `24px 24px 0 0` with a centered `36×5px` top grabber bar
  - Centered Alert Dialogs: `20px`
  - Badges & Status Pills: `9999px` (full pill)

### Color Palette

| Role | Light Mode (Default) | Dark Mode |
| --- | --- | --- |
| App Canvas Background | `#F2F2F7` | `#0B0B0F` |
| Primary Card Surface | `#FFFFFF` | `#1C1C1E` |
| Secondary / Input Surface | `#E5E5EA` | `#2C2C2E` |
| Subtle Surface | `#F5F5F9` | `#242428` |
| Frosted Top/Bottom Bar | `rgba(255, 255, 255, 0.82)` + blur | `rgba(28, 28, 30, 0.82)` + blur |
| Hairline Border / Divider | `rgba(60, 60, 67, 0.14)` / `0.09` | `rgba(255, 255, 255, 0.12)` / `0.08` |
| Text Primary | `#1C1C1E` | `#F5F5F7` |
| Text Secondary | `#48484A` | `#C7C7CC` |
| Text Muted | `#636366` | `#98989F` |
| Primary Accent (CTA / Active) | `#0066D6` | `#0A74E8` / Interactive `#409CFF` |
| Primary Soft Tint | `rgba(0, 102, 214, 0.10)` | `rgba(64, 156, 255, 0.16)` |
| Success (Growth / Paid / Safe) | Text `#177A3A` · Surface `#EAF8EE` | Text `#32D74B` · Surface `rgba(48, 209, 88, 0.15)` |
| Warning (Tight / Upcoming) | Text `#9A5B00` · Surface `#FFF6E5` | Text `#FFB340` · Surface `rgba(255, 159, 10, 0.15)` |
| Danger (Past Due / Overdue) | Text `#C92A2A` · Surface `#FFECEC` | Text `#FF6961` · Surface `rgba(255, 69, 58, 0.16)` |
| Chart Accents | Financial Health `#2563EB` · Growth Rate `#10B981` | Financial Health `#409CFF` · Growth Rate `#30D158` |

---

## 3. Global Mobile Navigation & App Chrome

### Frosted Top App Bar
- Sticky translucent header (`height: 56px`) with subtle bottom divider.
- **Left:** Current screen title (or Savvist brand wallet badge + title on Dashboard).
- **Right:** Compact action cluster:
  - **Salary / Profile pill button** (e.g., `PHP 45,000.00`, opens Profile & Salary bottom sheet — also houses Theme Switcher and Log Out so the top bar stays clean).
  - **Quick `+ Add` primary pill button** (opens the Add Amounts / Account Balance bottom sheet).
  - Optional light/dark theme icon toggle if space allows without crowding.

### Frosted Bottom Navigation Bar
- Sticky translucent bottom tab bar with safe-area padding and active pill highlight behind the selected icon:
  1. **Dashboard** (`dashboard` icon)
  2. **Chat** (`chat` icon)
  3. **Expenses** (`receipt_long` icon)
  4. **Wishlist** (`card_giftcard` icon)
  5. **Reminders** (`notifications` icon)
  6. **Logs** (`list_alt` icon) *(compact icon+label or accessible via a 6-item icon pill bar matching the web mobile shell)*

---

## 4. Screen-by-Screen Mobile Specifications

### Screen 1: Authentication (Login & Register)
- **Layout:** Clean centered single-column card on the `#F2F2F7` (or `#0B0B0F` dark) canvas with generous vertical breathing room.
- **Header:** Savvist wallet icon badge + `Savvist` wordmark + short subtitle (*"Smart personal finance & daily cashflow"*).
- **Login Form:** Email input, Password input with visibility toggle, *"Forgot password?"* link, full-width primary `#0066D6` **"Sign In"** button, and footer link to **"Create Account"**.
- **Register / Recovery Variants:** Same visual shell for **Create Account** (Display Name, Email, Password, Confirm Password), **Forgot Password**, **Reset Password**, and **Confirm Email** status screen.
- **Top-right corner:** Subtle light/dark theme toggle button.

---

### Screen 2: Dashboard (Home)
- **Welcome Header:** *"Welcome back, [Name]"* + muted subtitle (*"Personal financial overview · Dec 25, 2026"*).
- **KPI Summary Section (3 Cards):**
  - **Today's Allowance** (highlighted primary/hero card at top or first in a horizontal snap carousel — *"Recommended daily spend limit"*, e.g., `PHP 850.00`).
  - **Total Fund** (*"Combined balance across accounts"*, e.g., `PHP 148,500.00`) and **Actual Cash** (*"Liquid cash on hand"*, e.g., `PHP 32,400.00`) arranged in a 2-column compact row directly beneath Today's Allowance.
- **Financial Health & Growth Gauges (2-Column Side-by-Side Card Row):**
  - Left card: **Financial Health** radial gauge (`#2563EB`), percentage value, and status pill (e.g., *"Healthy"*).
  - Right card: **Growth Rate** radial gauge (`#10B981`), percentage value, and status pill (e.g., *"Growing"*).
- **Monthly Balance Trend Card:**
  - Full-width card with title, timeframe context, and clean smooth area/line chart showing balance trend in `PHP`.
- **Pending Payables Card:**
  - Header: **"Pending Payables"** + subtitle (*"Upcoming and overdue bills for this cycle"*) + summary pill (e.g., `3 pending · PHP 6,250.00`).
  - Stacked list rows: Item name, due date + days remaining, inline status tag (**Past Due** in danger red with warning icon, or **Incoming** in muted/amber), right-aligned `PHP` amount, and a compact **"Mark Paid"** button.
  - Empty state: Green checkmark badge + *"All caught up — no pending payables right now."*

---

### Screen 3: AI Financial Assistant (Chat)
- **Sub-header Bar:** Left hamburger/history icon button (opens slide-over **Conversations Drawer** with New Chat button, session list, rename, and delete), centered active conversation title.
- **Message Thread:**
  - **User bubbles:** Right-aligned, primary blue `#0066D6` fill with white text, rounded corners (`16px`).
  - **Assistant bubbles:** Left-aligned, `#FFFFFF` (light) / `#1C1C1E` (dark) card surface with hairline border, supporting rich formatted Markdown: bold highlights, bulleted breakdowns, compact horizontally-scrollable tables, and structured affordability verdicts (e.g., *"Verdict: Safe"*, projected balance, or write-confirmation prompts).
- **Sticky Bottom Composer:**
  - Rounded pill/card input field (*"Ask Savvist about your budget, affordability, or bills..."*), with a circular primary **Send** button (or **Stop** button while streaming).

---

### Screen 4: Expenses
- **Top Controls:**
  - iOS-style segmented control: **`All`** | **`Active This Month`** | **`Off-Cycle`**.
  - Primary **`+ Add Expense`** button (full-width or compact top-right action).
- **Summary Metric Strip:** Single grouped card divided cleanly into 3 columns:
  - **Monthly Recurring** (`PHP 18,400.00 / mo`)
  - **Due This Month** (`PHP 14,200.00`, bold)
  - **Total** (`9 expenses`)
- **Expense Card List:**
  - Stacked white/elevated cards showing expense title, category/cycle badge, due day (e.g., *"Every 15th"*), active months chips or status indicator, prominent `PHP` amount, and clean edit/delete icon actions.

---

### Screen 5: Reminders (Payables & Receivables)
- **Header:** *"Reminders & Commitments"* + **`+ Add Reminder`** button.
- **Type Switcher (iOS Segmented Control):** **`Payables (4)`** | **`Receivables (2)`**.
- **Status Filter Pills (Horizontal Scrollable Row):** `All` · `Pending` · `Done` · `Cancelled`.
- **Active Tab Summary Banner:** Shows remaining balance for the selected tab (e.g., *"Remaining: PHP 8,500.00"*).
- **Reminder Cards:**
  - Each card displays description, counterparty name (e.g., person/institution), status pill, scheduled due date (with overdue highlight if past due), total vs. remaining `PHP` amount, a slim partial-payment progress bar if partially paid, and compact action chips: **Pay**, **Reschedule**, **Note**, **Mark Done**.

---

### Screen 6: Wishlist
- **Top Controls:**
  - Segmented control: **`All`** | **`Active`** | **`Purchased`**.
  - Primary **`+ Add Wishlist`** button.
- **Summary Metric Strip:** 3-part grouped card:
  - **Active Wishlist** (`PHP 24,990.00 (5)`)
  - **Purchased** (`PHP 8,500.00 (2)`)
  - **Total Planned** (`PHP 33,490.00`)
- **Wishlist Card List:**
  - Stacked cards with item name, priority/type pill badge, target price in `PHP`, optional link/context note, and quick actions (**Mark Purchased** / **Undo**, **Edit**, **Delete**).

---

### Screen 7: Record Logs
- **Header:** *"Record Logs"* + record count badge (e.g., `42 records`).
- **Filters:**
  - Horizontally scrollable segmented filter pills by record type (e.g., `All`, `Account`, `Expense`, `Wishlist`, `Reminder`).
  - Rounded search bar (*"Search logs by name..."*) with clear button.
- **Mobile Inset Card List (Replaces Desktop Grid):**
  - Clean stacked cards: Top row with bold log name on left and right-aligned tabular `PHP` amount; bottom row with subtle record-type pill badge + `·` + formatted date (e.g., `Dec 24, 2026`).

---

### Screen 8: Core Mobile Bottom Sheets (Modals)
Generate 2–3 representative slide-up bottom sheets (`24px` top radius, top grabber bar, dimmed backdrop, sticky footer action bar):
1. **Add Amounts / Balance Snapshot Sheet:** Account list with numeric `PHP` inputs per account (Cash, Bank, E-Wallet, Credit) and a full-width **"Save Balances"** primary button.
2. **User Profile & Settings Sheet:** Display name, Base Salary (`PHP`), semi-monthly Salary Days (`15` & `30`), Unemployed toggle, Light/Dark theme switcher, and **"Log Out"** destructive text button.
3. **Add / Edit Form Sheet (Expense / Reminder / Wishlist):** Clean stacked inputs, date/day selectors, pill pickers, and sticky **"Cancel"** + **"Save"** footer buttons.

---

## 5. Generation Checklist for Google Stitch
- Generate **Light Mode** as the primary screen set (matching the `#F2F2F7` canvas + `#FFFFFF` cards + `#0066D6` accent from the uploaded web references), and optionally generate a **Dark Mode** variant (`#0B0B0F` canvas + `#1C1C1E` cards + `#409CFF` accent) for Dashboard and Chat.
- Use realistic **Philippine Peso (`PHP`)** personal finance data across all screens—avoid placeholder "Lorem ipsum" text.
- Keep layouts airy, scannable, and thumb-friendly with consistent `16px` card radii, `tabular-nums`, and frosted translucent top/bottom bars.
