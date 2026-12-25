# SchoolChakra — High-Level Design (HLD)

> **Scope:** System architecture, workspace topology, security boundaries, cross-client delegation, design-token architecture, and core end-to-end workflows derived directly from the repository source tree.

---

## 1. System Context & Monorepo Topology

SchoolChakra is a multi-tenant SaaS School ERP serving five user roles (`SUPER_ADMIN`, `ADMIN`, `TEACHER`, `ACCOUNTS`, `STUDENT`) across web and Android clients backed by a single REST API and PostgreSQL database.

```text
+-------------------------------+       +---------------------------------------+
|  Web Client (frontend/)       |       |  Android / Mobile Client (mobile/)    |
|  React 19 + Vite 8 + TW v4    |       |  Expo 58 + Expo Router + RN 0.88      |
|  Static Prerender + Web Push  |       |  SecureStore + expo-print + UPI       |
+---------------+---------------+       +-------------------+-------------------+
                |                                           | imports directly
                | (standalone JS mirrors)                   v
                |                           +-----------------------------------+
                |                           |  packages/shared                  |
                |                           |  (@schoolchakra/shared, TS/ES2022)|
                |                           +-------------------+---------------+
                |                                               |
                +-----------------------+-----------------------+
                                        | HTTPS JSON / Multipart (Bearer JWT)
                                        v
                        +-------------------------------+
                        |  Backend API (backend/)       |
                        |  Node ESM + Express 5 + Zod 4 |
                        +---+-----------+-----------+---+
                            |           |           |
           +----------------+           |           +----------------+
           v                            v                            v
+---------------------+     +-----------------------+     +---------------------+
| PostgreSQL + Prisma |     | Cloudinary Media      |     | External Services   |
| (@prisma/adapter-pg)|     | (Logos, Avatars, Docs,|     | - Web Push (VAPID)  |
|                     |     |  UPI & Bug Screens)   |     | - n8n + Gemini 3.5  |
+---------------------+     +-----------------------+     +---------------------+
```

### Workspace Packaging Boundary
- Root `package.json` configures `"workspaces": ["packages/*", "mobile"]`.
- `frontend/` and `backend/` are **standalone packages** with independent `package-lock.json` files so Cloudflare Pages (`frontend/`) and the Node backend host (`backend/`) can build and deploy independently.
- `mobile/` is the sole runtime consumer of `@schoolchakra/shared` (`51` files). `frontend/` maintains parallel JS modules (`src/lib/api.js`, `src/store/authStore.js`, `src/lib/unwrapPaginated.js`, `src/lib/resolveNotificationRoute.js`, `src/styles/tokens.css`, `src/styles/pdfTokens.js`).

---

## 2. Security, Multi-Tenancy & Access-Control Architecture

Every API request (except `GET /api/health`) passes through layered defense-in-depth gates:

```text
Request
  -> Security Headers (nosniff, DENY, Referrer-Policy, Permissions-Policy, HSTS in prod)
  -> Request Context (AsyncLocalStorage + validated X-Request-Id)
  -> CORS Origin Validator (PROD_ORIGINS + non-prod DEV_ORIGINS; allows missing Origin for native)
  -> express.json (1 MB) -> globalApiLimiter (600 / 15m per IP)
  -> authMiddleware:
       Bearer JWT verify -> DB lookup prisma.user.findUnique
       -> Rejects USER_NOT_FOUND / ACCOUNT_ARCHIVED / ACCOUNT_DISABLED / SCHOOL_ARCHIVED / SCHOOL_INACTIVE
       -> Sets authoritative req.user.{userId, role, schoolId} from DB (ignores stale JWT role/schoolId)
  -> schoolValidityMiddleware (or schoolActiveMiddleware on /api/billing):
       Skips SUPER_ADMIN; checks school.validUntil >= now
       -> ADMIN expired: 403 SCHOOL_EXPIRED_ADMIN (allows billing renewal UI)
       -> Other roles expired: 401 SCHOOL_EXPIRED (forced logout)
  -> requireSchoolContext (on 10 school-scoped routers):
       Rejects SUPER_ADMIN (400 SCHOOL_CONTEXT_REQUIRED) & missing schoolId (403)
  -> roleMiddleware(allowedRoles)
  -> requireFeature(featureKey) [fail-closed 403]:
       GlobalFlag -> SchoolOverride -> Core Guarantee -> Active/Trial/Grace Subscription -> PlanFeature
  -> validate({ body, query -> req.validatedQuery, params }) [Zod + Cloudinary cleanup on fail]
  -> Controller -> Service / Repository -> Prisma / PostgreSQL
```

### Trust Boundaries
- **Tenant Isolation:** `req.user.schoolId` is populated solely from the DB user record in `authMiddleware`. Clients never supply `schoolId` to scope school endpoints, and no header-based impersonation exists.
- **Role Governance:** `userController` enforces `isPrimary` admin hierarchy (preventing non-primary admins from modifying/promoting admins, and preventing deletion/demotion/disabling of primary accounts without explicit primary-status transfer).
- **SSRF & Injection Protection:**
  - Push subscription endpoints require `https:`, block private/loopback/link-local/reserved IPs both syntactically (Zod) and via DNS resolution (`notificationService.js`).
  - Assignment URLs enforce `http:`/`https:` on both backend (`assignmentSchemas.js`) and frontend (`Assignments.jsx`).
  - Bulk import error CSVs escape formula-injection prefixes (`= + - @ \t \r`).
  - Production error reporting sanitizes PII/JWTs/UTRs recursively and signs n8n webhooks with HMAC-SHA256 + 300s timestamp skew verification.

