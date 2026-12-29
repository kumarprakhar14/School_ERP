# Verify-First Baseline Risk Backlog (SC-BASE-001..047)

Baseline: commit `0beff4e` (merge of PR #47), 2026-12-28. These 47 items were derived from static source inspection during skill authoring; **no live server, database, or test run was executed**. They are **hypotheses**, not confirmed vulnerabilities. Line numbers reference the baseline tree and will drift.

## How to use this backlog (mandatory verify-first protocol)

1. Confirm current HEAD: `git rev-parse --short HEAD`, `git status -sb`, and diff since `0beff4e` for each affected path (`git log --oneline 0beff4e..HEAD -- <path>`).
2. For each item in scope, re-read the cited source/migration and run the minimal controlled check listed under **Re-verify** (static grep for trivial items is acceptable only when the code path is unambiguous; runtime/dynamic items require local or isolated staging evidence).
3. Record the outcome in the registry (`security/vulnerability-registry.json` per `assets/vulnerability-registry.schema.json`):
   - still reproducible -> `OPEN` with new evidence and current file/line;
   - fixed -> `VERIFIED_FIXED` with `retestCommit`, `regressionTestPath`, and `environmentVerified`;
   - was mitigated / never real -> `FALSE_POSITIVE` with the mitigating control cited;
   - fixed then regressed -> `REOPENED`.
4. **Never copy a baseline item into a report as a finding without fresh evidence.** A finding's status must be `Verified` (reproduced) or explicitly `Potential (Needs Live Check)` with the missing evidence named.
5. Severity shown is the baseline provisional rating using the rubric in `reporting-and-registry-templates.md`; recompute CVSS and apply the SchoolChakra business-impact modifier from actual reproduction.

## Quick index

| ID | Provisional | Title |
|---|---|---|
| SC-BASE-001 | High (unverified) | `frontend/.env` tracked in git; contents uninspected |
| SC-BASE-002 | High | Four missing PostgreSQL FKs on school-finance/import tables |
| SC-BASE-003 | High | `deletePayment` lacks `$transaction` and `lockInvoiceForUpdate` |
| SC-BASE-004 | High | `recordPayment` may ignore pending UPI payment totals |
| SC-BASE-005 | High | Case-sensitive UTR unique index vs case-insensitive app check |
| SC-BASE-006 | High | `TEACHER` horizontal over-access across sections and years |
| SC-BASE-007 | High | `TEACHER` can unlock finalized attendance; unlock emits `ATTENDANCE_LOCKED` |
| SC-BASE-008 | High | Hardcoded weak default passwords and unguarded destructive seeds |
| SC-BASE-009 | High | ExcelJS zip-bomb load and fee import numeric/active-student validation gaps |
| SC-BASE-010 | High | Mobile release cleartext HTTP API fallback |
| SC-BASE-011 | High | Mobile unvalidated deep-link / redirect handling |
| SC-BASE-012 | High | Web Push SSRF: DNS-rebinding TOCTOU and IPv6 bypass gaps |
| SC-BASE-013 | High | Public Cloudinary URLs for UPI screenshots and student homework |
| SC-BASE-014 | High | Forgot-password enumeration and reset usability-gate gaps |
| SC-BASE-015 | High | Email change: HMAC key reuse, OTP attempt race, revoke and uniqueness gaps |
| SC-BASE-016 | High | JWT/session: 24h access tokens, optional `pwSig`, no alg pin, in-memory revocations |
| SC-BASE-017 | High | `transferPrimary` race can create two primary admins |
| SC-BASE-018 | Medium | Missing web security headers (incl. Referrer-Policy with query tokens) |
| SC-BASE-019 | Medium | Service worker `notificationclick` unvalidated URL |
| SC-BASE-020 | Medium | Raw `href={p.screenshotUrl}` in PaymentVerification |
| SC-BASE-021 | Medium | Web logout vs in-flight refresh race; JWT in localStorage |
| SC-BASE-022 | Medium | Blank optional email/phone rejected by Zod from five web callers |
| SC-BASE-023 | Medium | Web login lacks `schoolId`; unguarded `sessionStorage.removeItem` |
| SC-BASE-024 | Medium | `Settings.jsx` blank overwrite after failed initial fetch |
| SC-BASE-025 | Medium | `Fees.jsx` 20-request fan-out, stale closure, swallowed errors |
| SC-BASE-026 | Medium | `schoolSubscription` and `globalFlag` routes have zero Zod validation |
| SC-BASE-027 | Medium | `updatePlanFeature` wipes `limitValue` when omitted |
| SC-BASE-028 | Medium | Orphaned `CREATED` billing order in prod; `Float` vs `Decimal` money |
| SC-BASE-029 | Medium | Resend webhook can regress `FAILED`/`SUPPRESSED` to `SENDING` |
| SC-BASE-030 | Medium | Outbox publisher crash gap leaves `FAILED` rows stuck |
| SC-BASE-031 | Medium | `policyEvaluator` WhatsApp date, module-load kill-switch, `event.gate` trust |
| SC-BASE-032 | Medium | Local-TZ vs UTC drift and `PRESENT` vs `PRESENT+LEAVE` metric mismatch |
| SC-BASE-033 | Medium | Academic calendar partial-PUT bypass, overlap race, containment bug |
| SC-BASE-034 | Medium | Error reporting redaction gaps (`p256dh`, `auth`, `erpId`, free-text OTPs) |
| SC-BASE-035 | Medium | Indefinite PII retention in `ImportJob` and `SearchLog` |
| SC-BASE-036 | Medium | `TEACHER`/`ACCOUNTS` receive `ADMIN` email/phone in `GET /api/users` |
| SC-BASE-037 | Medium | Mobile missing `admin/_layout.tsx`, unvalidated `Linking.openURL`, manifest hardening |
| SC-BASE-038 | Medium | `FeeImportStatus` type drift and `bugQuerySchema` `'RESOLVED'` bug |
| SC-BASE-039 | Medium | Zero frontend tests; 29/30 backend tests mock Prisma |
| SC-BASE-040 | Low | `POST /api/schools` drops `adminEmail`; UI silently skips admin |
| SC-BASE-041 | Low | `SuperAdminDashboard` reads nonexistent `school.plan?.name` |
| SC-BASE-042 | Low | `PushNotification.jsx` `window.open` lacks `noopener,noreferrer` |
| SC-BASE-043 | Low | Invoice/receipt "Scan to Verify Authenticity" QR misleading |
| SC-BASE-044 | Low | `USER_DELETED` email copy tells admins "Your account has been deleted" |
| SC-BASE-045 | Low | `tokens.css` external `transparenttextures.com` asset |
| SC-BASE-046 | Low | Dead legacy code and unmounted endpoints/BCR-001 wrappers |
| SC-BASE-047 | Low | Error-handling bypasses, missing `:id` UUID validators, documentation drift |

---

## Critical / High candidates (SC-BASE-001..017)

### SC-BASE-001 — `frontend/.env` tracked in git
- **Baseline:** `git ls-files frontend/.env` returns the file; contents intentionally never read. `.gitignore` lists `.env`, `.env.local`, `.env.*.local` (not a blanket `.env.*`).
- **Why it matters:** tracked env files persist in history; `VITE_*` values are public build config, but unrelated secrets or private configuration would be exposed.
- **Re-verify:** run `git ls-files frontend/.env` and `git log --oneline -- frontend/.env` (metadata only). Have the owner inspect contents and git history, then confirm whether only public `VITE_*` variables are present and whether Cloudflare Pages env overrides. Inspect actual build artifact for embedded values. **Never print or paste contents.**
- **Closure criteria:** file untracked and history reviewed/rotated if needed, or owner confirms contents are exclusively public and risk accepted in writing.

### SC-BASE-002 — Four missing PostgreSQL FKs in `0_init`
- **Baseline:** `schema.prisma` declares relations, but `backend/prisma/migrations/0_init/migration.sql` reportedly lacks FK constraints for `FeeStructure.schoolId`, `FeeInvoice.schoolId`, `Payment.schoolId`, `ImportJob.schoolId` -> `School(id)`. Related non-FK columns: `NotificationDeliveryAttempt.deliveryId`, `NotificationDelivery.recipientUserId`, `Assignment.createdBy`, `Attendance.createdBy`, `SearchLog.schoolId`, `PushSubscription.schoolId`, `NotificationLog.schoolId`, `NotificationOutbox.schoolId`, `ProductionError.{schoolId,userId,resolvedById}`.
- **Re-verify:** on a fresh local DB run `prisma migrate deploy`, then run the `pg_constraint` and orphan SELECTs in `database-and-tenancy.md` §2.2. On staging/production use read-only catalog queries only with approval. Check whether a later migration added these FKs.
- **Closure criteria:** constraints present in deployed DB and migration history (or tracked migration added); zero orphan/mismatch rows; regression test asserts catalog constraints.

### SC-BASE-003 — `deletePayment` unlocked and non-transactional
- **Baseline:** `backend/src/controllers/feeController.js` ~575-590 reportedly deletes a payment without `$transaction`/`lockInvoiceForUpdate`, allowing concurrent payment writes to leave invoice paid/remaining totals inconsistent.
- **Re-verify:** read `deletePayment`; run the concurrent delete + recordPayment/verifyPayment scenario in `business-logic-and-finance.md` §2.3 against a disposable local DB; compare invoice totals to sum of payments and inspect logs. Also check `PUT /payment/:id` and `PUT/DELETE /invoice/:id`.
- **Closure criteria:** delete and all total-changing paths run inside `$transaction` with `lockInvoiceForUpdate(tx, invoiceId, schoolId)`, concurrency test proves invariant.

### SC-BASE-004 — `recordPayment` ignores `PENDING_VERIFICATION` UPI totals
- **Baseline:** `feeController.js` ~104-117 reportedly computes remaining due only from completed payments, so an invoice with a pending UPI proof can also accept a manual payment for the same balance.
- **Re-verify:** read `recordPayment`; execute the double-collection scenario in `business-logic-and-finance.md` §2.4 (pending UPI proof + manual payment + later verification). Observe invoice fields and payment statuses.
- **Closure criteria:** pending payments are counted/reserved or cancelled on alternate payment; test proves no over-collection.

### SC-BASE-005 — Case-sensitive UTR unique index vs case-insensitive app check
- **Baseline:** migration `20261217183000_payment_active_utr_unique` creates `UNIQUE ("schoolId","utr") WHERE "utr" IS NOT NULL AND "status" <> 'REJECTED'`; application duplicate check reportedly uses case-insensitive mode. Mixed-case UTRs can both persist.
- **Re-verify:** confirm `pg_indexes.indexdef`; submit `utr0001` and `UTR0001` for same school (sequentially and 5-way concurrent) on local DB; inspect resulting `Payment` rows and invoice totals. Also test REJECTED/NULL/whitespace reuse.
- **Closure criteria:** normalized/LOWER partial unique index exists in migration + live DB and app handles 23505 as clean conflict; regression test covers casing.

### SC-BASE-006 — `TEACHER` horizontal over-access
- **Baseline:** `verifyTeacherSectionAccess` usage reportedly missing or insufficient on: rosters (`GET /api/classes/sections/:sectionId/students`, `GET /api/classes/:classId/students`), attendance GET/mark (`GET/POST/PUT /api/attendance`, `save`), assignment list/create (`GET/POST /api/assignments`), submissions (`GET /api/assignments/:assignmentId/submissions`), and past-year `TeacherAssignment` (no `academicYear.isCurrent` check).
- **Re-verify:** read masters/controllers; provision Teacher A assigned only Section A1 current year and Teacher C past-year-only in local DB; execute calls against Section A2 and Teacher B's assignments as listed in `auth-rbac-and-privacy.md` §7.2. Record status and returned row counts.
- **Closure criteria:** all listed endpoints enforce current-year `TeacherAssignment` for section and ownership for submissions/assignments; tests per endpoint.

### SC-BASE-007 — Teacher unlock and wrong attendance event
- **Baseline:** `PUT /api/attendance/unlock` reportedly allows `TEACHER`; allows unlocking when `{ isLocked: false, isSaved: true }`; `attendanceController.js` ~245-251 emits `ATTENDANCE_LOCKED` on unlock.
- **Re-verify:** inspect `attendance.routes.js` and `attendanceController.js`; as synthetic TEACHER attempt unlock on locked attendance; as ADMIN unlock saved-unlocked and inspect outbox/event rows for event key. Confirm whether `PUT /save` skips lock requirement.
- **Closure criteria:** unlock restricted to ADMIN (or intended role), state machine rejects invalid transitions, emits `ATTENDANCE_UNLOCKED`; tests cover role/state/event.

### SC-BASE-008 — Shared default passwords and unguarded destructive seeds
- **Baseline:** `userController.js` ~97, `importService.js` ~92 & ~220 reportedly assign a shared hardcoded weak default password; `backend/prisma/seed.js` ~36 and `seedDemoSchool.js` ~19 contain hardcoded defaults; both seeds wipe many tables with **no `NODE_ENV` guard**. Never print literal passwords.
- **Re-verify:** read code constants (do not quote values); test creating two synthetic users via `POST /api/users` and via student/teacher import (mocked Cloudinary if needed) and confirm both authenticate with the same default and whether forced change exists; inspect seed scripts for env guards/confirmation prompts.
- **Closure criteria:** unique random onboarding credential per user or self-set password via verified email/reset; forced rotation if defaults remain; seeds refuse non-local env and require explicit confirmation; tests/guard documented.

### SC-BASE-009 — ExcelJS zip-bomb risk and fee import validation gaps
- **Baseline:** `spreadsheetParser.js` reportedly loads full workbook (`workbook.xlsx.load(buffer)`) before enforcing `MAX_SPREADSHEET_ROWS = 5000` (exceljs `^4.4.0`); `feeImportService.js` reportedly misses INT4 max/`Infinity`/`amountPaid <= totalFee`/parsing-trailing-junk checks, matches archived/inactive students, uses local-TZ `new Date(year, month-1, 10)` dueDate (~487), O(N²) loops inside 300s tx. Multer memory 5MB extension-only, no MIME check, no `files: 1`; `uploadStudents`/`uploadTeachers` reportedly omit `fileName`.
- **Re-verify:** inspect parser/service and routes; with **small synthetic** CSV/XLSX (never large bombs), exercise each malformed numeric row, archived student matching, local-TZ dueDate under `TZ=UTC`/`Asia/Kolkata`, double multipart files, wrong extension; assess parser memory design statically.
- **Closure criteria:** row/zip expansion bounded before full parse or streaming parser; strict numeric/date validation (INteger paise, <= INT4 max) and active-student matching; parameterised tests including timezone; upload MIME/count enforcement.

### SC-BASE-010 — Mobile release cleartext HTTP fallback
- **Baseline:** `mobile/src/lib/env.ts` ~7-24: release (`!__DEV__`) only warns when `EXPO_PUBLIC_API_URL` missing and falls back to `http://10.0.2.2:5000/api` or `http://localhost:5000/api`. Also `allowBackup`/`usesCleartextTraffic`/`FLAG_SECURE` absent in `mobile/app.json`.
- **Re-verify:** inspect `env.ts`, `app.json`, `eas.json`; unit-test `getApiBaseUrl` with `__DEV__=false` and unset/`http://` URL; inspect built preview APK manifest if available (`aapt2`/`apkanalyzer`). Confirm whether production pipeline always injects HTTPS URL.
- **Closure criteria:** release build throws/fails on missing or non-https `EXPO_PUBLIC_API_URL`; manifest sets `usesCleartextTraffic: false`; test asserts. If a production APK still contains the fallback, treat as High.

### SC-BASE-011 — Mobile unvalidated deep-link and redirect handling
- **Baseline:** `mobile/app/_layout.tsx` ~66-75 and `mobile/app/login.tsx` ~52-57, 81-86 pass `Linking.useURL()`/`params.redirect` into `pendingRedirect` -> `router.replace` without `sanitizeRedirect` (checks against `//`, `\`, external URLs, login loop); `publicPaths` omits `/user-guide`.
- **Re-verify:** inspect both files; test deep links on Android emulator or unit-test router callback with `redirect=//evil.example`, `https://evil.example`, `schoolchakra://...`, `/login`, encoded variants; check unauthenticated `/user-guide` deep link.
- **Closure criteria:** shared/web-parity sanitizer applied to all redirects/deep links; allow only in-app absolute paths; tests cover variants.

### SC-BASE-012 — Web Push SSRF (DNS rebinding and IPv6 gaps)
- **Baseline:** `pushNotificationSchemas.js` / `notificationService.js` `_sendToSubscriptions` reportedly validates endpoint at subscribe time only (no re-resolve/pin at send time) and has IPv6 bypass gaps; error logs include full endpoint URL; `403` ownership oracle on subscribe.
- **Re-verify:** unit-test validator with IPv6/NAT64/6to4/Teredo/trailing-dot/decimal/credentials/port vectors from `notifications-and-integrations.md` §8.2; inspect send path for re-resolution; demonstrate TOCTOU with mocked `dns.lookup` returning public then private IP; inspect logging. Do not send real push messages or resolve attacker domains against production.
- **Closure criteria:** strict https/443 host validation with full IP classification at subscribe **and** connect-time (or pinned resolved IP via custom agent/lookup); errors log redacted endpoint; tests cover vectors.

### SC-BASE-013 — Public Cloudinary URLs for UPI screenshots and homework
- **Baseline:** `backend/src/utils/cloudinary.js` uses public folder `school_erp`; uploads for UPI payment screenshots (`uploadImage`) and assignment attachments/submissions (`uploadDocument`) return public URLs; `cleanupUploadedFiles` reportedly omits `resource_type` (orphans PDF/DOCX); invoice/payment delete reportedly orphans screenshots; MIME-only `fileFilter` from client `file.mimetype`.
- **Re-verify:** inspect `cloudinary.js`, controllers, cleanup; using a dedicated test Cloudinary account or local mock (ask approval before shared uploads), upload benign synthetic PNG/PDF, fetch URL unauthenticated, trigger validation failure/cleanup and entity delete, inspect assets; check `allowed_formats`/ACL in provider dashboard with owner.
- **Closure criteria:** sensitive files delivered via signed/authenticated URLs or private storage; upload validation by content/type and cleanup on all error/delete paths incl. raw docs; tests with mocked Cloudinary assert destroy params.

### SC-BASE-014 — Forgot-password enumeration and reset usability gaps
- **Baseline:** `passwordResetService.js`/`authController.js` reportedly return distinct errors (`400 SCHOOL_ID_REQUIRED`, `400 EMAIL_NOT_SET`, archived errors, `429 RESET_COOLDOWN`, `200` with extra timing fields); `assertResetRecordUsable` reportedly omits `isActive` and school status checks; `GET /api/auth/reset-password/validate` returns `name`, `erpId`, `emailMasked`, `schoolName`, `themeColor` pre-consumption.
- **Re-verify:** inspect service/controller; run enumeration matrix in `auth-rbac-and-privacy.md` §4 against synthetic accounts (nonexistent, duplicate erpId, missing email, archived user/school, cooldown, success, disabled, unverified); test reset completion for disabled user then login; inspect validate response keys.
- **Closure criteria:** uniform responses/codes (and roughly uniform timing) for existence-revealing states; reset blocked for disabled/archived accounts per product policy; validate minimizes PII; tests cover matrix.

### SC-BASE-015 — Email change security gaps
- **Baseline:** `emailChangeService.js`: OTP HMAC reportedly keyed with `config.jwtSecret`; `verifyOldEmailOtp` (~290-308) / `verifyNewEmailOtp` (~482-503) check 5-attempt cap outside transaction; `resendEmailChangeOtp` (~422-423) and `startEmailChange` reset attempts; `EMAIL_TAKEN` reveals any user's email globally while `User.email` has no `@unique`; `confirmEmailChangeRevoke` (~717-770) reportedly lacks check that `previousEmail` remains unclaimed, lacks session/refresh revocation and security alert, sets `emailVerifiedAt: now`; `verifyOldEmailOtp` (~346) clears `newOtpIssuedAt` but leaves `newOtpHash` on email-send failure. Legacy `emailOtpService.js` exported at `userController.js` ~1020-1021 reportedly unmounted.
- **Re-verify:** inspect functions; create synthetic pending email-change request, fire 10-20 parallel wrong OTPs (bounded local), verify whether >5 attempts processed; test resend attempt reset; authenticated `startEmailChange` to synthetic School B email; complete change then concurrent old-email claim + revoke; verify existing refresh token still works after revoke; inspect row state after mocked email-send failure; confirm legacy routes absent from `index.routes.js`/`user.routes.js`.
- **Closure criteria:** dedicated OTP HMAC secret; atomic attempt increment/lockout inside tx; resend/start do not reset attempts without new auth; email uniqueness enforced or tenant-scoped policy; revoke re-checks email availability, revokes sessions, notifies, sets verification correctly; failure rollback consistent; tests added.

### SC-BASE-016 — JWT and session controls
- **Baseline:** `jwt.js` ~48-77 and `authMiddleware.js` ~14 reportedly omit `algorithms: ['HS256']`; access tokens 24h with no `jti`/`pwSig`; `authController.js` ~206 checks `if (decoded.pwSig && currentPwSig && ...)` so `pwSig`-less refresh tokens skip check; `revokedRefreshJtis` is in-memory `Map` with FIFO eviction at `MAX_REVOKED_CACHE = 10000`; refresh token reuse doesn't revoke family.
- **Re-verify:** inspect signing/verifying; on local config with synthetic secrets test: access token after logout/reset/password change; token with `alg:none`/wrong alg; refresh token missing `pwSig` (forge with local test secret) accepted?; parallel refresh and replay; restart local server then replay consumed refresh; eviction behavior via unit simulation; check `JWT_SECRET` != `JWT_REFRESH_SECRET` presence only.
- **Closure criteria:** algorithm pinned, distinct secrets enforced, `pwSig` mandatory with live password-change invalidation for access tokens (or short TTL + check), revocations persisted (DB/Redis) or replica-aware, family revocation on reuse; tests.

### SC-BASE-017 — `transferPrimary` race
- **Baseline:** `userController.js` ~393-444 reportedly transfers `isPrimary` without advisory lock or partial unique index; concurrent requests may produce two `isPrimary: true` admins.
- **Re-verify:** inspect code and schema/migrations; run 5-10 concurrent `transferPrimary` requests to two synthetic admin targets in local DB; query count of `isPrimary = true` admins for the school. Also test for `SUPER_ADMIN` primary transfer if supported.
- **Closure criteria:** transaction + advisory lock or partial unique index `WHERE "isPrimary" = true AND "schoolId" = ...`; concurrency test proves single primary.

---

## Medium candidates (SC-BASE-018..039)

### SC-BASE-018 — Missing web security headers
- **Baseline:** `frontend/public/_headers` only sets `X-Robots-Tag`; no CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy. Reset/verify/revoke tokens are in query strings.
- **Re-verify:** read `_headers`; if deployed, inspect headers on authorized staging only; check `frontend/vite.config.js`/prerender for any meta equivalents.
- **Closure criteria:** live headers cover all listed policies with CSP tested against app features; tokens protected by Referrer-Policy; tests/smoke script verifies headers.

### SC-BASE-019 — Service worker `notificationclick` URL validation
- **Baseline:** `frontend/public/serviceWorker.js` ~28-40 validates only substring `.includes(self.location.origin)` before `client.navigate`/`clients.openWindow`.
- **Re-verify:** inspect handler; test with payload URL `https://evil.example/?x=https://<origin>` in a local browser or Node unit test of extracted logic.
- **Closure criteria:** strict `new URL(target, self.location.origin).origin === self.location.origin`; reject non-http(s); test added.

### SC-BASE-020 — Raw `href` in PaymentVerification
- **Baseline:** `frontend/src/components/PaymentVerification.jsx` ~116, ~165 renders `href={p.screenshotUrl}` without scheme check (contrast `Assignments.jsx` `getSafeHref`).
- **Re-verify:** inspect component; component test or local DOM rendering with synthetic `javascript:`/`data:` URL; confirm server API returns attacker-influenced value only if admin/student can store it (write path check).
- **Closure criteria:** shared `getSafeHref` (https/http only, ideally Cloudinary/https) used; server also validates; test.

### SC-BASE-021 — Web logout/refresh race and localStorage tokens
- **Baseline:** `frontend/src/lib/api.js` + `frontend/src/store/authStore.js` ~44-59: `logout()` doesn't cancel `isRefreshing`/`failedQueue`; in-flight refresh can write rotated tokens to `localStorage` after logout. Tokens in `localStorage` are XSS-accessible.
- **Re-verify:** read code; simulate with unit/Playwright by delaying refresh response and calling logout; check storage keys afterward. Combine with CSP/XSS findings for impact.
- **Closure criteria:** logout cancels/invalidates in-flight refresh and clears queue/storage; consider httpOnly cookie or shorter-lived access token as hardening; test.

### SC-BASE-022 — Blank optional email/phone rejected
- **Baseline:** `backend/src/validators/userSchemas.js` ~18-19, 36-37 reject `""` for optional `email`/`phoneNo`; callers `AdminUserProfile.jsx` ~112-117, `SuperAdminProfile.jsx` ~102-104, `Profile.jsx` ~109, `SchoolDetail.jsx` ~123-127, `SuperAdminManagement.jsx` ~59-62 send `""` when cleared.
- **Re-verify:** inspect schema and each caller; API test with `{"email":""}` and `{"phoneNo":""}` as admin -> 400; UI test clearing field and saving.
- **Closure criteria:** callers normalize `""` -> `undefined`/`null` or schema accepts empty-as-absent consistently; tests across clients.

### SC-BASE-023 — Web login `schoolId` gap and sessionStorage guard
- **Baseline:** `frontend/src/pages/Login.jsx` ~14 has no school field while backend needs optional `schoolId` for colliding `erpId`; ~56 `sessionStorage.removeItem` not guarded; mobile schema accepts optional `schoolId` UUID.
- **Re-verify:** inspect `Login.jsx`; create colliding synthetic `erpId` in A/B; test web login; block storage in browser context and check console/runtime error.
- **Closure criteria:** login UI supports school disambiguation (or backend uses school code/ERP+school flow), storage guarded; test.

### SC-BASE-024 — `Settings.jsx` blank overwrite
- **Baseline:** failed initial school settings GET leaves blank form; Save sends blank strings overwriting school config.
- **Re-verify:** inspect component; Playwright/component test route-fail initial GET then click Save; check outgoing PUT payload.
- **Closure criteria:** Save disabled until successful load; inputs preserved; error/banner; test.

### SC-BASE-025 — `Fees.jsx` fan-out and error handling
- **Baseline:** selecting student triggers ~20 parallel `feeHistory` requests; stale closure, swallowed errors, missing `min="0.01"`.
- **Re-verify:** inspect; Playwright network count + failed-request simulation; API boundary test for 0/negative via direct call (server should reject).
- **Closure criteria:** single/batched request or dedupe; errors surfaced; client + server validation; test.

### SC-BASE-026 — Subscription and global-flag routes lack Zod
- **Baseline:** `schoolSubscription.routes.js`, `globalFlag.routes.js` reportedly zero validators; `assignPlan`/`createSchoolOverride` don't verify school existence (FK -> 500); non-tx suspend/reactivate/cancel/extend; `extend` accepts past expiry.
- **Re-verify:** inspect routes/controllers; send malformed bodies/UUIDs and nonexistent school IDs as SUPER_ADMIN on local; inspect responses for Prisma leakage and partial state.
- **Closure criteria:** Zod body/params schemas for every route, school existence checks, transactional lifecycle changes, clean errors, tests.

### SC-BASE-027 — `updatePlanFeature` wipes `limitValue`
- **Baseline:** `backend/src/controllers/planFeatures.controller.js` ~72 reportedly sets `limitValue: null` when omitted on update, silently removing limits.
- **Re-verify:** inspect controller; create synthetic plan-feature with `limitValue: 100`; PUT updating another field without `limitValue`; GET and inspect stored value.
- **Closure criteria:** PATCH-like semantics preserve omitted fields or explicit null clears; test.

### SC-BASE-028 — Billing order orphan and money types
- **Baseline:** `billing.controller.js` ~43-55 / `billingOrder.service.js` reportedly creates `PaymentOrder` `CREATED` before provider call; DummyProvider throw in production leaves orphan order; no idempotency; free plans routed via Dummy; `PlanPricing.price` `Float` vs `PaymentOrder.amount` `Decimal(10,2)`; `paymentProcessing.service.js` ~72-77 `Number(x.toString())` conversions; ONCE sentinel `2099-12-31T23:59:59.999Z`.
- **Re-verify:** inspect; local test with provider failing (mock) as SUPER_ADMIN/ADMIN; duplicate POST orders; decimal precision test `19.99`, `0.1+0.2`, max; check production gating of DummyProvider.
- **Closure criteria:** transactional/consistent order state with failed provider handling, idempotency key, decimal-safe arithmetic (Prisma Decimal/string), tests.

### SC-BASE-029 — Resend webhook state regression
- **Baseline:** `backend/src/notifications/webhooks/resendWebhook.js` ~99-102 reportedly regresses `FAILED`/`SUPPRESSED` to `SENDING` on delayed `email.sent`; `opened`/`clicked` overwrite `'delivered'`.
- **Re-verify:** inspect handler; unit/integration test with signed synthetic events out of order (see `notifications-and-integrations.md` §6).
- **Closure criteria:** monotonic state machine; terminal states immutable; per-event timestamps history; tests.

### SC-BASE-030 — Outbox publisher stuck-FAILED crash gap
- **Baseline:** `backend/src/notifications/outbox/publisher.js` ~116-123 marks `FAILED` then separately schedules `nextAttemptAt`; crash between leaves `nextAttemptAt = NULL` and row never retried.
- **Re-verify:** inspect; fault-injection test mocking repository failure between calls; run claim query on simulated row.
- **Closure criteria:** atomic state+retry update or reclaim query covers stuck rows; tests with two publishers.

### SC-BASE-031 — `policyEvaluator` gaps
- **Baseline:** `backend/src/notifications/policyEvaluator.js`: `isWhatsAppEntitled` omits date checks; `PLATFORM_KILL_SWITCHES` loaded at module load; dispatcher trusts `event.gate` instead of `eventDef.gate`.
- **Re-verify:** inspect; unit tests for expired subscription + WhatsApp flag, kill-switch env change, forged permissive `gate` passed with restricted event definition (internal API unit test).
- **Closure criteria:** date/entitlement checks in all entitlement funcs; dynamic or documented config; registry gate authoritative; tests.

### SC-BASE-032 — Timezone and attendance metric drift
- **Baseline:** `dashboardService.js`, `ReportEngine.js` ~69-70, `feeImportService.js` ~487 use local-TZ dates / `new Date(year, month-1, ...)`; dashboard counts `PRESENT + LEAVE` while reports count `PRESENT`; summary denominator `max(workingDays*studentCount,totalMarked)` vs ranking `COUNT(a.id)`.
- **Re-verify:** unit/integration with `TZ=UTC` vs `TZ=Asia/Kolkata` around IST midnight; synthetic attendance fixture compared across endpoints. Confirm exact current formulas before reporting.
- **Closure criteria:** explicit UTC/IST contract, consistent metric definitions, tests at boundary dates and leap day.

### SC-BASE-033 — Academic calendar validation bugs
- **Baseline:** `updateOverrideSchema` skips cross-field `superRefine` when only start or end date sent on PUT; `POST` overlap check non-transactional; `listOverrides` containment vs overlap mismatch; no query Zod on GET list; DELETE lacks UUID Zod.
- **Re-verify:** inspect schema/service/routes; API tests partial PUT (`startDate` only with existing end), concurrent overlapping POSTs (5-10 parallel), list query ranges; malformed IDs.
- **Closure criteria:** cross-field validation handles partial updates against existing row, transactional overlap prevention (advisory lock/exclusion constraint), correct range logic, params validated; tests.

### SC-BASE-034 — Error reporting redaction gaps
- **Baseline:** `errorReportingService.js` reportedly sends unredacted `keys.p256dh`, `auth`, `erpId`, `rollNo`, `admissionNo`, 6-digit OTPs in free text, and query-string tokens to n8n/Gemini; `ProductionError` retains PII; HMAC webhook auth on n8n side unverified.
- **Re-verify:** inspect service; trigger local synthetic 500 with sentinel values (e.g., fake `p256dh: "SENTINEL_AUTH"`, fake token query) with local webhook mock and inspect payload; ask owner to verify n8n auth.
- **Closure criteria:** allowlist/redaction of sensitive keys/patterns, no request body/query secrets, n8n verifies HMAC, retention defined; tests assert redaction.

### SC-BASE-035 — Indefinite PII retention in ImportJob and SearchLog
- **Baseline:** `ImportJob.spreadsheetData`/`matchingData`/`previewData` store raw spreadsheets in JSONB indefinitely; `SearchLog` stores raw `query` text without TTL/user scoping (`searchService.js`).
- **Re-verify:** inspect services/schema; run synthetic import/search in local and inspect rows after completion/failure; check for TTL cleanup jobs/endpoints (likely none).
- **Closure criteria:** raw data purged after confirm/failure, TTL policy, row-level delete; `SearchLog` redaction/hashed or restricted retention; tests.

### SC-BASE-036 — Contact over-fetch in `GET /api/users`
- **Baseline:** `TEACHER`/`ACCOUNTS` reportedly receive `email`, `emailVerifiedAt`, `phoneNo` for all school users including admins; `GET /api/users` reads raw `role`/`schoolId`/`includeArchived`.
- **Re-verify:** inspect `userController.js` list query/serializer; call as TEACHER and ACCOUNTS in synthetic school; compare keys per role; test `schoolId` query injection.
- **Closure criteria:** role-based field projection and tenant-scoped filters; tests per role.

### SC-BASE-037 — Mobile guard/hardening gaps
- **Baseline:** missing `mobile/app/(app)/admin/_layout.tsx`; unvalidated `Linking.openURL` in `assignments.tsx` ~142-149, `PaymentVerification.tsx` ~180, `UpiPaymentModal.tsx` ~66-78; `app.json` lacks `allowBackup: false`, `usesCleartextTraffic: false`, `FLAG_SECURE`; `withUpiQueries` test is substring-only.
- **Re-verify:** inspect files; navigate to admin screens as non-admin in emulator and confirm backend 403s; unit-test URL/scheme validation with malicious synthetic values; execute plugin; inspect built manifest if available.
- **Closure criteria:** admin layout guard, strict https/UPI scheme validation helper, manifest hardening (evaluated with expo-build-properties), plugin executed test; server reinforces.

### SC-BASE-038 — Type/schema drift: `FeeImportStatus` and `bugQuerySchema`
- **Baseline:** shared `FeeImportStatus` has `'CONFIRMED'` while backend emits `'READY_FOR_CONFIRMATION'|'PROCESSING'|'COMPLETED'`; `paginationSchemas.js` ~84 `bugQuerySchema` accepts `'RESOLVED'` while `BugStatus` is `OPEN|IN_PROGRESS|CLOSED`.
- **Re-verify:** compare shared types, wizard usage, backend enum/service; call `GET /api/bugs?status=RESOLVED` as SUPER_ADMIN; inspect response/error/server log.
- **Closure criteria:** aligned unions and validated enums drawn from single source (or contract test); clean 400; tests.

### SC-BASE-039 — Test coverage gaps
- **Baseline:** `frontend/` 0 tests/no runner; backend 30 files/183 tests, 29 mock Prisma, 1 real-DB test; 4 parity templates excluded from `npm test`; shared/mobile mock/static only; `emailUpdateOtp.test.js` and `domainApis.test.ts` test dead endpoints.
- **Re-verify:** inspect `package.json` scripts and test files; run existing tests locally (needs env names only). Count real DB/auth middleware/E2E coverage. See `tooling-and-ci-checks.md`.
- **Closure criteria:** real-Postgres integration suite in CI, frontend Playwright/Vitest, cross-tenant API matrix, parity tests wired, dead-endpoint tests removed, coverage tracked.

---

## Low / cleanup candidates (SC-BASE-040..047)

### SC-BASE-040 — School create drops `adminEmail`; silent admin skip
- **Baseline:** `schoolController.js` ~77 reportedly omits `adminEmail` when creating school/admin; `SchoolsManagement.jsx` silently skips initial admin when `adminName` provided without `adminPassword`.
- **Re-verify:** inspect controller/UI; POST synthetic school with admin fields and inspect resulting admin record + `SCHOOL_CREATED` payload/notification; UI test partial fields.
- **Closure criteria:** `adminEmail` persisted/emailed; UI requires complete admin fields or clearly skips with feedback; test.

### SC-BASE-041 — `SuperAdminDashboard` plan name
- **Baseline:** `SuperAdminDashboard.jsx` ~96 reads nonexistent `school.plan?.name`, always displaying `'Standard'`.
- **Re-verify:** inspect API shape for schools list/detail (subscription relation) and component; test a paid-plan school in UI.
- **Closure criteria:** correct relation field/display; test.

### SC-BASE-042 — `window.open` missing `noopener`
- **Baseline:** `frontend/src/components/PushNotification.jsx` ~84 `window.open(..., '_blank')` missing `'noopener,noreferrer'`.
- **Re-verify:** inspect all `window.open`/`target="_blank"` usages; verify opener access in browser.
- **Closure criteria:** `noopener,noreferrer` or `rel` on all; grep clean.

### SC-BASE-043 — Misleading invoice/receipt QR
- **Baseline:** `InvoicePage`/`PaymentReceiptPage` PDF "Scan to Verify Authenticity" QR reportedly points to auth-gated `window.location.href`.
- **Re-verify:** generate synthetic PDF, decode QR or inspect URL; open logged out -> login redirect (not verification).
- **Closure criteria:** either remove claim/QR or provide safe public verification route with minimal non-PII proof; test.

### SC-BASE-044 — `USER_DELETED` email copy
- **Baseline:** `USER_DELETED` email template reportedly tells admins "Your account has been deleted".
- **Re-verify:** render template in unit test with synthetic payload; inspect recipient audience (`schoolAdminsOrPlatform`).
- **Closure criteria:** copy accurately says user X was deleted; audience correct; test.

### SC-BASE-045 — External texture asset in `tokens.css`
- **Baseline:** `frontend/src/styles/tokens.css` ~464 references `transparenttextures.com`.
- **Re-verify:** grep external URLs in `tokens.css`/`index.html`; inspect network requests in Playwright; check CSP compatibility.
- **Closure criteria:** self-hosted or removed; CSP allows only intended origins; privacy review.

### SC-BASE-046 — Dead legacy code / unmounted endpoints
- **Baseline:** `backend/src/services/emailOtpService.js` (`requestSelfEmailOtp`/`verifySelfEmailOtp`, exported `userController.js` ~1020-1021), `packages/shared/src/api/domains/authAndUsers.ts` ~165-171 (`requestEmailOtp`/`verifyEmailOtp`), `BetaNoticeBanner.jsx`, `frontend/src/services/api/reports.js` `getChronicAbsentees`, `communicationAndPlatform.ts` ~130-140 `registerDeviceToken`/`unregisterDeviceToken` (BCR-001 unmounted), `reports/attendance/comparative` 501.
- **Re-verify:** grep routes to confirm unmounted; check shared/mobile callers; verify no live screen calls them. Dead code is not directly exploitable unless reachable; report as API9 inventory/maintenance + dead tests.
- **Closure criteria:** remove or wire intentionally with tests; shared endpoints match live routes; document BCR-001 status.

### SC-BASE-047 — Error-handling bypasses, missing UUID validators, docs drift
- **Baseline:**
  - Direct `res.status(...).json({ error: ... })` in `billing.controller.js`, plans/features/planFeatures/diagnostics/schoolSubscription/schoolOverride/globalFlag controllers, `refreshToken` (skips global error handler, cleanup, masking, error reporting).
  - Missing `:id`/`:userId`/`:schoolId`/`:jobId`/`:planId`/`:pricingId` UUID Zod on many routes (list in `api-route-matrix.md` §4.1) -> Prisma errors/500 or existence oracles.
  - Docs drift: `backend/AGENTS.md` (34 models/15 enums; stale `simulatePayment` claim), `frontend/AGENTS.md` (legacy email OTP endpoints; stale API host), `docs/ARCHITECTURE_HLD.md`/`LLD` (pre-notification engine, 51 shared files), `docs/mobile/PLAY_STORE_CHECKLIST.md` (1.0.0/1 vs 1.2.0/3), `docs/mobile/PROGRESS.md` (58 vs 68 tests), `docs/mobile/INVENTORY.md` (`schoolId` unused claim), `frontend/public/docs/super-admin.md` outside `GUIDE_IDS`, `frontend/src/pages/Login.jsx` gap.
- **Re-verify:** grep direct error JSON responses; call representative endpoints with malformed UUIDs and FK/unique violations on local; re-count models/enums/routes/tests; compare docs to source. Group as separate findings only if each has concrete impact; otherwise one cleanup finding per type.
- **Closure criteria:** all errors via `AppError`/`next(err)`; Zod UUID/param validation on every route; docs updated to source reality and kept current in PRs; regression tests for error shape/no-leak.

---

## Backlog reconciliation workflow

On every audit run:

1. `git log --oneline 0beff4e..HEAD` and per-area diffs; list which of the 47 items have touched paths.
2. For each touched item, re-run its **Re-verify** check and update registry status/evidence.
3. For untouched items, do not assume still open without at least a code-level re-check when included in scope; mark registry `notes` with last-verified commit/date. Static trunk items can be closed cheaply with grep/code read.
4. If a new commit fixes an item, add/confirm a regression test path and mark `VERIFIED_FIXED` (with `retestCommit`), never leave `OPEN`.
5. When the baseline moves (e.g., after release), archive this file (or append a version section) and generate a new `SC-BASE-*` set from current source; never reuse IDs for different findings.
6. Report counts as `open / verified fixed / false positive / reopened` and include the baseline date + current HEAD in the report header.

## Version history

- `SC-BASE-001..047` generated from static inspection of `0beff4e` (2026-12-28); bundled with skill version 1.0.0. No live verification performed at authoring time.
