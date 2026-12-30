# `frontend/` — Agent Guide (`AGENTS.md`)

Read root `../AGENTS.md` first. This guide contains the full webapp architecture, design token system, routing, store, API client, components, and pages so you can work in `frontend/` without scanning every file.

---

## 1. Build, Rendering, Prerendering & SEO

- **Stack:** React `19.2.6`, Vite `8.0.12`, `react-router-dom` `7.15.1`, Zustand `5.0.13`, Axios `1.16.1`, Tailwind CSS v4 (`@tailwindcss/vite`), `@react-pdf/renderer`, `qrcode`, `sonner`, `react-markdown`.
- **Commands (`frontend/`):** `npm run dev`, `npm run build` (`vite build && node scripts/prerender.mjs`), `npm run lint` (`eslint .`), `npm run preview`.
- **Standalone Package:** `frontend/` is **not** an npm workspace and does **not** import `@schoolchakra/shared`.
- **Virtual User Guides (`vite.config.js`):** `userGuidesPlugin()` reads `public/docs/{home,admin,teacher,student,accounts}.md` into `virtual:user-guides` with HMR full-reload.
- **Static Prerender (`scripts/prerender.mjs` + `src/entry-prerender.jsx`):** Post-build SSR builds `/login`, `/user-guide`, and `/user-guide/{admin,teacher,student,accounts}` into `dist/*.html` with `data-prerendered="true"` and head tags from `src/seo/routeMeta.js`.
- **Safe Hydration (`src/main.jsx`):** Preloads `UserGuide.jsx` on `/user-guide*`. Calls `hydrateRoot()` **only when `data-prerendered="true"` AND `!localStorage.getItem('token')`** (prevents hydration mismatch for logged-in returning users); otherwise calls `createRoot().render()`.
- **SEO & Service Worker:** `public/_headers` and `src/components/SeoHead.jsx` enforce `noindex, nofollow, noarchive` on all protected routes and `*.pages.dev` preview hosts, indexing only `/login` and `/user-guide*`. `public/serviceWorker.js` handles Web Push (`push` & `notificationclick`) only — no `fetch`/offline caching.

---

## 2. Design Tokens & Styling Rules (STRICT)

All styling in `frontend/` must follow the standardized token architecture:

1. **Primary CSS Token Sheet (`src/styles/tokens.css`, imported by `src/index.css`):**
   - Uses `@theme static { ... }` + `:root { ... }` so every token is emitted into the CSS bundle and available both as Tailwind utilities and `var(--...)`.
   - **Dynamic School Theme:** `--color-blue-50..950` are derived via `color-mix(in srgb, var(--app-theme-color, #3b82f6) ..., white/black)`. `authStore.applyTheme(user)` updates `--app-theme-color` on `document.documentElement.style`.
   - **Palettes:** `--color-white/black/transparent`, `--color-gray/slate/red/emerald/green/amber/yellow/cyan/sky/indigo/purple/pink-*`, Warm Campus surface/ink tokens (`--color-canvas`, `--color-rail`, `--color-surface`, `--color-surface-subtle`, `--color-surface-muted`, `--color-ink*`, `--color-hairline*`), brand (`--color-brand-school-navy`, `--color-brand-chakra-blue`, `--color-brand-wordmark-dark-left/right`, `--color-brand-upi`, `--color-brand-upi-hover`), login hero (`--color-auth-*`, `--gradient-auth-bg`, `--gradient-auth-cta`), and semantic tokens (`--color-bg-*`, `--color-text-*`, `--color-border-*`, `--color-primary*`, `--color-success*`, `--color-warning*`, `--color-danger*`, `--color-info*`).
   - **Typography:** `--font-sans` (`Inter`), `--font-heading` (`Plus Jakarta Sans`), `--font-display` (`Montserrat`), `--font-mono` (`JetBrains Mono`), scale `--text-2xs` (`0.625rem`) through `--text-4xl` (`2.25rem`) + `--text-display` (`3rem`), `--font-weight-*`, `--tracking-*` (`--tracking-brand: 0.12em`), `--leading-*`, `--text-watermark`.
   - **Spacing (Margins, Padding, Gaps):** `--spacing: 0.25rem`, `--space-0`..`--space-24`, semantic `--padding-*` (`--padding-card`, `--padding-card-sm`, `--padding-modal`, `--padding-input-x/y`, `--padding-btn-x/y`, `--padding-badge-x/y`, `--padding-page-x/y`), `--margin-*` (`--margin-label`, `--margin-field`, `--margin-section`, `--margin-header`), and `--gap-*` (`--gap-xs`..`--gap-2xl`, `--gap-inline`, `--gap-stack`, `--gap-grid`).
   - **Radii, Shadows & Layout:** `--radius-none`..`--radius-full` + semantic `--radius-control/card/card-lg/pill`, consolidated `--shadow-sm/md/lg/xl/card/card-hover/surface/elevated/popover/sidebar/modal/auth-card/auth-cta`, `--size-sidebar/sidebar-collapsed/navbar/input-h/container-auth/auth-card`, `--z-*` (`navbar`, `popover`, `modal`, `dropdown`, `confirm`), and `@utility` helpers for layout constraints (`max-h-modal`, `max-w-id-cell`, `min-h-panel`, `bg-campus-paper`, `tabular-nums`, `auth-glow-*`, `auth-grid-overlay`, `auth-watermark-*`, etc.).