---

## 3. Core Cross-Cutting Subsystems

### 3.1 Authentication & Single-Flight Refresh
- Access tokens (`24h`) and rotating refresh tokens (`7d`, `jti` + `pwSig = sha256(passwordHash).slice(0,16)`) are carried via `Authorization: Bearer` (no cookies).
- Both web (`frontend/src/lib/api.js`) and mobile/shared (`packages/shared/src/api/client.ts`) intercept `401 TOKEN_EXPIRED` using a single-flight mutex (`isRefreshing` + `failedQueue`) calling raw `POST /api/auth/refresh`, preventing concurrent refresh storms and preserving rotated tokens.
- Hard lockout codes (`ACCOUNT_DISABLED`, `ACCOUNT_ARCHIVED`, `SCHOOL_EXPIRED`, `SCHOOL_ARCHIVED`, `SCHOOL_INACTIVE`) clear local/SecureStore credentials and redirect to `/login` preserving the return path.

### 3.2 SaaS Subscription & Feature Flag Engine
- **10 Canonical Features:** `students`, `teachers`, `notices` (`isCore: true`, never disabled) and `attendance`, `assignments`, `timetable`, `academic_calendar`, `fees`, `reports`, `bulk_import` (`isCore: false`).
- **Subscription Lifecycle:** `TRIAL`, `ACTIVE`, and `GRACE_PERIOD` grant feature access while `startsAt <= now` and `expiresAt > now`.
- **Quota Enforcement:** `assertUserQuotaInTx` acquires a PostgreSQL transaction-scoped advisory lock (`pg_advisory_xact_lock`) before counting active/non-archived `STUDENT`/`TEACHER` rows against plan/override limits.

### 3.3 Financial Architecture (Fees, UPI, & SaaS Billing)
- **Dual Unit Contract:** Fee invoices, payments, dashboards, and bulk-import previews store and return **integer paise**, while creation/update inputs accept **rupees** (converted via `Math.round(amount * 100)`). Report endpoints (`ReportDTOs.js`) convert paise to **INR** (`/ 100`) before returning.
- **Concurrency Safety:** `lockInvoiceForUpdate` executes `SELECT ... FOR UPDATE` inside `$transaction` to serialize concurrent payments, edits, and UPI submissions/verifications. Active UTRs are additionally protected by a PostgreSQL partial unique index (`Payment_schoolId_utr_active_key`).
- **SaaS Billing:** `BillingOrderService` + `PaymentProcessingService` support `MONTHLY`, `QUARTERLY`, `YEARLY`, and `ONCE` (`2099-12-31T23:59:59.999Z` school `validUntil` sentinel), guarded by partial unique index `PaymentTransaction_paymentOrderId_success_key`.

### 3.4 Design Token & Dynamic School Theme Architecture
- **Canonical Source:** `packages/shared/src/theme/tokens.ts` defines the platform-agnostic color palettes, brand/auth colors, semantic colors, spacing (`4px` grid), radii, typography, and shadow specs.
- **Web (`frontend/src/styles/tokens.css`):** Exposes all tokens via Tailwind v4 `@theme static` and `:root` custom properties (`--color-*`, `--space-*`, `--padding-*`, `--margin-*`, `--gap-*`, `--text-*`, `--radius-*`, `--shadow-*`, `--gradient-*`), plus non-CSS `@react-pdf/renderer` mirror `frontend/src/styles/pdfTokens.js`.
- **Mobile (`mobile/src/theme/`):** `tokens.ts` re-exports shared scales plus RN `shadows`; `ThemeProvider` consumes `useAuthStore` `schoolSettings.themeColor` via `computeSchoolThemeVars`.
- **Dynamic School Color:** `--app-theme-color` (web `document.documentElement.style`) and `computeSchoolThemeVars` (mobile JS) both mix the school hex in linear sRGB (`10/20/40/60/80%` white for `50..400`, `85/70/50/30/15%` black for `600..950`) so `blue-*` tokens re-skin immediately per tenant.

---

## 4. Client Rendering & Platform Strategy

| Aspect | Webapp (`frontend/`) | Android App (`mobile/`) |
|---|---|---|
| **Routing** | React Router 7 (`App.jsx`), role-gated `ProtectedRoute` | Expo Router 58 (`app/(app)/_layout.tsx` + `super-admin/_layout.tsx`) |
| **Rendering / SEO** | Static SSR prerender for `/login` & `/user-guide*` (`scripts/prerender.mjs`), safe conditional `hydrateRoot`, Cloudflare `_headers` `noindex` for app routes | Native React Native views + Android hardware `BackHandler` hooks |
| **Token Persistence** | `localStorage` (`token`, `refreshToken`) + `sessionStorage` redirect | `expo-secure-store` on native, `localStorage` on Expo web |
| **Offline / Network** | Standard Axios error feedback; SW handles Web Push only | `networkStatus.ts` Axios interceptor + `AppState` `/health` probe + `OfflineBanner` |
| **Documents & Files** | `@react-pdf/renderer` A4 PDF viewer/download + `qrcode` | `expo-print` + `expo-sharing` HTML->PDF + `expo-file-system` cache CSV share |
| **UPI Payments** | `qrcode` data URL + `upi://pay?` mobile anchor + multipart proof | `react-native-qrcode-svg` + Android `<queries>` (`withUpiQueries.js`) `Linking.openURL` + `ImagePicker` |
