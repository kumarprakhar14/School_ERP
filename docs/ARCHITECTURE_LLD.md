# SchoolChakra — Low-Level Design (LLD)

> **Scope:** Exact implementation mechanics across `backend/`, `frontend/`, `packages/shared/`, and `mobile/` verified from source files.

---

## 1. Backend Low-Level Design (`backend/`)

### 1.1 Environment, Startup & Cron (`src/config/*`, `src/server.js`, `src/utils/cron.js`)
- `env.js` calls `dotenv.config()` and `requireEnv()` synchronously on import:
  - **Required:** `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`.
  - **Optional:** `PORT` (`5000`), `NODE_ENV` (`development`), `API_URL` (`http://localhost:5000/api/health`), `VAPID_SUBJECT`, `ERROR_REPORTING_WEBHOOK_URL`, `ERROR_REPORTING_WEBHOOK_SECRET`, `APP_VERSION` (`1.0.0`), `RENDER_GIT_COMMIT` (`local-build`), `DATABASE_SSL_CA`, `DATABASE_SSL_REJECT_UNAUTHORIZED` (`!== 'false'`).
- `server.js` starts `cronJob.start()` **only when `NODE_ENV === 'production'`** (`pingJob`: `*/14 * * * *` GET `config.apiUrl` with 10s timeout; `attendanceAutoSaveJob`: `0 0 * * *` updates `Attendance` rows where `isLocked: true, isSaved: false, lockedAt < now - 48h` to `isSaved: true`), calls `initializeWebPush()`, and starts `app.listen(config.port)`. No `SIGTERM`/`SIGINT` shutdown hooks exist.

### 1.2 Middleware & Error Pipeline (`src/app.js`, `src/middlewares/*`, `src/errors/index.js`, `src/validators/validate.js`)
1. `x-powered-by` disabled; `trust proxy = 1`.
2. Security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `Strict-Transport-Security: max-age=31536000; includeSubDomains` (`production` only).
3. `requestContextMiddleware`: creates `AsyncLocalStorage` `Map`, validates incoming `X-Request-Id` against `/^[A-Za-z0-9_-]{1,64}$/` or assigns `uuidv4()`, sets `X-Request-Id` header.
4. `cors(corsOptions)`: `PROD_ORIGINS` (`https://app.schoolchakra.com`, `https://www.app.schoolchakra.com`, `https://schoolchakra.com`, `https://www.schoolchakra.com`) + `DEV_ORIGINS` (non-production); allows missing `Origin`.
5. `morgan('dev')` -> `express.json({ limit: '1mb' })`.
6. `GET /api/health`: returns static `200 { status: 'OK', message: 'SchoolChakra API is running' }` before `globalApiLimiter`.
7. `app.use('/api', globalApiLimiter, apiRoutes)` (`600 req / 15m`, skips `NODE_ENV === 'test'`).
8. `404` handler (`{ message: 'API Endpoint Not Found' }`).
9. Global error handler: runs `cleanupUploadedFiles(req)` (destroys uploaded Cloudinary `file.filename` assets), then maps:
   - `CORS:` -> `403`
   - JSON `SyntaxError` / `MulterError` / `ZodError` / Prisma `P2003` -> `400`
   - `err.isOperational` (`AppError`, `ValidationError`, `BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`) -> `err.statusCode`
   - Prisma `P2002` -> `409`; Prisma `P2025` -> `404`
   - Other numeric 4xx -> `err.statusCode || err.status`
   - Fallback `500` -> fires `reportError(err, getContext())` (production only) and returns generic masked message.
- **`validate.js` Contract:** Writes parsed query params to **`req.validatedQuery`** (leaving Express 5 `req.query` unmutated) and mutates `req.body` / `req.params`. Cleans up Cloudinary uploads before returning `400` on `ZodError`.

