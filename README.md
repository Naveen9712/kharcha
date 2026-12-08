# Kharcha — Smart Personal Expense Tracker

A React app for tracking personal spending in ₹. It handles multi-person splits, settlements, debts, recurring expenses, and daily / weekly / monthly / yearly reports. You can download any report as Excel or PDF, or back up all your data as JSON.

Data is stored in each user's **account on the Kharcha API** (PHP + MySQL, separate `kharcha-backend` package). Users sign up with a username, password and two security questions. The screens talk to an async service layer (`src/services/api/`) with the same method names the earlier LocalStorage version used, so no page knows where data lives.

## Quick start

```bash
# start the PHP API first (see kharcha-backend/README.md) on http://127.0.0.1:8080
cp .env.example .env.local   # defaults are fine for local dev
npm install
npm run dev        # http://localhost:5173 — /api is proxied to the PHP API
npm test           # 42 unit + service tests (Vitest)
npm run build      # production build in dist/
```

Create an account on the login screen. To try the app with demo data, open **Settings → Data → Load sample data** (only shown while there are no expenses).

### Environment

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `/api/v1/` | Where API calls go. Keep the default with the Render rewrite. |
| `VITE_API_CROSS_SITE` | `false` | `true` only when calling another domain directly (sends cookies cross-site). |
| `VITE_DEV_API_TARGET` | `http://127.0.0.1:8080` | Dev/preview proxy target for `/api`. |

### Deploying on Render
`render.yaml` describes the static site: build `npm ci && npm run build`, publish `dist`, and the rewrite **`/api/v1/*` → `https://kharcha.zenirox.com/api/v1/*`**. If you configure the site in the dashboard instead, add that rule under *Redirects/Rewrites* (action **Rewrite**, first in the list). Full steps: `kharcha-backend/docs/DEPLOYMENT.md`.

## Tech stack

React 19 · Vite · Tailwind CSS v4 · Recharts · Lucide · React Router (HashRouter) · date-fns · Sonner (toasts) · Framer Motion · ExcelJS + jsPDF (both lazy-loaded) · Vitest

## Architecture

```
UI (pages, components)
   │  useData() / useAuth()  ← read state + call actions; never call fetch directly
   ▼
context/AuthContext  ── session check (auth/me), login, signup, logout, 401 handling
context/DataContext  ── one GET /bootstrap on load, reload after each action → analytics recompute (useMemo)
   ▼
services/api/index.js ── API-backed services (expenses, categories, people, debts, recurring, settings, backup, auth)
   ▼
services/api/client.js ── fetch wrapper: JSON, cookies, X-CSRF-Token, timeouts, error mapping (422 → field errors)
   ▼
PHP API  /api/v1/*  (kharcha-backend)

services/*Service.js + services/storage/*  ── the original LocalStorage implementation, kept for
                                              tests, sample data generation and importing old local data
services/migration.js ── reads data saved by the offline version (never deletes it unasked)
```

- **Pure calculations** live in `src/utils/calculations/` (`aggregate`, `reports`, `insights`, `split`, `recurring`). They have no React and no storage code, and they are fully unit-tested.
- **Money** is stored as integer paise. All conversion goes through `src/utils/currency`, and display uses Indian digit grouping (₹1,23,456.78).
- **Dates** are stored as local `yyyy-MM-dd` strings. Weeks run Monday to Sunday (`src/utils/date`).

### Folder structure

```
src/
  components/{common,layout,expenses,charts,reports}
  context/        DataContext, AuthContext, UIContext
  pages/          Dashboard, Transactions, AddExpense, Analytics, Summary, Categories,
                  People, Debts, Recurring, Settings, reports/{Weekly,Monthly,Yearly}
  services/       expense, category, people, debt, recurring, settings(+auth), backup,
                  report (format-neutral report docs), export (xlsx/pdf/json), sampleData
  services/storage/  localStorageAdapter, collection, db, migrations
  services/api/      client (fetch + CSRF), index (API-backed services)
  services/migration.js  import of data saved by the offline version
  config/api.js      API base URL / cross-site flag from env
  utils/          calculations/, currency/, date/, validation/, id, sha256
  routes/         navigation config
  constants/
tests/            calculations.test.js, services.test.js
```

## Calculation rules

| Rule | How it's applied |
|---|---|
| Money precision | Integer paise throughout. Equal splits give any leftover paise to the first shares so the shares always add up to the exact total. |
| Future dates | Blocked in every form. Analytics also exclude future-dated records, for example ones that arrive through an import. |
| Weeks | Real Mon–Sun calendar weeks, clipped to the month. Partial weeks at the start and end of a month are labelled as partial. |
| Week comparison | Like-for-like: the same weekdays one week earlier. A 6-day partial week is compared with the same 6 days of the previous week. |
| Monthly avg/day | Total ÷ calendar days in the month. For the current month, "÷ elapsed days so far" is also shown. |
| Yearly avg/month | Total ÷ months elapsed (12 for past years). |
| Highest / lowest day | The lowest day is the lowest among days that had spending. Days with no spending are counted separately. |
| Dashboard comparisons | "To-date" vs the same point in the previous period, e.g. 1–12 Dec vs 1–12 Nov. |
| Person-wise totals | The full amount of each expense a person was part of. These totals overlap, so they are not added together. "Owes you" = their unsettled share. |
| Spending totals | Cash outflow (what you paid). Debts are tracked separately and are not counted as spending. |
| Insights | Rule-based. Each suggestion has a data threshold, is labelled **Suggestion** rather than **Fact**, and only appears when that threshold is met. |

