# `backend/` — Agent Guide (`AGENTS.md`)

Read root `../AGENTS.md` first. This guide captures the entire `backend/` architecture, middleware stack, routes, controllers, services, repositories, Prisma schema, and known invariants so you can work safely without scanning every file.

---

## 1. Runtime, Entrypoint & Middleware Pipeline

- **Stack:** Node ESM (`"type": "module"`), Express `5.2.1`, Prisma `7.8.0` (`@prisma/adapter-pg` + `pg` `8.21.0`), Zod `4.4.3`, `bcryptjs`, `jsonwebtoken`, `multer` + `cloudinary`, `exceljs`, `web-push`, `cron`, `express-rate-limit`, `resend` + `inngest` (notification engine, §6).
- **Scripts (`backend/package.json`):** `npm run dev` (`node --watch src/server.js`), `npm start` (`node src/server.js`), `npm test` (`node --test tests/*.test.js`), `postinstall` (`npx prisma generate`).
- **Required Env (`src/config/env.js`):** `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`. Optional/defaulted: `PORT=5000`, `NODE_ENV=development`, `API_URL=http://localhost:5000/api/health`, `FRONTEND_URL=https://app.schoolchakra.com` (links in notification emails), `VAPID_SUBJECT`, `ERROR_REPORTING_WEBHOOK_URL`, `ERROR_REPORTING_WEBHOOK_SECRET`, `APP_VERSION`, `RENDER_GIT_COMMIT`, `DATABASE_SSL_CA`, `DATABASE_SSL_REJECT_UNAUTHORIZED`, `RESEND_API_KEY`, `RESEND_FROM_ADDRESS`, `RESEND_FROM_NAME`, `RESEND_REPLY_TO`, `RESEND_WEBHOOK_SECRET`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`.
- **Startup (`src/server.js`):** Starts `cronJob` (`utils/cron.js` — `*/14` keepalive + `0 0` auto-saves locked attendance >48h) **only when `NODE_ENV === 'production'`**, calls `initializeWebPush()`, starts the notification outbox publisher (5s poll, batch 10, 5-min lease), and calls `app.listen(config.port)`. `SIGTERM`/`SIGINT` stop the publisher and close the HTTP server gracefully.

### Express Execution Order (`src/app.js`)
1. `app.disable('x-powered-by')` + `app.set('trust proxy', 1)`
2. Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, plus `Strict-Transport-Security` in `production`)
3. `requestContextMiddleware` (`middlewares/requestContext.middleware.js`): initializes `AsyncLocalStorage` (`utils/requestContext.js`), validates `X-Request-Id` (`^[A-Za-z0-9_-]{1,64}$`) or generates `uuidv4()`, sets `X-Request-Id` header
4. `cors(corsOptions)` (`config/cors.js`): `PROD_ORIGINS` (`https://app.schoolchakra.com`, `https://www.app.schoolchakra.com`, `https://schoolchakra.com`, `https://www.schoolchakra.com`), plus `DEV_ORIGINS` (`localhost:3000/5173/5174`, `127.0.0.1:3000`) when non-production; allows missing `Origin` (mobile/native/curl); `credentials: true`
4a. `POST /api/webhooks/resend` (`express.raw`, **before** `express.json()`) — Svix-verified Resend delivery webhooks; parses `type`/`data` from the JSON body
5. `morgan('dev')`
6. `express.json({ limit: '1mb' })`, then `app.use('/api/inngest', serve(...))` — Inngest function endpoint (`processNotificationEvent`, `deliverChannelNotification`)
7. `GET /api/health` — static `200 { status: 'OK', message: 'SchoolChakra API is running' }` (no DB probe, mounted **before** `globalApiLimiter`)
8. `app.use('/api', globalApiLimiter, apiRoutes)` — `600 req / 15m` per IP (`skip` when `NODE_ENV === 'test'`)
9. 404 JSON fallback (`404 { message: 'API Endpoint Not Found' }`)
10. Global error handler `(err, req, res, next)`

---

## 2. Protection Gates, Auth, Tenancy & Feature Flags