2. **Non-CSS Mirror (`src/styles/pdfTokens.js`):** Exports `DEFAULT_THEME_COLOR`, `THEME_COLOR_PRESETS`, `QR_COLORS`, `PDF_COLORS`, `PDF_FONTS`, `PDF_SPACING`, `PDF_RADII` for `@react-pdf/renderer` `StyleSheet` objects (which cannot evaluate CSS `var(--...)`) and non-CSS JS contexts (`qrcode`, color picker/theme defaults).
3. **Strict Rule:** Do **not** invent raw hex colors, arbitrary `text-[10px]`/`shadow-[...]`/`rounded-[22px]` values, or ad-hoc spacing when writing or editing components/pages. Use Tailwind token utilities or CSS variables from `src/styles/tokens.css`. *(All components and pages consume `tokens.css` / `pdfTokens.js`; keep runtime-computed `style={{ width/height/top/left }}` inline styles only for dynamic data/coordinates.)*

---

## 3. Routing, Auth Store, API Layer & Libs

- **Router (`src/App.jsx`):** Eagerly loads `Login`, `NotFound`, `ProtectedRoute`, `ErrorBoundary`, `SeoHead`; lazy-loads `Layout` and 29 pages. `PublicRoute` sanitizes redirects via `getSafeRedirectPath` (`src/lib/sanitizeRedirect.js`, rejects `//`, `\`, control chars, non-`/` paths). `DashboardRouter` redirects `SUPER_ADMIN` to `/super-admin`.
- **RBAC Guard (`src/components/layout/ProtectedRoute.jsx`):** Checks `user` authentication and `allowedRoles` only (**no subscription/feature-flag checks** in React Router; backend returns `403`).
- **Auth Store (`src/store/authStore.js`):** Standalone Zustand store (`token`/`refreshToken` in `localStorage`, synced via `registerAuthSync`, Web Push unsubscribe with `_skipAuthRefresh: true` on `logout`, sets `--app-theme-color`).
- **Axios Client (`src/lib/api.js`):**
  - Base URL: `https://api.kumarprakhar.online/api` (`production`) or `http://localhost:5000/api` (dev). No `withCredentials`, no `x-school-id`.
  - Single-flight `isRefreshing`/`failedQueue` refresh for `401 TOKEN_EXPIRED` (bypasses `/auth/login`, `/auth/logout`, `_skipAuthRefresh`).
  - `FORCE_LOGOUT_CODES` (`ACCOUNT_DISABLED`, `ACCOUNT_ARCHIVED`, `SCHOOL_EXPIRED`, `SCHOOL_ARCHIVED`, `SCHOOL_INACTIVE`) trigger blocking `window.alert()`, clear `localStorage`, and redirect to `/login?redirect=...` (saving `sessionStorage.redirectAfterLogin`).
  - `403 SCHOOL_EXPIRED_ADMIN` triggers `toast.error`.
- **API Services (`src/services/api/`):** `academicCalendar.js` and `reports.js` unwrap `response.data`; `subscription.js` returns **raw Axios promises** (do not confuse return shapes!).
- **Utilities & Hooks (`src/lib/`, `src/hooks/`):**
  - `unwrapPaginated.js`: Normalizes `{ data, pagination }`, `{ metadata, data, pagination }`, `{ bugs/notifications, pagination? }`, and header-based pagination (`pagination: null` if `{ data: [...] }` lacks `pagination`).
  - `pushNotification.js` + `usePushNotification.js`: Registers `/serviceWorker.js`, checks `/push/status`, retries once on `403` stale-user conflict *(note: `usePushNotification.subscribe()` doesn't re-read `permission` on denial)*.
  - `resolveNotificationRoute.js`: Maps `notice -> /`, `assignment -> /assignments`, `invoice -> /invoices/:id|/fees`, `payment -> /payments/:id|/fees`, fallback `/notifications` *(note: ignores `userRole` param passed by `Navbar.jsx`)*.
  - `useDebounce.js`.

---

## 4. Components (`src/components/` — 33 files)

- **Shell (`components/layout/`):**
  - `ProtectedRoute.jsx`
  - `Layout.jsx`: Mobile drawer state, persisted desktop sidebar collapse state (`sc_sidebar_collapsed`), `#app-scroll-container` (scroll target for `ResponsiveTable` & `Notifications`), `<ErrorBoundary key={location.pathname}>`.
  - `Sidebar.jsx`: Grouped role nav items (`SUPER_ADMIN`, `ADMIN`, `TEACHER`, `ACCOUNTS`, `STUDENT`), desktop collapsible icon rail, school branding, `ReportBugModal`, `/user-guide/`.
  - `Navbar.jsx`: Debounced `/search` (`>= 3` chars, `AbortController`, `⌘K`/`Ctrl+K` shortcut, keyboard nav, role-filtered `routeMapper`), mount-only `/notifications?limit=5`, push status prompt, logout `ConfirmDialog`.
- **Domain & UI:**
  - `UpiPaymentModal.jsx`: Fetches `/fees/upi/:id/uri`, validates `expectedAmountPaise` and `upi://pay?` (`pa` + `am`), renders `qrcode` + mobile deep-link, submits multipart UTR + screenshot.
  - `PaymentVerification.jsx`: Paginated `/fees/upi/pending` with client-side filtering over loaded pages + `ConfirmDialog` approve/reject.
  - `fees/InvoiceDocument.jsx` & `fees/PaymentReceiptDocument.jsx`: `@react-pdf/renderer` A4 PDFs (use `pdfTokens.js`!).
  - `modals/ReportBugModal.jsx`: `ModalShell` portal modal, max 3 images *(no client-side 5MB byte check)*.
  - `modals/EmailUpdateModal.jsx`: `ModalShell` 2-step OTP email update modal (`/users/me/email/request-otp` + `/users/me/email/verify-otp`) with IST sent/expiry timestamps and countdown timers.
  - `modals/ForgotPasswordModal.jsx`: `ModalShell` forgot-password modal on `/login` calling `POST /auth/forgot-password` with `EMAIL_NOT_SET` warning and `SCHOOL_ID_REQUIRED` fallback.
  - `PushNotification.jsx`: Progressive 7d/30d dismissal backoff in `localStorage`.
  - `BetaNoticeBanner.jsx` (unused), `SeoHead.jsx`, `Wordmark.jsx`, `ui/ConfirmDialog.jsx`, `ui/EntityCombobox.jsx`, `ui/ErrorBoundary.jsx`, `ui/ResponsiveTable.jsx` (`InfiniteScroll` + sticky first column; `loading`/`error`/`onRetry`/`emptyTitle`/`emptyAction`/`emptyVariant` state props — errors render an error `EmptyState`, never empty copy), `ui/PageHeader.jsx`, `ui/Card.jsx`, `ui/Button.jsx`, `ui/Badge.jsx`, `ui/SegmentedTabs.jsx`, `ui/Skeleton.jsx` (`DashboardSkeleton`, `TableSkeleton`, `CardGridSkeleton`, `FormSkeleton`), `ui/EmptyState.jsx` (variant-aware empty state: `default`/`first-use`/`cleared`/`error`/`no-results` + `onRetry`/`action`/`secondaryAction`/`bare`; error variant sets `role="alert"`), `ui/Spinner.jsx` (`Spinner`, `PanelSpinner`, `PageSpinner` — the standard loader; do not hand-roll CSS border spinners), `ui/RoleGuideButton.jsx` (secondary CTA opening `/user-guide/{role}` for the current user; renders nothing for roles without a guide — drop into first-use `secondaryAction` slots), `ui/FoldToggle.jsx`, `ui/ModalShell.jsx`, `ui/Select.jsx` (themed listbox replacing native `<select>` for small static lists; portal-rendered + fixed-position popover via `usePopoverPosition`, full keyboard/type-ahead + ARIA listbox, `icon`/`emptyLabel`/`triggerClassName` props), `ui/EntityCombobox.jsx` (searchable combobox for large datasets; now portal-positioned, keyboard-navigable, ARIA-compliant — shares `usePopoverPosition`), `ui/DatePicker.jsx` (themed calendar-popover replacing native `<input type="date">`; `min`/`max`/`clearable`/`statusForDate` day-tinting), `ui/MonthPicker.jsx` (month-popover replacing `<input type="month">` and paired month+year controls; value `'YYYY-MM'`), `ui/CalendarGrid.jsx` (internal Monday-first day-grid with roving-focus keyboard nav + status tinting, used by `DatePicker`). Date helpers live in `src/lib/dateUtils.js` (UTC-safe `YYYY-MM-DD` parsing/formatting, `buildMonthGrid`, `shiftYMD`, `addMonths`, Monday-first `WEEKDAY_LABELS`); popover anchoring in `src/hooks/usePopoverPosition.js`.

**Empty/error-state convention:** every list/fetch surface must distinguish four moments — first-use (onboarding CTA), all-consumed (positive tone), fetch error (error variant + Retry; never empty copy after a failed fetch), and no-results for search/filter (query-aware copy + a "Clear search & filters" `emptyAction`). Fetch catches set an `error` state and toast the server message; mutations keep `toast.error(error.response?.data?.message || fallback)`.

- **Dashboard (`components/dashboard/`):** `OnboardingChecklist.jsx` — numbered first-use checklist card (steps with `title`/`desc`/`actionLabel`/`path`/`onClick`/`completed`; `#anchor` paths call `onAnchorStep`). Used by `AdminDashboard` ("Campus Setup Checklist", gated on `stats.isNewSchool`) and `AccountsDashboard` ("Fees Setup Checklist", gated on `kpis.totalCollected === 0 && pendingInvoices.length === 0`). Reuse it for any new role onboarding instead of hand-rolling checklists.

---

## 5. Pages Inventory (`src/pages/` — 42 files)

- **Root (15):** `Login.jsx`, `ResetPassword.jsx`, `VerifyEmail.jsx`, `RevokeEmailChange.jsx` (public link-validation pages), `NotFound.jsx`, `UserGuide.jsx`, `Notifications.jsx`, `Profile.jsx` (all roles: secure email change + password reset + Verified/Unverified badge), `Academics.jsx`, `Assignments.jsx`, `Attendance.jsx`, `TimeTable.jsx`, `Fees.jsx`, `InvoicePage.jsx`, `PaymentReceiptPage.jsx`.
- **Admin (6):** `admin/AcademicCalendar.jsx` (UTC dates), `admin/AdminUserProfile.jsx`, `admin/BulkImport.jsx` (`400` CSV error string download), `admin/FeeImportWizard.jsx` (4-step pipeline), `admin/Settings.jsx` (themeColor, logo, UPI), `admin/UserManagement.jsx` (debounced search, `Load More`, primary admin transfer).
- **Dashboard (6):** `dashboard/index.jsx` (always runs `/notices`, `/dashboard/stats`, `/academic-calendar/today` before delegating `ACCOUNTS`), `AdminDashboard.jsx` (`isNewSchool` onboarding vs KPIs + SVG chart + notice composer + folded lists & infinite-scroll `/dashboard/activities`), `AccountsDashboard.jsx` (fee KPIs + folded/infinite-scroll `/dashboard/activities`), `GeneralDashboard.jsx`, `FallbackDashboard.jsx`, `utils.jsx`.
- **Reports (4):** `reports/ReportsDashboard.jsx` (`ADMIN`/`ACCOUNTS` guard), `ReportFilterBar.jsx`, `AttendanceReportTab.jsx`, `FeeReportTab.jsx` (**do NOT divide by 100** — backend `ReportDTOs` returns INR).
- **Super Admin (14):** `SuperAdminDashboard.jsx`, `SchoolsManagement.jsx`, `SchoolDetail.jsx`, `SchoolSubscriptionTab.jsx`, `SchoolBillingTab.jsx`, `BillingManagement.jsx`, `BugReports.jsx`, `FeaturesRegistry.jsx`, `GlobalFeatureFlags.jsx`, `PlanFeatures.jsx`, `SubscriptionCatalog.jsx`, `SubscriptionPlans.jsx`, `SuperAdminManagement.jsx`, `SuperAdminProfile.jsx`.

---

## 6. Frontend Editing Rules & Gotchas

1. **Always check currency units:** `/fees/*`, `/dashboard/*`, and `/import/fees/:id/preview` return **paise** (`/ 100` for display; invoice/payment POST/PUT forms send **rupees**). `/reports/fees/*` returns **INR** directly.
2. **Never break prerender hydration:** Any component rendered on `/login` or `/user-guide*` must be SSR-safe (`typeof window !== 'undefined'` guards on storage/DOM access, like `authStore.js` and `ClientOnlyToaster`).
3. Run `npm --prefix frontend run build` (which also runs `scripts/prerender.mjs`) and `npm --prefix frontend run lint` after edits.