### 1.3 Auth & Refresh Lifecycle (`utils/jwt.js`, `authMiddleware.js`, `authController.js`)
- `generateAccessToken(userId, schoolId, role)`: `24h` HS256 JWT (`JWT_SECRET`).
- `generateRefreshToken(userId, schoolId, role, extra)`: `7d` JWT (`JWT_REFRESH_SECRET`) carrying `jti: crypto.randomUUID()` and `pwSig: sha256(passwordHash).slice(0, 16)`.
- `revokedRefreshJtis`: process-local `Map<jti, expiresAtMs>` capped at `10000` (FIFO eviction + expiry pruning).
- `authMiddleware`: verifies JWT, executes `prisma.user.findUnique` every request (`id, role, schoolId, isActive, isArchived, school.{name, status, isArchived}`), overwrites `req.user.role` and `req.user.schoolId` from DB, and writes `userId`, `userRole`, `schoolId`, `schoolName` to `AsyncLocalStorage`.
- `login` (`POST /api/auth/login`, `10 req / 15m`): accepts `{ erpId, password, schoolId? }`; if `schoolId` omitted, checks all matching `erpId` users with `bcrypt.compare` and rejects ambiguity (`>1` match). Blocks expired schools for all roles except `SUPER_ADMIN` and `ADMIN`.
- `refreshToken` (`POST /api/auth/refresh`, `30 req / 15m`): checks `isRefreshTokenRevoked(jti)`, re-queries DB user & school, checks `pwSig`, revokes old `jti`, issues new token pair.

### 1.4 Feature Evaluation & Quota Locks (`featureContextLoader.js`, `featureEvaluator.js`, `feature.middleware.js`, `userQuotaService.js`)
- `contextCache`: bounded `Map` (`30s` TTL, max `500` entries); bypassed inside `$transaction` or with `bypassCache: true`.
- `evaluateAccess(context, featureKey, now)` precedence:
  1. Active `Feature` exists (`FEATURE_NOT_FOUND`)
  2. Active `GlobalFeatureFlag`: `isEnabled === false` blocks non-core (`GLOBAL_DISABLED`) while keeping `isCore` enabled (`CORE_FEATURE`); `isEnabled === true` enables (`GLOBAL_ENABLED`) with override or plan limit
  3. Active unexpired `SchoolFeatureOverride` (`OVERRIDE_ENABLED` / `OVERRIDE_DISABLED`, cannot disable `isCore`)
  4. `isCore === true` (`students`, `teachers`, `notices`) always enabled (`CORE_FEATURE`)
  5. Active unexpired `SchoolSubscription` (`status IN ['ACTIVE', 'TRIAL', 'GRACE_PERIOD']`, `startsAt <= now`, `expiresAt === null || expiresAt > now`, and `trialEndsAt > now` for `TRIAL`)
  6. `PlanFeature` lookup (`FEATURE_INCLUDED`, `FEATURE_DISABLED_IN_PLAN`, `FEATURE_NOT_INCLUDED`)
- `assertUserQuotaInTx(tx, schoolId, role, count)` runs `SELECT pg_advisory_xact_lock(hashtext('quota:' + schoolId + ':' + role))`, loads fresh `tx` context, and checks `user.count({ where: { schoolId, role, isArchived: false } })` against `limit.value`.

### 1.5 Domain State Machines & Concurrency

#### Attendance State Machine (`attendanceController.js`, `academicCalendarService.js`, `cron.js`)
- Working day check: `academicCalendarService.getEffectiveStatus(schoolId, date)` resolves `AcademicCalendarOverride` > Sunday (`getUTCDay() === 0` -> `HOLIDAY`) > `WORKING`.
- `markAttendance`, `lockAttendance`, and `saveAttendance` reject non-`WORKING` days (`HOLIDAY` / `VACATION`); `unlockAttendance` remains allowed.
- `markAttendance` deletes & recreates day records inside `$transaction` only if no record has `isLocked || isSaved`.
- `cron.js` auto-promotes `isLocked: true, isSaved: false` records older than 48h to `isSaved: true`.