### Authentication (`middlewares/authMiddleware.js`, `utils/jwt.js`, `controllers/authController.js`)
- **Bearer-only:** Reads `Authorization: Bearer <token>`. No cookies.
- **Access token (`24h`):** `{ userId, schoolId, role }` signed with `JWT_SECRET`.
- **Refresh token (`7d`):** `{ userId, schoolId, role, jti, pwSig }` signed with `JWT_REFRESH_SECRET` (`pwSig = sha256(passwordHash).slice(0, 16)`). Revoked `jti`s live in process-local `revokedRefreshJtis` `Map` (`MAX_REVOKED_CACHE = 10000`).
- **`authMiddleware`:** Verifies JWT, then queries `prisma.user.findUnique` **on every request** (`id, role, schoolId, isActive, isArchived, school.{name, status, isArchived}`). Overrides JWT claims with authoritative DB `role` & `schoolId`, populates `AsyncLocalStorage`, and rejects `401` with `USER_NOT_FOUND`, `ACCOUNT_ARCHIVED`, `ACCOUNT_DISABLED`, `SCHOOL_ARCHIVED`, `SCHOOL_INACTIVE`, `TOKEN_EXPIRED`, or `INVALID_TOKEN`.
  - *Gotcha:* `authMiddleware` does **not** check `pwSig`, so 24h access tokens remain valid after password change or `/auth/logout` (only `/auth/refresh` checks `pwSig` and `revokedRefreshJtis`).
- **`roleMiddleware(roles)`:** Returns `403` unless `roles.includes(req.user.role)`.
- **Auth Rate Limiters (`routes/auth.routes.js`):** `loginLimiter` (10 req / 15m) and `refreshLimiter` (30 req / 15m) — neither skips `NODE_ENV === 'test'`. `POST /api/auth/logout` is unauthenticated.

### Multi-Tenant Isolation (`middlewares/schoolMiddleware.js`)
- **Authoritative tenant:** `req.user.schoolId` (`req.schoolId` is never set; no `x-school-id` impersonation exists).
- **`schoolValidityMiddleware`:** Skips for `SUPER_ADMIN`. Rejects missing school (`403`/`404`), `school.isArchived` (`401 SCHOOL_ARCHIVED`), `school.status === 'INACTIVE'` (`401 SCHOOL_INACTIVE`), and expired `school.validUntil < now` (`403 SCHOOL_EXPIRED_ADMIN` for `ADMIN`, `401 SCHOOL_EXPIRED` for other roles).
- **`schoolActiveMiddleware`:** Same checks **except** `validUntil` (mounted on `/api/billing` so expired school `ADMIN`s can renew).
- **`requireSchoolContext`:** Blocks `!req.user?.schoolId` (`400 SCHOOL_CONTEXT_REQUIRED` for `SUPER_ADMIN`, `403` otherwise). Mounted on 10 school routers (`academic-calendar`, `assignments`, `attendance`, `classes`, `dashboard`, `fees`, `import`, `notices`, `timetable`, `reports`).

### Feature Gating & Quotas (`middlewares/feature.middleware.js`, `services/featureContextLoader.js`, `services/featureEvaluator.js`, `services/userQuotaService.js`)
- **10 Canonical Keys (`config/features.js`):**
  - Core (`isCore: true`, cannot be disabled): `students`, `teachers`, `notices`.
  - Non-core (`isCore: false`): `attendance`, `assignments`, `timetable`, `academic_calendar`, `fees`, `reports`, `bulk_import`.
- **`requireFeature(options)`:** Fail-closed (`403`). Permits `SUPER_ADMIN` without `schoolId`; caches context in `contextCache` (30s TTL, max 500 entries, bypassed inside `$transaction`).
- **Evaluation Precedence (`featureEvaluator.js`):**
  1. Active system `Feature` (`FEATURE_NOT_FOUND` if missing/inactive)
  2. Active `GlobalFeatureFlag` (`GLOBAL_DISABLED` for non-core; `GLOBAL_ENABLED` using override or plan limit)
  3. Active unexpired `SchoolFeatureOverride` (`OVERRIDE_ENABLED` / `OVERRIDE_DISABLED`, cannot disable `isCore`)
  4. Core guarantee (`isCore === true` -> `CORE_FEATURE`)
  5. Active unexpired `SchoolSubscription` (`status IN ['ACTIVE', 'TRIAL', 'GRACE_PERIOD']` -> `GRACE_PERIOD` grants active access until `expiresAt`)
  6. `PlanFeature` mapping (`FEATURE_INCLUDED` / `FEATURE_DISABLED_IN_PLAN` / `FEATURE_NOT_INCLUDED`)
- **Quota Lock (`userQuotaService.js`):** `assertUserQuotaInTx(tx, schoolId, role, count)` acquires `pg_advisory_xact_lock(hashtext('quota:' + schoolId + ':' + role))` and checks `isArchived: false` counts against `limit.value` for `STUDENT`/`TEACHER`.
  - *Gotcha:* `POST /api/users` runs `enforceUserQuota` middleware, while `PUT /api/users/:userId` omits the middleware (though `userController.updateUser` enforces `assertUserQuotaInTx` inside `$transaction` on role changes).