## Features beyond the original spec

- **Multiple people per expense**. In Quick Add and the full form, you can pick saved people or type a new name.
- **Split / Not split** and **Settled / Not settled** on every transaction. Splits can be equal or custom amounts, with an optional "include my share". Each person's share can be marked paid on its own, and People has a **Settle up** action.
- **Custom subcategories** under any category. You can create them inline with **+** in the form or manage them on the Categories page.
- **Future-dated transactions are blocked**, both in the UI and in the service-level validation.
- **Serial numbers** (#0001…) are never reused, even after a delete.
- **Debts**: I owe / Owes me, with Cleared / Not cleared, totals, net position and export.
- **Recurring expenses and splits**: daily, weekly, monthly or yearly. They are generated on their due date with no date drift (31 Jan → 28 Feb → 31 Mar), and they can be paused and resumed.
- **Report downloads** for any day, week, month or year (Summary page, plus each report page), in Excel and PDF.

## Reminders, notifications and installing the app

- **End-of-day reminder**: after a chosen time (default 8:00 PM), if no expense is dated today, a banner prompts you to add one. **Not today** hides it until tomorrow.
- **Debt reminders**: debts can have a **due date**. Uncleared debts that are overdue, due today, or due within the lead time (default 1 day; set in Settings) show a banner, a red or amber count badge on **Debts**, and a **Due / overdue** filter on the Debts page.
- **Phone notifications** (optional, Settings → Reminders → Turn on): each active reminder is sent at most once per day through the service worker, which is the only way Android Chrome allows. Browsers only allow this while the app is open or was used recently. Reminders that arrive when the app is fully closed need Web Push from a server (e.g. Firebase Cloud Messaging plus a scheduled job).
- **Installable app**: `public/manifest.webmanifest`, icons and `public/sw.js` make Chrome offer a real **Install**. The service worker caches nothing, so every deploy goes live immediately.
- Logic: `src/utils/calculations/reminders.js` (pure, tested in `tests/reminders.test.js`), `src/context/ReminderContext.jsx`, `src/services/notificationService.js`.

## Accounts, server storage and old local data

- **Auth**: username + password, two security questions for password recovery. No email, phone or OTP. Session cookie is HttpOnly; the client sends the CSRF token on every change. See `kharcha-backend/docs/SECURITY.md`.
- **Loading/errors**: a spinner while the session is checked, an offline screen with *Try again* if the API can't be reached, and a data-error screen with *Try again* / *Log out*. Form errors from the server appear under the right fields.
- **Old local data**: if the browser still has data from the LocalStorage version, the login screen mentions it (with a backup download), and after login a banner offers **Import**. Settings → Data shows the local copy and lets the user import again or remove it (typed confirmation). Nothing local is deleted automatically.
- **Reports** are still calculated in the browser from the loaded data (Excel/PDF too). The API also offers `summary/dashboard` and `reports/*` endpoints with the same totals.

## Tests

- `npm test` — 42 Vitest unit/service tests (calculations, splits, reminders, local services).
- `e2e/backend_e2e.py` — 22-step browser test against the real PHP API (see `kharcha-backend/README.md`).
- `e2e/feedback_e2e.py` — feedback form on a phone-sized screen (validation, photo resizing, 3-photo limit, private photo loading, admin reply).
- `e2e/admin_e2e.py` — 14-step admin panel test: access control, overview, search, disable/enable, temporary password + forced change, CSV/Excel export, feedback reply, lock screen, self-deletion, deleted-accounts + audit log, phone layout.
- `e2e/admin_mobile_audit.py` — layout check of every admin page at 320–768 px.
- `e2e/mobile_audit.py` — opens every page, export menu, dialog and the sidebar at 320/360/390/430 px and reports horizontal overflow, clipped or off-screen text and small tap targets. Currently: 0 issues.

## Feedback

A page at **Feedback** (sidebar, or profile menu → *Send feedback*, which pre-selects the screen you were on). Users pick a type, write a message and attach up to 3 photos; photos are resized to max 1600 px JPEG in the browser (`src/utils/image.js`), which also strips location data. *My feedback* shows status and any reply. Accounts listed in the backend's `admin_usernames` also get an **Inbox** tab to triage and reply.

## Admin panel (`/admin-panel`)

`src/admin/` — a separate, role-protected area with its own login, password re-confirmation (lock screen) and layout. Pages: Overview (users, active/inactive, DAU/WAU/MAU, growth and activity charts with table views), Users (search, filters, sorting, pagination, CSV/Excel export), user detail (status, lockouts, counts, 60-day activity, event history; disable/enable, log out everywhere, unlock, temporary password, delete, role), Activity (trends + event log), Feedback (photos, status, replies), Deleted accounts, Team & roles, Audit log, System. All data comes from the API's tracking tables; admins never see amounts or descriptions. Staff get an *Admin panel* link in the profile menu. Users can delete their own account in Settings, and an admin-issued temporary password forces a password change (`src/pages/ForcePasswordChange.jsx`).

## Mobile layout rules

- Grids without a base column count get `minmax(0, 1fr)` below 640 px (`src/index.css`), so long content can't push cards off-screen.
- Segmented controls scroll sideways instead of overflowing; the weekly report's week chips are a swipeable row on phones.
- Download/Export menus open towards the side with room.
- Small text links use `.tap-link` for a finger-sized hit area on touch screens.
- The floating + button is hidden on form pages (Add/Edit expense, Feedback) so it never covers a submit button.