#### Fee Invoice & UPI Payment Flow (`feeController.js`, `paymentController.js`, `invoiceLock.js`)
- `lockInvoiceForUpdate(tx, invoiceId, schoolId)` executes `SELECT id FROM "FeeInvoice" WHERE id = $1 AND "schoolId" = $2 FOR UPDATE`.
- `recordPayment`: locks invoice, checks `amountPaise <= (totalAmount - sum(SUCCESS))`.
- `submitPayment` (UPI): locks invoice, checks `STUDENT` ownership (`invoice.studentId === userId`), computes `remainingDue = totalAmount - sum(SUCCESS + PENDING_VERIFICATION)`, forces full `remainingDue`, enforces case-insensitive UTR uniqueness (`status !== 'REJECTED'`).
- `verifyPayment`: locks invoice, blocks self-verification (`receivedBy === userId || studentId === userId`), re-checks `remainingDue` on `approve`, atomically updates `where: { id, schoolId, status: 'PENDING_VERIFICATION' }`.

#### 7-Stage Fee Bulk Import (`feeImportService.js`)
`UPLOADED` -> `VALIDATED` (requires `Total Fee`, `Amount Paid`, `Month 1..12`, `Year 2000..2100`, `ERP ID | Student Name`) -> `MATCHED` (L1 `erpId`, L3 `Name|Class|Section`) -> `AWAITING_RESOLUTION` | `READY_FOR_PREVIEW` (`reconcileMatching` / `resolveAmbiguity`) -> `READY_FOR_CONFIRMATION` (`previewFees`, checks `amountPaid <= totalFee`, converts to paise) -> `PROCESSING` (atomic `updateMany` claim, 5-min `$transaction` creating `FeeInvoice` & optional `Payment`) -> `COMPLETED` | `FAILED`.

#### SaaS Billing Processing (`billingOrder.service.js`, `paymentProcessing.service.js`)
`CREATED` -> `AWAITING_PAYMENT` (24h expiry, `DummyProvider` blocked in `production`) -> `processVerifiedPayment`: verifies integer-paise amount & currency equality, atomically claims `PaymentOrder` -> `PAID`, cancels future scheduled subs, extends from max active `expiresAt` (`addMonthsClamped` for `MONTHLY`/`QUARTERLY`/`YEARLY`; `null` for `ONCE`), updates `School.validUntil` (`2099-12-31T23:59:59.999Z` sentinel for `ONCE`), records `PaymentTransaction`, and invalidates feature cache.

### 1.6 Prisma Schema, Indexes & Drift (`backend/prisma/`)
- **14 Enums, 29 Models** in `schema.prisma`.
- **SQL-Only Partial Unique Indexes:**
  - `Payment_schoolId_utr_active_key` (`("schoolId", "utr") WHERE "utr" IS NOT NULL AND "status" <> 'REJECTED'`)
  - `PaymentTransaction_paymentOrderId_success_key` (`("paymentOrderId") WHERE "status" = 'SUCCESS'`)
- **Schema vs Migration Drift (`0_init/migration.sql`):** `FeeStructure.schoolId`, `FeeInvoice.schoolId`, `Payment.schoolId`, and `ImportJob.schoolId` have `@relation` in `schema.prisma` without SQL `FOREIGN KEY` constraints in `0_init/migration.sql`.

### 1.7 Production Incident Pipeline (`errorReportingService.js`, `Error_Reporting_System.json`)
- Active only in `production`. Sanitizes error/request payloads (`MAX_SANITIZE_DEPTH = 6`, cycle-safe, redacts keys/JWTs/emails/phones/UTRs, masks IPs), deduplicates `ProductionError` by SHA-256 fingerprint, signs HMAC-SHA256 webhook (`X-Webhook-Timestamp`, `X-Webhook-Signature`), which n8n verifies (`<= 300s` skew), runs prompt-injection-guarded `models/gemini-3.5-flash` analysis on first occurrence, logs `ProductionErrorAnalysis`, and emails alerts via Gmail & Resend.

---

## 2. Frontend Low-Level Design (`frontend/`)