### Validation & Error Mapping (`validators/validate.js`, `errors/index.js`, `app.js`)
- `validate({ body, query, params })`: Stores parsed query on **`req.validatedQuery`** (leaving Express 5 `req.query` raw!) and deletes uploaded Cloudinary files on `ZodError` (`400 { message: 'Validation failed', errors: [{ field, message }] }`).
- `AppError` (`isOperational = true`): `ValidationError`/`BadRequestError` (`400`), `UnauthorizedError` (`401`), `ForbiddenError` (`403`), `NotFoundError` (`404`), `ConflictError` (`409`).
- Global handler cleans up Cloudinary uploads, maps `CORS:` -> `403`, JSON `SyntaxError` / `MulterError` / `ZodError` / `P2003` -> `400`, `P2002` -> `409`, `P2025` -> `404`, and masks `500` errors while firing `errorReportingService.reportError()` in `production` (HMAC-SHA256 n8n webhook + `ProductionError` deduplication).

---

## 3. Route, Controller, Service & Repository Map

Mounted under `/api` in `src/routes/index.routes.js`:

| Prefix | Route -> Controller -> Key Services / Repos | Notes & Guardrails |
|---|---|---|
| `/auth` | `auth.routes.js` -> `authController.js` + `utils/jwt.js` + `passwordResetService.js` + `emailChangeService.js` | `login` supports optional `schoolId`, rejects ambiguous multi-school `erpId`. `refresh` rotates `jti` & checks `pwSig`. Public `POST /forgot-password`, `GET /reset-password/validate`, `POST /reset-password`, `GET /verify-email/validate`, `POST /verify-email`, `GET /revoke-email-change/validate`, `POST /revoke-email-change`. |
| `/schools` | `school.routes.js` -> `schoolController.js` | `ADMIN` `/settings` (`uploadImage.single('logo')`); `SUPER_ADMIN` CRUD, lifecycle, 29-table cascading `deleteSchool`, default plan assignment. |
| `/users` | `user.routes.js` -> `userController.js` + `erpService.js` + `userQuotaService.js` + `emailChangeService.js` + `passwordResetService.js` | Self-service routes (`/me/email/start`, `/me/email/verify-old-otp`, `/me/email/verify-new-otp`, `/me/email/resend-otp`, `/me/email/send-verification`, `/me/password-reset`, mounted before `/:userId`): password check + zero-PII `EMAIL_TAKEN` + old-then-new OTP + 24h revoke link to old email. Admin email changes mark `emailVerifiedAt = null` and send a 24h verification link. |
| `/classes` | `class.routes.js` -> `classController.js` | Tenant-scoped Class/Section CRUD (`deleteSection` hard-deletes) + paginated student lists. |
| `/attendance` | `attendance.routes.js` -> `attendanceController.js` + `academicCalendarService.js` | Feature `attendance`; UTC `YYYY-MM-DD`; `TEACHER` section check; `ensureWorkingDay` blocks `HOLIDAY`/`VACATION` on `mark`/`lock`/`save`; lock/save immutability in `$transaction`. |
| `/notices` | `notice.routes.js` -> `noticeController.js` + `notificationService.js` | Feature `notices`; `targetRoles` filtering; author/Admin edit/delete check; fire-and-forget Web Push. |
| `/assignments` | `assignment.routes.js` -> `assignmentController.js` + `notificationService.js` | Feature `assignments`; `uploadDocument.single('file')` (10MB); `isSafeHttpUrl` check on student URL submissions; verifies student belongs to assignment section. |
| `/fees` | `fee.routes.js` -> `feeController.js`, `invoice.controller.js`, `payment.controller.js`, `paymentController.js`, `FeeSummaryRepository`, `TransactionHistoryRepository`, `invoiceLock.js` | Feature `fees`; paise storage; `lockInvoiceForUpdate` (`FOR UPDATE`) in `recordPayment`/`updateInvoice`/`deleteInvoice`/`updatePayment`/`submitPayment`/`verifyPayment` *(gap: `deletePayment` omits `lockInvoiceForUpdate`)*. UPI forces full `remainingDue`, case-insensitive UTR uniqueness, blocks self-verification. |
| `/dashboard` | `dashboard.routes.js` -> `dashboardController.js` + `dashboardService.js` | Feature-gated stats (`ADMIN`/`STUDENT`/fallback), `ACCOUNTS` (`/accounts`, feature `fees`, CTE `$queryRaw`), and paginated `/activities` (`ADMIN`/`ACCOUNTS`). *Gotcha: uses local `setHours(0,0,0,0)` instead of UTC midnight.* |
| `/timetable` | `timetable.routes.js` -> `timeTableController.js` | Feature `timetable`; Subjects (`deleteSubject` soft-archives), Periods (hard delete), `TimeTableEntry` (5-FK tenant validation, role-scoped reads). |
| `/import` | `import.routes.js` -> `importController.js` + `importService.js` + `feeImportService.js` + `spreadsheetParser.js` | Feature `bulk_import`, `ADMIN` only; Memory multer 5MB (`.xlsx/.csv`, max 5000 rows); student/teacher returns `400 text/csv` on row errors with formula neutralization; 7-stage `ImportJob` fee pipeline (`confirmFees` 5m `$transaction`). |
| `/bugs` | `bug.routes.js` -> `bugController.js` | `uploadImage.array('screenshots', 3)`; `SUPER_ADMIN` `getAllBugs`/`updateBugStatus` *(gap: `bugQuerySchema` accepts `'RESOLVED'` unlike `BugStatus` enum)*. |
| `/search` | `search.routes.js` -> `searchController.js` + `searchService.js` | Min 3 chars; role- & feature-gated; logs `SearchLog` fire-and-forget. |
| `/push` & `/notifications` | `pushNotification.routes.js`, `notification.routes.js` -> `notificationService.js` | SSRF-safe push endpoint check (HTTPS + DNS IP check); `410`/`404` auto-cleanup; `UserNotification` pagination & mark-read. |
| `/plans`, `/features`, `/plan-features`, `/diagnostics`, `/subscriptions/*` | Platform SaaS routes -> respective controllers | `SUPER_ADMIN` only. Protects `isCore` features; invalidates feature cache (`invalidateFeatureContext`/`invalidateAllFeatureContexts`). *Note: `schoolSubscription.routes.js` and `globalFlag.routes.js` lack Zod validators.* |
| `/billing` | `billing.routes.js` -> `billing.controller.js` + `services/billing/*` | Uses `schoolActiveMiddleware`; `DummyProvider` blocked in `production`; `PaymentProcessingService` validates integer-paise equality, uses `2099-12-31T23:59:59.999Z` sentinel for `ONCE`, syncs `School.validUntil`. *Gap: `simulatePayment` omits `req.user.schoolId` check.* |
| `/academic-calendar` | `academicCalendar.routes.js` -> `academicCalendarController.js` + `academicCalendarService.js` | Feature `academic_calendar`; UTC date overrides > Sunday `HOLIDAY` > `WORKING`; `409` overlap rejection. *Note: GET routes lack query Zod; `updateOverrideSchema` checks dates only if both sent.* |
| `/reports` | `reports.routes.js` -> `reportsController.js` + `services/reports/*` + `AttendanceReportRepository` + `FeeReportRepository` | Feature `reports`; `ReportEngine` (max 5y UTC window); `ReportDTOs` converts paise to INR (`/ 100`). `comparative` returns `501`. *Note: 3 handlers read `req.query` instead of `req.validatedQuery`.* |

