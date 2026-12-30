# API Route Matrix and API Security

Use this reference to map every HTTP entry point, middleware gate, validation gap, and API-specific abuse case. Re-derive the route list from current source before relying on a row: `backend/src/routes/*.js`, `backend/src/app.js`, and `backend/src/routes/index.routes.js`.

Baseline: commit `0beff4e` (2026-12-28). There are **26 route files**: `index.routes.js` plus **25 feature routers** mounted under `/api`, and **3 app-level mounts/endpoints** before/around the global limiter (`/api/health`, `/api/webhooks/resend`, `/api/inngest`). Older notes sometimes call this "26 mounted routers"; treat `index.routes.js` as the index, not a 26th feature router.

## Contents

1. [How to re-derive the surface](#1-how-to-re-derive-the-surface)
2. [App-level endpoints and middleware order](#2-app-level-endpoints-and-middleware-order)
3. [Feature router matrix](#3-feature-router-matrix)
4. [Cross-cutting API security checks](#4-cross-cutting-api-security-checks)
5. [Authorization test-matrix design](#5-authorization-test-matrix-design)
6. [Maintaining this matrix](#6-maintaining-this-matrix)

## 1. How to re-derive the surface

1. Read `backend/src/app.js` top to bottom and record the exact order of security headers, `requestContextMiddleware`, CORS, raw webhook route, `express.json`, Inngest mount, rate limiter, `/api/health`, `apiRoutes`, 404, and the global error handler.
2. Read `backend/src/routes/index.routes.js` and list every `router.use` mount; compare count and order.
3. For each file in `backend/src/routes/*.js`, capture:
   - all `router.use(...)` gates in order (auth, validity/active, context, feature, role, limiter);
   - every `router.<method>(path, ...middlewares, handler)`;
   - whether `validate({ query })` is used and whether the controller reads `req.validatedQuery` or raw `req.query`;
   - every `:param` and whether a Zod param validator exists.
4. Diff against the tables below and log added/removed/changed entries as "attack-surface delta" in the report.
5. `node scripts/static-inventory.mjs <repo-root>` gives counts and static hotspots; it does not replace this manual diff.

## 2. App-level endpoints and middleware order

Baseline order in `backend/src/app.js` (verify current file):

| Order | Surface | Stack / body handling | Baseline gates and audit notes |
|---|---|---|---|
| 1 | Global middleware | Security headers -> `requestContextMiddleware` -> CORS (`config/cors.js`) | API responses set `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS only when `NODE_ENV=production`. `trust proxy` is `1`. Verify `X-Request-Id` regex `^[A-Za-z0-9_-]{1,64}$` and CORS origin behavior |
| 2 | `POST /api/webhooks/resend` | `express.raw({ type: '*/*' })` (100kb default), registered **before** `express.json()` and global limiter | Verifies Svix signature via `verifyResendWebhook`; fails closed if `RESEND_WEBHOOK_SECRET` empty; no rate limiter; body parsed with `JSON.parse(payload)`; returns 400 `Invalid webhook` on any failure. Test valid/invalid/missing signature, stale timestamp, replay, missing fields, provider regression rules |
| 3 | Logging + JSON parser | `morgan('dev')`, `express.json({ limit: '1mb' })` | Malformed JSON -> 400. Confirm no route consumes JSON before raw webhook. 1mb cap is not a substitute for endpoint body limits |
| 4 | `USE /api/inngest` | `inngest/express` `serve({ client, functions })`, after JSON, before global limiter | Defaults to cloud mode; fails closed with missing/invalid `INNGEST_SIGNING_KEY`; verify `INNGEST_DEV` is never `true` in staging/prod; no app rate limiter. Test unsigned/invalid signature (should reject) and event payload schema validation |
| 5 | `globalApiLimiter` | `express-rate-limit` 600 requests / 15 min, in-memory `MemoryStore`, `skip` when `NODE_ENV=test` | Process-local; replica bypass and restart reset; spoofable if `trust proxy` mismatches. Check `RateLimit-*` headers |
| 6 | `GET /api/health` | Registered before limiter mount; static JSON `{ status, message }` | Public, no DB probe at baseline. Verify it stays minimal; no version/commit/env leaks unless explicitly intended |
| 7 | `/api/*` feature routers | `app.use('/api', globalApiLimiter, apiRoutes)` | See matrix below |
| 8 | 404 handler | JSON 404 | Confirm unknown methods/paths do not reveal route existence beyond a normal 404 |
| 9 | Global error handler | Logs full error server-side; `cleanupUploadedFiles(req)` fire-and-forget; CORS 403; malformed JSON 400; Multer errors 400; `AppError` safe JSON; Zod 400 with `errors`; Prisma P2002/P2003/P2025 mappings; 4xx pass-through; unknown 500 masked + `reportError` | Verify no raw stack/SQL/Prisma messages reach clients. Direct `res.status(...).json({ error: err.message })` handlers bypass cleanup, reportError, and masking |

## 3. Feature router matrix

Legend: `base` = `authMiddleware` + `schoolValidityMiddleware`. `ctx` = `requireSchoolContext`. `feature(X)` = `requireFeature(X)`. Roles are exact unless noted. "All auth school roles" means any authenticated active user attached to a school, including `STUDENT` unless the handler further restricts self-scope.

### 3.1 Entry, identity, tenant lifecycle, notifications, search, billing

| Mount / file | Gate stack | Endpoints (baseline) | Validation, tenant rules, and audit focus |
|---|---|---|---|
| `/api/auth` — `auth.routes.js` | Public except `GET /me` (`authMiddleware`); route limiters on login, refresh, forgot, token validate/submit | `POST /login`; `POST /refresh`; `POST /logout`; `GET /me`; `POST /forgot-password`; `GET /reset-password/validate`; `POST /reset-password`; `GET /verify-email/validate`; `POST /verify-email`; `GET /revoke-email-change/validate`; `POST /revoke-email-change` | `loginLimiter` 10/15m and `refreshLimiter` 30/15m reportedly do **not** skip tests; forgot/reset/email limiters do skip `NODE_ENV=test`. `/logout` has no auth, no Zod, no dedicated limiter. GET token endpoints use `validate({ query })`. Audit enumeration, token entropy/revocation, replay, user/school status gates, and rate-limit scope |
| `/api/schools` — `school.routes.js` | `authMiddleware`; `/settings` adds `schoolValidityMiddleware` + `ADMIN`; all other routes `SUPER_ADMIN` | `GET /settings`, `PUT /settings` (`uploadImage.single('logo')`); `GET /`; `GET /:id`; `POST /`; `PUT /:id`; `DELETE /:id`; `PATCH /:id/disable`, `/enable`, `/archive`, `/restore` | `GET /` uses `paginatedSearchQuerySchema`; `includeArchived` handling must be validated. No `:id` UUID param Zod on multiple routes. `POST /` drops `adminEmail`, `validUntil` unvalidated at baseline. `PUT /settings` accepts unvalidated `upiId` string. `DELETE /:id` cascade and feature-cache invalidation must be checked |
| `/api/users` — `user.routes.js` | `base`; self-service `/me/*` available to any authenticated user; management routes `ADMIN` or `SUPER_ADMIN`; `GET /` roles `ADMIN`, `ACCOUNTS`, `TEACHER`, `SUPER_ADMIN` | `POST /me/email/start`, `/verify-old-otp`, `/verify-new-otp`, `/resend-otp`, `/send-verification`; `POST /me/password-reset`; `GET /`; `GET /:userId`; `POST /`; `PUT /:userId` (`uploadImage.single('profilePic')`); `POST /:userId/reset-password`; `PATCH /:userId/disable`, `/enable`, `/archive`, `/restore`; `DELETE /:userId` | `POST /` has `enforceUserQuota`; role changes/restores need `assertUserQuotaInTx`. No UUID param validator on `:userId`. `GET /` accepts raw `role`/`schoolId`/`includeArchived` and leaks `email`/`phoneNo` to `TEACHER`/`ACCOUNTS` at baseline. Weak default password path on create. `PUT` handles `profileData` JSON, `transferPrimary` race, and lacks old-email OTP for admin email changes |
| `/api/bugs` — `bug.routes.js` | `base`; then `SUPER_ADMIN` for `GET /` and `PATCH /:id/status` (POST is any auth school user) | `POST /` (`uploadImage.array('screenshots', 3)`); `GET /`; `PATCH /:id/status` | No route limiter, no max text length; `bugQuerySchema` accepts invalid `'RESOLVED'`; no `:id` UUID Zod. Check audience of `BUG_REPORTED`/`BUG_STATUS_CHANGED` and screenshot URLs |
| `/api/search` — `search.routes.js` | `base` | `GET /` | No Zod, min 3 chars, no max length, no route limiter; stores raw `query` in `SearchLog`; loads full `User` rows (including `passwordHash` in memory) before formatting. Test cross-school search for names, ERP IDs, invoice numbers, notices, assignments; role scoping within school |
| `/api/push` — `pushNotification.routes.js` | `base` | `POST /subscribe`; `POST /status`; `POST /unsubscribe` | Zod body schemas on all three; no limiter; `subscribe` has `403` ownership/existence oracle; SSRF allowlist/DNS checks are incomplete at baseline; `/device-tokens` is **not mounted** (BCR-001) |
| `/api/notifications` — `notification.routes.js` | `base` | `GET /` (paginated); `PUT /read` | `PUT /read` has **no Zod** on `req.body.ids` (no UUID/array-size cap). Confirm every read/update is `userId = req.user.userId` scoped; test School B notification IDs |
| `/api/billing` — `billing.routes.js` | `authMiddleware` + `schoolActiveMiddleware` (intentionally usable by expired `ADMIN` for renewal) | `GET /orders` (`SUPER_ADMIN`); `GET /orders/school/:schoolId` (`SUPER_ADMIN`/`ADMIN`); `POST /orders` (`SUPER_ADMIN`/`ADMIN`); `POST /orders/:id/cancel` (`SUPER_ADMIN`/`ADMIN`); `POST /orders/:id/simulate` (`SUPER_ADMIN`, body validated) | No `:schoolId`/`:id` UUID Zod at baseline; `ADMIN` must be limited to own school; no idempotency on `POST /orders`; orphaned `CREATED` order when `DummyProvider` throws in production; simulate blocked in `NODE_ENV=production`; no billing webhook endpoint |

### 3.2 Academic operations

| Mount / file | Gate stack | Endpoints (baseline) | Validation, tenant rules, and audit focus |
|---|---|---|---|
| `/api/classes` — `class.routes.js` | `base`, `ctx`; reads `ADMIN`, `TEACHER`, `ACCOUNTS`; writes `ADMIN` | `GET /`; `GET /sections/:sectionId/students`; `GET /:classId/students`; `POST /`; `POST /:classId/sections`; `PUT /:classId`; `PUT /sections/:sectionId`; `DELETE /sections/:sectionId` | No feature gate. Roster reads validated with pagination schema but unpaginated fallback exists; any `TEACHER` can read any section/class roster at baseline. No `isArchived: false` check on section update; `DELETE /sections/:sectionId` hard deletes. Check class/section `schoolId` scoping through `Class` |
| `/api/attendance` — `attendance.routes.js` | `base`, `ctx`, `feature(attendance)`; GET `ADMIN`/`TEACHER`/`STUDENT`; writes `ADMIN`/`TEACHER` | `GET /`; `POST /`; `PUT /lock`; `PUT /unlock`; `PUT /save` | GET reads raw `sectionId`/`date`/`studentId` from `req.query`; any `TEACHER`; unpaginated fallback. `TEACHER` can unlock and unlock allows `isSaved: true`; `unlock` emits `ATTENDANCE_LOCKED` at baseline; `save` skips lock requirement; no duplicate `studentId` check; future/pre-admission dates; non-working-day guards. Verify past-year `TeacherAssignment` behavior |
| `/api/timetable` — `timetable.routes.js` | `base`, `ctx`, `feature(timetable)`; reads all auth school roles; writes `ADMIN` | `GET /subjects`, `POST /subjects`, `DELETE /subjects/:id`; `GET /periods`, `POST /periods`, `PUT /periods/:id`, `DELETE /periods/:id`; `GET /`; `POST /`; `PUT /:id`; `DELETE /:id` | Five-FK `TimeTableEntry` checks omit `isArchived`/`isActive`; `Period` lacks `HH:MM` and `start < end` Zod; duplicate teacher/slot returns 409 via DB; `Subject` soft delete vs `Period`/timetable hard delete. Test every single-FK cross-school substitution |
| `/api/assignments` — `assignment.routes.js` | `base`, `ctx`, `feature(assignments)`; GET list all auth school roles; submissions list `TEACHER`/`ADMIN`; create `TEACHER`/`ADMIN`; submit `STUDENT` | `GET /`; `GET /:assignmentId/submissions`; `POST /` (`uploadDocument.single('file')`, 10MB); `POST /:assignmentId/submit` (`uploadDocument.single('file')`) | GET list reads raw `sectionId`; any `TEACHER`; unpaginated. Any `TEACHER` can list submissions for any assignment, including archived. Create lacks due-date validation and is allowed for any `TEACHER`. Submit allows `http:` URLs via `isSafeHttpUrl`, does not enforce `dueDate`, no resubmission route. Student must be self + same school + assignment visible to their section |
| `/api/notices` — `notice.routes.js` | `base`, `ctx`, `feature(notices)`; GET all auth school roles; writes `ADMIN`/`TEACHER` | `GET /`; `POST /`; `PUT /:id`; `DELETE /:id` | GET uses pagination schema with unpaginated fallback. `targetRoles` allows `SUPER_ADMIN`; `TEACHER` can target `ADMIN`/`ACCOUNTS` at baseline; empty vs explicit array normalization; `PUT` has no `isArchived: false` check; hard delete; author-or-`ADMIN` edit/delete rule. Notices are a core feature |
| `/api/academic-calendar` — `academicCalendar.routes.js` | `base`, `ctx`, `feature(academic_calendar)`; reads all auth school roles; writes `ADMIN` | `GET /status`; `GET /today`; `GET /`; `POST /`; `PUT /:id`; `DELETE /:id` | GET list has no query Zod and misses overlapping-range checks; POST overlap check not transactional; PUT `updateOverrideSchema` skips `superRefine` when only one of start/end is sent; DELETE lacks UUID Zod. Test date containment vs overlap, UTC/IST "today", non-working-day effects |
| `/api/dashboard` — `dashboard.routes.js` | `base`, `ctx`; `/accounts` adds `ACCOUNTS` + `feature(fees)`; `/activities` `ADMIN`/`ACCOUNTS` | `GET /stats`; `GET /accounts`; `GET /activities` | `/stats` local-TZ bug, counts archived classes, uses `PRESENT+LEAVE`; `/accounts` local-TZ CTEs; `/activities` validates `paginationQuerySchema` but caps in-memory slice so total is inaccurate past cap. Test roles and tenant scope |

### 3.3 Finance, import, reports

| Mount / file | Gate stack | Endpoints (baseline) | Validation, tenant rules, and audit focus |
|---|---|---|---|
| `/api/fees` — `fee.routes.js` | `base`, `ctx`, `feature(fees)`; read endpoints `ADMIN`/`ACCOUNTS`/`STUDENT`; invoice/payment mutations `ADMIN`/`ACCOUNTS`; UPI pending `ADMIN`/`ACCOUNTS`; UPI uri/submit `STUDENT`/`ADMIN`/`ACCOUNTS`; UPI verify `ADMIN`/`ACCOUNTS` | `GET /summary`; `GET /history`; `GET /invoices/:id`; `GET /payments/:id`; `POST /invoice`; `PUT /invoice/:id`; `DELETE /invoice/:id`; `POST /payment`; `PUT /payment/:id`; `DELETE /payment/:id`; `GET /upi/pending`; `GET /upi/:invoiceId/uri`; `POST /upi/:invoiceId/submit` (`uploadImage.single('screenshot')`); `POST /upi/:paymentId/verify` | Summary/history unpaginated; summary includes archived students; GET invoice/payment over-fetch `school`, `settings`, student `email`/`phoneNo`; hard invoice delete orphans screenshots; `recordPayment` ignores pending UPI totals; payment edits allowed on `REJECTED`/`SUCCESS`; `deletePayment` lacks `$transaction`/`lockInvoiceForUpdate`; UPI `tr=TXN${Date.now()}` non-persistent/collision-prone; mixed-case UTR index gap; self-verification blocked; reject omits reviewer; no UUID param Zod. Student must only see own invoices/payments |
| `/api/import` — `import.routes.js` | `base`, `ctx`, `feature(bulk_import)`, `ADMIN` for entire router | `GET /template/:type`; `POST /students`; `POST /teachers`; `POST /fees/upload`; `POST /fees/:jobId/validate`, `/match`, `/reconcile-matching`, `/resolve`; `GET /fees/:jobId/ambiguous-rows`; `POST /fees/:jobId/preview`, `/confirm` | Multer memory 5MB; extension-only filter `.xlsx`/`.csv`; no MIME check and no `files: 1`; student/teacher creation uses shared default password and omits archived-class filter; fee jobs store raw PII in JSONB; malformed numeric parsing and archived/inactive student matching; O(N^2) loops; local-TZ `dueDate`; failed-job cleanup absent; `resolveAmbiguitySchema` only body validation. Test `jobId` cross-school and `resolvedStudentId` cross-school injection |
| `/api/reports` — `reports.routes.js` | `base`, `ctx`, `feature(reports)`; attendance reports `ADMIN`; fee reports `ADMIN`/`ACCOUNTS` | `GET /attendance/summary`; `GET /attendance/ranking`; `GET /attendance/low-attendance`; `GET /attendance/chronic-absentees`; `GET /attendance/comparative`; `GET /fees/collection-summary`; `GET /fees/payment-methods`; `GET /fees/defaulters` | Summary/collection/payment-methods have no query Zod; raw `req.query` merge; ranking/low-attendance/defaulters use `reportPaginationQuerySchema`; chronic/comparative lack schemas; comparative returns 501, chronic is stub; missing `isActive`/`isArchived` filters on ranking/low-attendance; ReportDTO converts paise->INR, drops `studentErpId` on defaulters. Test School B `classId`/`sectionId` query params and TZ/leap-day windows |

### 3.4 Platform feature, subscription, and pricing administration

| Mount / file | Gate stack | Endpoints (baseline) | Validation, tenant rules, and audit focus |
|---|---|---|---|
| `/api/plans` — `plans.routes.js` | `authMiddleware`, `SUPER_ADMIN` | `GET /`; `POST /`; `PUT /:id`; `DELETE /:id`; `POST /:id/pricing`; `PUT /:id/pricing/:pricingId`; `DELETE /:id/pricing/:pricingId` | Body validation only; no `:id`/`:pricingId` UUID Zod. Pricing create/update/delete reportedly skip `invalidateAllFeatureContexts` (stale feature context). Tests for `Float` price precision and plan deletion dependencies |
| `/api/features` — `features.routes.js` | `authMiddleware`, `SUPER_ADMIN` | `GET /`; `POST /`; `PUT /:id`; `DELETE /:id` | Body validation only; no `:id` UUID Zod. Verify core feature cannot be disabled/deleted in ways that break guarantees; feature cache invalidation |
| `/api/plan-features` — `planFeatures.routes.js` | `authMiddleware`, `SUPER_ADMIN` | `GET /:planId`; `POST /`; `PUT /:id`; `DELETE /:id` | No `:planId`/`:id` UUID Zod. `updatePlanFeature` reportedly wipes `limitValue` to `null` when omitted; verify and flag data loss |
| `/api/diagnostics` — `diagnostics.routes.js` | `authMiddleware`, `SUPER_ADMIN` | `GET /features/:schoolId` | No Zod on `:schoolId`; reads feature context for arbitrary school. Check no PII leakage and cache behavior |
| `/api/subscriptions/schools` — `schoolSubscription.routes.js` | `authMiddleware`, `SUPER_ADMIN` | `GET /:schoolId`; `POST /:schoolId/assign`; `POST /:schoolId/suspend`; `POST /:schoolId/reactivate`; `POST /:schoolId/cancel`; `POST /:schoolId/extend` | **Zero Zod validators at baseline.** Non-transactional suspend/reactivate/cancel/extend; `assignPlan` does not verify school exists (FK -> 500); `extend` allows past expiry; no `:schoolId` UUID check; lifecycle notifications/cache invalidation |
| `/api/subscriptions/overrides` — `schoolOverride.routes.js` | `authMiddleware`, `SUPER_ADMIN` | `GET /:schoolId`; `POST /:schoolId`; `PUT /:id/archive` | Body schema on create only; no UUID params; create does not verify school existence (FK -> 500); check `limitUnit` mismatch with evaluator and cache invalidation |
| `/api/subscriptions/global-flags` — `globalFlag.routes.js` | `authMiddleware`, `SUPER_ADMIN` | `GET /`; `POST /`; `PUT /:id/archive` | **Zero Zod validators at baseline**; no `:id` UUID. Core-feature protection and cache invalidation after flag changes; archive-only semantics |

## 4. Cross-cutting API security checks

### 4.1 Express 5 query validation and param UUIDs

For every route using `validate({ query: schema })`:

- Inspect the controller/service for `req.query` reads. Under Express 5, `req.query` is immutable and can be an array/object for duplicate keys; validated and coerced values live on `req.validatedQuery`.
- Test duplicate keys (`?role=ADMIN&role=TEACHER`, `?q=a&q=b`), array syntax (`?role[]=ADMIN`, `?sectionId[$ne]=x`), and unknown parameters (`?schoolId=SCHOOL_B&includeArchived=true`).
- Confirm defaults/coercions from Zod are what the service actually uses (e.g., pagination `page`, `limit`).

For path params missing Zod UUID validation at baseline (re-verify list from current routes): `/api/schools/:id`, `/api/users/:userId`, many `/api/fees/:id`, `/api/notices/:id`, `/api/academic-calendar/:id`, `/api/assignments/:assignmentId`, `/api/timetable/:id` and sub-IDs, `/api/import/fees/:jobId`, `/api/bugs/:id`, `/api/plans/:id` and pricing IDs, `/api/features/:id`, `/api/plan-features/:planId` and `:id`, `/api/diagnostics/features/:schoolId`, `/api/subscriptions/schools/:schoolId`, `/api/subscriptions/overrides/:schoolId` and `:id`, `/api/subscriptions/global-flags/:id`, `/api/billing/orders/:id` and `/orders/school/:schoolId`. Send malformed non-UUID values and assert clean 400 with no Prisma detail and no `reportError` noise (or explicitly document current behavior).

### 4.2 Injection and raw SQL

Baseline expectation is **0 SQL injection**, but verify every raw call each audit:

- List all `$queryRaw`, `$queryRawUnsafe`, `$executeRaw`, `$executeRawUnsafe` sites. Baseline reported 5 `$queryRawUnsafe` sites: `backend/src/notifications/outbox/repository.js`, `backend/src/repositories/AttendanceReportRepository.js`, `backend/src/repositories/FeeReportRepository.js`, `backend/src/repositories/FeeSummaryRepository.js`, `backend/src/repositories/TransactionHistoryRepository.js` (paths may differ; locate with ripgrep).
- For each: prove user input is either a bound parameter (`$1`, `Prisma.sql`) or interpolated only from an explicit allowlist (`sortBy`, `order`, report interval). Flag any string concatenation of request data, even if "escaped".
- Sweep for `eval`, `new Function`, `child_process`, dynamic `import()` from user input, `...req.body`/`...req.query` mass assignment into Prisma `data`, prototype pollution keys, template injection, and catastrophic regex (ReDoS) on user-controlled input.
- Test search strings containing `'`, `"`, `%`, `_`, `\`, `;`, `--`, and null bytes; they should be parameterized or rejected, not alter queries.

### 4.3 SSRF and outbound requests

- **Web Push subscribe** is the main user-controlled URL sink. Test URL validation with expanded IPv6 (`0:0:0:0:0:ffff:127.0.0.1`, `0:0:0:0:0:0:0:1`), NAT64 (`64:ff9b::`), 6to4 (`2002::`), Teredo (`2001::`), trailing-dot `localhost.`, decimal/octal IPv4 forms, credentialed URLs, non-443 ports, private/link-local/cloud-metadata addresses, and redirects. Confirm no DNS-rebinding TOCTOU between subscribe-time resolution and send-time delivery (re-resolve and pin/validate at send time).
- Confirm other outbound calls use only environment-configured URLs: `errorReportingService.js` -> `ERROR_REPORTING_WEBHOOK_URL`; `cron.js` `pingServer` -> `API_URL`; Resend/Inngest/Cloudinary SDK endpoints from config. No user-supplied webhook/callback URLs should exist unless explicitly allowlisted.
- Verify `403` ownership/existence responses on `/api/push/subscribe` do not become a cross-user subscription oracle; use synthetic second user endpoints to test.

### 4.4 Error handling and information leakage

Direct error responses bypass the global handler. Baseline reported sites include `billing.controller.js`, controllers for plans/features/planFeatures/diagnostics/schoolSubscription/schoolOverride/globalFlag, and `refreshToken` returning `res.status(...).json({ error: error.message })`. For each:

- Trigger controlled 4xx/5xx (bad UUID, FK violation, unique conflict, malformed JSON, oversized body) and inspect status/body for Prisma messages, SQL, stack traces, file paths, or internal codes.
- Confirm Cloudinary uploads are cleaned up on validation/DB failure (direct responses skip `cleanupUploadedFiles`).
- Check `X-Request-Id` handling, CORS error body, 404 consistency, and whether `morgan`/console logs accidentally include tokens, OTPs, passwords, or full bodies (logs are server-side PII too).

### 4.5 CORS, headers, and rate limits

- CORS: `PROD_ORIGINS` must exactly match deployed web origins; dev origins must never be allowed when `NODE_ENV=production`; wildcard/reflection forbidden with `credentials: true`; absent `Origin` allowed for mobile/server clients. Test evil origin -> 403, allowed origin -> echoed, absent origin -> no CORS headers but route works.
- Rate limiter inventory at baseline (re-check current definitions):
  - Present: global 600/15m on `/api` (except health/webhook/Inngest), login 10/15m, refresh 30/15m, forgot/reset/email limiters, password reset trigger limiter, email OTP request/verify limiters.
  - Missing at baseline: `/api/webhooks/resend`, `/api/inngest`, `/api/auth/logout`, `/api/search`, `/api/bugs` (POST), `/api/push/subscribe`, `/api/push/status`, `/api/push/unsubscribe`, many authenticated read endpoints rely only on global limiter.
  - `skip: NODE_ENV === 'test'` differs by limiter; tests that expect 429 must not run under skipped limiters. All stores are in-memory; verify multi-replica implications.
- Test `trust proxy` with forged `X-Forwarded-For` only in local/staging with explicit approval; confirm rate-key behavior matches hosting chain.

## 5. Authorization test-matrix design

For each router and endpoint, generate rows for these caller states and assert both status and data scope:

| Caller state | Purpose |
|---|---|
| Unauthenticated / expired / malformed token | Verify 401 and no data leakage |
| Each of 5 roles in **same school** | Verify least privilege and self-scope (especially `STUDENT`, `TEACHER`, `ACCOUNTS`) |
| Non-primary vs primary `ADMIN` | Primary governance boundaries |
| Each role in **School B** using School A resource IDs | Cross-tenant isolation; must be 403/404 without existence leaks |
| `SUPER_ADMIN` with `schoolId=null` | On `ctx` routers expect `400 SCHOOL_CONTEXT_REQUIRED`; check platform routes still work |
| Expired `ADMIN` vs expired non-admin | `403 SCHOOL_EXPIRED_ADMIN` vs `401 SCHOOL_EXPIRED`; billing exception for `ADMIN` |
| Archived/inactive/disabled school or user | 401/403 codes and no access |
| Feature disabled / plan lacks feature | `403` fail-closed even if UI still shows link |
| Archived/inactive parent resource, past-year assignment | Deny or explicitly define expected behavior |

Record results in `assets/two-tenant-api-matrix.csv` and include the exact method/path, caller role/school tag, target tag, status, response key/count summary, and DB delta. A `200` with an empty list is not equivalent to `403`/`404`: note whether existence or aggregate information leaked.

## 6. Maintaining this matrix

When adding or changing a route: update the relevant table row, verify gate ordering in source, add the endpoint to the authorization matrix, note body/query/param Zod coverage, and check whether a dedicated limiter is needed. When adding middleware at app level, update §2 and the trust-boundary diagram in the architecture reference. If a baseline weakness (for example direct error responses, missing UUID params, or `/logout` limiter) is fixed, mark it in the registry, remove it from the "baseline" wording here, and add a regression test reference.