### 2.1 Build, Prerender & Hydration (`vite.config.js`, `scripts/prerender.mjs`, `src/main.jsx`, `src/seo/routeMeta.js`)
- `vite.config.js` bundles `public/docs/{home,admin,teacher,student,accounts}.md` into `virtual:user-guides`.
- `scripts/prerender.mjs` renders `src/entry-prerender.jsx` (`StaticRouter`) for `/login`, `/user-guide`, `/user-guide/{admin,teacher,student,accounts}` into `dist/*.html` with `data-prerendered="true"` and head tags from `buildHeadTagsHtml`.
- `main.jsx` preloads `UserGuide.jsx` on `/user-guide*` and calls `hydrateRoot()` **only** when `data-prerendered="true"` and `!localStorage.getItem('token')`.

### 2.2 Auth, API Interceptors & Utilities (`src/store/authStore.js`, `src/lib/*`, `src/services/api/*`)
- `authStore.js` manages `{ user, token, refreshToken, isLoading, isInitialized, isLoggingOut }`, sets `--app-theme-color` on `document.documentElement.style`, syncs token changes via `registerAuthSync`, and fires `unsubscribeFromPush` + `POST /auth/logout` (`_skipAuthRefresh: true`) on logout.
- `lib/api.js` implements single-flight refresh (`isRefreshing`/`failedQueue`) on `401 TOKEN_EXPIRED`, synchronous `window.alert()` + session clear on `FORCE_LOGOUT_CODES`, and `toast.error` on `403 SCHOOL_EXPIRED_ADMIN`.
- `lib/sanitizeRedirect.js` blocks `//`, `\`, control chars, and non-`/` redirects.
- `lib/unwrapPaginated.js` normalizes dual response envelopes and `X-Total-*` headers.
- `lib/pushNotification.js` handles SW registration (`/serviceWorker.js`) and `403` stale-subscription recovery.

### 2.3 Design Tokens (`src/styles/tokens.css`, `src/index.css`, `src/styles/pdfTokens.js`)
- `tokens.css` uses `@theme static`, `:root`, and `@utility` to define `--color-blue-50..950` (`color-mix` from `--app-theme-color`), full color palettes, `--color-brand-*`, `--color-auth-*`, semantic colors, `--font-*`, `--text-2xs..display`, `--text-hero-*`, `--font-weight-*`, `--tracking-*`, `--leading-*`, `--spacing: 0.25rem`, `--space-0..24`, `--padding-*`, `--margin-*`, `--gap-*`, `--radius-*`, `--shadow-*`, `--z-*`, `--size-*`, `--gradient-auth-*`, and semantic layout/hero `@utility` classes.
- `pdfTokens.js` mirrors static hex/spacing/font constants (`DEFAULT_THEME_COLOR`, `QR_COLORS`, `PDF_COLORS`, `PDF_FONTS`, `PDF_SPACING`, `PDF_RADII`) for `@react-pdf/renderer` and JS theme/QR defaults.

### 2.4 Component & Page Architecture
- **17 Components:** `Layout`, `Sidebar`, `Navbar`, `ProtectedRoute`, `SeoHead`, `Wordmark`, `BetaNoticeBanner`, `PushNotification`, `UpiPaymentModal`, `PaymentVerification`, `InvoiceDocument`, `PaymentReceiptDocument`, `ReportBugModal`, `ConfirmDialog`, `EntityCombobox`, `ErrorBoundary`, `ResponsiveTable`.
- **42 Pages:** 12 core (`Login`, `NotFound`, `UserGuide`, `Notifications`, `Profile`, `Academics`, `Assignments`, `Attendance`, `TimeTable`, `Fees`, `InvoicePage`, `PaymentReceiptPage`), 6 admin (`AcademicCalendar`, `AdminUserProfile`, `BulkImport`, `FeeImportWizard`, `Settings`, `UserManagement`), 6 dashboard (`index`, `AdminDashboard`, `AccountsDashboard`, `GeneralDashboard`, `FallbackDashboard`, `utils`), 4 reports (`ReportsDashboard`, `ReportFilterBar`, `AttendanceReportTab`, `FeeReportTab`), and 14 super-admin pages.

---

## 3. Shared & Mobile Low-Level Design (`packages/shared/`, `mobile/`)

### 3.1 `@schoolchakra/shared` (`packages/shared/src/`)
- **18 Modules exported from `src/index.ts`:**
  - Types (`types/auth.ts`, `types/domain.ts`)
  - API (`api/client.ts`, `api/multipart.ts`, `api/unwrapPaginated.ts`, `api/createDomainApis.ts` + 4 domain modules)
  - Vanilla Zustand store (`store/authStore.ts`)
  - Theme & Tokens (`theme/computeSchoolThemeVars.ts`, `theme/tokens.ts`)
  - Routing & Formatters (`routing/resolveNotificationRoute.ts`, `formatters/money.ts`, `formatters/date.ts`)
  - Pure Helpers (`helpers/{attendance,dashboard,feeImport,fees,notifications,timetable}.ts`)

### 3.2 `@schoolchakra/mobile` (`mobile/`)
- **Android Native Config:** `app.json` (`com.schoolchakra.app`, blocks `RECORD_AUDIO`, photos-only `expo-image-picker`, R8 + resource shrinking), `plugins/withUpiQueries.js` (`upi` intent query in `AndroidManifest.xml`), `eas.json` (4 profiles), `metro.config.js` (watches `../packages/shared`).
- **Mobile Runtime Libs (`src/lib/`):** `env.ts` (`10.0.2.2:5000/api` Android emulator default), `tokenStorage.ts` (`expo-secure-store` on native, `localStorage` on web), `auth.ts` + `api.ts`, `networkStatus.ts` (Axios + `AppState` `/health` monitor), `feeDocuments.ts` (`expo-print` + `expo-sharing`), `csvFiles.ts` (`expo-file-system` cache + `expo-sharing`), `toast.tsx`.
- **Theme, Content, Components & Screens:** `src/theme/{tokens,ThemeProvider}`, `src/content/guides/index.ts`, 32 components under `src/components/`, and 34 Expo Router screens/layouts under `app/`.

---

## 4. Known Source-Level Gaps & Inconsistencies

1. **Backend:**
   - `authMiddleware` does not validate `pwSig` or a `passwordChangedAt` timestamp (24h access tokens outlive password changes/logouts); `revokedRefreshJtis` & `contextCache` are process-local `Map`s.
   - `PUT /api/users/:userId` lacks `enforceUserQuota` middleware (enforced inside controller `$transaction` instead); `schoolSubscription.routes.js`, `globalFlag.routes.js`, and `academicCalendar.routes.js` GETs lack Zod schemas.
   - `feeController.deletePayment` omits `lockInvoiceForUpdate`; unpaginated `getFeeSummary` & `FeeSummaryRepository` omit `isArchived: false`; `billing.controller.simulatePayment` omits `order.schoolId === req.user.schoolId` check; `reportsController` passes `req.query` on 3 endpoints instead of `req.validatedQuery`; `bugQuerySchema` accepts `'RESOLVED'` absent from Prisma `BugStatus`; `dashboardService` uses local `setHours(0,0,0,0)` instead of UTC midnight.
2. **Frontend:**
   - `ProtectedRoute` enforces roles only (no client-side feature-flag gating); Part A web design-token migration (`frontend/src/` consuming `tokens.css` / `pdfTokens.js`, plus dead `App.css` removal) is complete, while `mobile/` Part B migration remains pending.
   - `services/api/subscription.js` returns raw Axios promises unlike `academicCalendar.js`/`reports.js`; `ReportBugModal.jsx` has no client-side 5MB byte check; `usePushNotification` doesn't refresh `permission` on denial.
3. **Mobile:**
   - `app/(app)/admin/*` has no `admin/_layout.tsx` route guard (relies on `NavConfig.ts` + backend); `fees.tsx` `outstandingInvoices` and invoice-delete checks filter the currently loaded `feeHistory` page in memory; `FeeImportWizard.tsx` Step 2 `users.list({ role: 'STUDENT' })` omits high `limit`.