---

## 4. Prisma Schema & Migrations (`backend/prisma/`)

- **15 Enums & 34 Models** in `prisma/schema.prisma`, configured via `prisma.config.js` (`DIRECT_URL || DATABASE_URL`).
- **Schema vs Migration Drift (`0_init/migration.sql`):** `FeeStructure.schoolId`, `FeeInvoice.schoolId`, `Payment.schoolId`, and `ImportJob.schoolId` have `@relation` in `schema.prisma` but lack PostgreSQL `FOREIGN KEY` constraints in `0_init/migration.sql`.
- **SQL-Only Partial Unique Indexes:**
  - `Payment_schoolId_utr_active_key` (`UNIQUE ("schoolId", "utr") WHERE "utr" IS NOT NULL AND "status" <> 'REJECTED'`)
  - `PaymentTransaction_paymentOrderId_success_key` (`UNIQUE ("paymentOrderId") WHERE "status" = 'SUCCESS'`)
- **`User.schoolId` NULL Uniqueness:** `@@unique([schoolId, erpId])` allows duplicate `erpId` in PostgreSQL when `schoolId IS NULL` (`SUPER_ADMIN`).
- **Seeds:** `prisma/seed.js` (destructive reset + 4 plans + 10 features + school `660`), `prisma/seedDemoSchool.js` (idempotent demo school `808`, `--reset` flag).

---

## 5. Backend Editing Rules & Gotchas

1. Read `req.validatedQuery` in handlers behind `validate({ query })`; do not assume `req.query` was mutated under Express 5.
2. Always scope queries/mutations by `req.user.schoolId` (unless explicitly `SUPER_ADMIN`-only) and verify foreign-key targets (`sectionId`, `subjectId`, `periodId`, `teacherId`, `studentId`) belong to the same `schoolId`.
3. Never return `AppError` subclasses as raw `res.status(...).json(...)` in new code—pass operational errors to `next(err)` so the global error handler cleans up any Multer/Cloudinary uploads (`cleanupUploadedFiles`).
4. Run `npm test` in `backend/` (`node --test tests/*.test.js tests/notifications/*.test.js`) after changes.

---

## 6. Notification Engine (`src/notifications/`)

Event-driven pipeline: controllers `emitNotificationEvent` → Postgres transactional outbox (`NotificationOutbox`, idempotency-key unique) → publisher loop (`outbox/publisher.js`, SKIP LOCKED claim + lease/backoff) → Inngest (`app/notification.event.<TYPE>` → `consumer.js:processNotificationEvent`) → `eventRegistry.js` (47 events: gate, channels, audience, templates, Zod payload) → `audienceResolver.js` (singleUser/schoolByRoles/sectionStudents/entityAssociated/configurableGroup/platformAdmins/allSchoolUsers; `${entity.id}`/`${metadata.x}` params interpolated via `resolveAudienceParams`) → `policyEvaluator.js` (7-step: tenant → channel → kill-switch → entitlement → school config → gate → preferences) → `NotificationDelivery` rows → per-channel Inngest fan-out (`deliverChannelNotification`) → `dispatcher.js` adapters: `channels/inAppAdapter.js` (wraps legacy `notificationService.notifyUser`: NotificationLog + UserNotification + Web Push) and `channels/emailAdapter.js` (only Resend importer).

Invariants/gotchas:
- **Email/phone:** `User` has separate nullable `email` + `phoneNo` columns (legacy free-form `contactDetails` was dropped in migration `20261227190000_split_user_contact_details`); both are null by default, settable via create/update validators + profile forms (self/admin-edited), and CSV imports split the legacy Contact cell into the two fields. Notification email uses `User.email` only (`formatters.resolveRecipientEmail`); null email → delivery `SKIPPED` terminal, in-app still delivered.
- **Idempotency keys:** SHA-256 of `eventType|entityType|entityId|sequence`. Creation events use the new entity id (never `'pending'`); repeatable lifecycle/update events must pass a varying sequence (`Date.now()` or the attendance `date`) or later occurrences are swallowed as `DUPLICATE`.
- **Payload contract:** full event lives in `payload` (`eventId` = idempotency hash, `entity`, `actor` w/o required `name`, `metadata`, `occurredAt`); publisher wraps it as Inngest `event.data`. Consumer treats validation/unknown-type failures as terminal (no retry), provider retryable failures throw *outside* `step.run` so Inngest retries (max 3 DB attempts).
- **Platform events** (`schoolId=null`: SCHOOL_CREATED, BUG_REPORTED) resolve `platformAdmins` (SUPER_ADMIN, `schoolId=null`); `BUG_STATUS_CHANGED` instead targets the reporter with `schoolId` = reporter's school. School lifecycle events (DISABLED/ENABLED/ARCHIVED/RESTORED) carry `schoolId` = affected school and target its `school_admins`; `USER_DELETED` uses `schoolAdminsOrPlatform` (school admins, or platform admins when the deleted target was a SUPER_ADMIN).
- **Deleted-entity events** (`FEE_INVOICE_DELETED`, `FEE_PAYMENT_DELETED`) snapshot `metadata.studentId` (+ invoiceNumber) pre-deletion and resolve `singleUser` from it — entityAssociated lookup would find nothing post-delete. `ATTENDANCE_LOCKED/UNLOCKED/SAVED` target TEACHER/ADMIN; `ATTENDANCE_MARKED` targets section students.
- **Shared in-app log:** engine in-app deliveries pass `entity.eventId` (outbox id) to `notifyUser`; `_logNotification` reuses one `NotificationLog` per event (`targetType='EVENT'`, `targetId=eventId`) with N `UserNotification` rows instead of N log rows. Email HTML escapes all template vars at the `renderEmailMessage` boundary (text/subject stay raw).
- **Webhooks:** `POST /api/webhooks/resend` (raw body, Svix verify, body `{type,data}`) updates delivery state idempotently; `email.sent` never regresses `SENT`.
- **Unwired (follow-up):** import-completion events, `ATTENDANCE_AUTO_SAVED` (cron), scheduled retrospective/reconciliation Inngest workflows, `NotificationConfig` management API/UI.

