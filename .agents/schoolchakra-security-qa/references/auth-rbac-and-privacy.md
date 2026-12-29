# Authentication, RBAC, Feature Gates, and Privacy

Use this reference for any audit of SchoolChakra identity, sessions, authorization, tenant gates, quotas, or personal-data handling. All code locations reflect baseline commit `0beff4e` (PR #47, 2026-12-28); re-read the named files and reproduce on current HEAD before reporting. Line numbers drift — confirm by symbol name.

## Contents

1. [Identity and authorization model](#1-identity-and-authorization-model)
2. [JWT signing, access tokens, and refresh rotation](#2-jwt-signing-access-tokens-and-refresh-rotation)
3. [Login, logout, and multi-tenant disambiguation](#3-login-logout-and-multi-tenant-disambiguation)
4. [Password reset flow](#4-password-reset-flow)
5. [Email verification and 2-step email change with 24h revoke](#5-email-verification-and-2-step-email-change-with-24h-revoke)
6. [Primary-admin and primary-super-admin governance](#6-primary-admin-and-primary-super-admin-governance)
7. [Role-based access control and TEACHER scoping](#7-role-based-access-control-and-teacher-scoping)
8. [School lifecycle gates](#8-school-lifecycle-gates)
9. [Feature-flag evaluation, cache, and quotas](#9-feature-flag-evaluation-cache-and-quotas)
10. [Privacy and DPDP-aligned data protection](#10-privacy-and-dpdp-aligned-data-protection)
11. [STRIDE and abuse-case matrix](#11-stride-and-abuse-case-matrix)
12. [Changing this reference](#12-changing-this-reference)

## 1. Identity and authorization model

- **Roles (`UserRole`)**: `SUPER_ADMIN`, `ADMIN`, `TEACHER`, `ACCOUNTS`, `STUDENT`.
- **Tenant scope**: `SUPER_ADMIN` normally has `schoolId = null`. Every other role has a non-null `schoolId`; `req.user.schoolId` loaded from the database by `backend/src/middlewares/authMiddleware.js` is authoritative. `x-school-id`/`X-Tenant-Id` headers and client-supplied `schoolId` bodies are never trusted for non-`SUPER_ADMIN` flows. Exception: a `SUPER_ADMIN` whose own user row has `schoolId` set can enter school-scoped routers (`requireSchoolContext`); with `schoolId = null` those routers must fail `400 SCHOOL_CONTEXT_REQUIRED`.
- **Auth shape**: Bearer JWT only (no cookies). Web stores tokens in `localStorage` (`frontend/src/store/authStore.js`), mobile in `expo-secure-store` (`mobile/src/lib/tokenStorage.ts`). No CSRF token exists because cookies are not used — do not report missing CSRF tokens as a bug, but do report XSS token theft, open redirects, and CORS wildcard/reflection with credentials.
- **Middleware chain (school-scoped routes)**: `authMiddleware` → `schoolValidityMiddleware` (or `schoolActiveMiddleware` on billing) → `requireSchoolContext` → `roleMiddleware` → `requireFeature` → Zod `validate` → controller/service. Each step loads state from the DB; do not assume a JWT claim is authoritative.
- **Baseline identity-field convention**: code reads `req.user.userId`, `req.user.role`, `req.user.schoolId`. Baseline has 0 bare `req.user.id`, 0 `req.schoolId`, and 5 defensive `req.user.userId || req.user.id` fallbacks in `globalFlag.controller.js:25,73`, `schoolOverride.controller.js:28,84`, `schoolSubscription.controller.js:31`. Re-run this grep each audit:
  `rg -n "req\.user\??\.id|req\.schoolId|req\.user\??\.schoolId" backend/src`
  New bare `req.user.id` or header-based school scope is a high-priority review item.

## 2. JWT signing, access tokens, and refresh rotation

Targets: `backend/src/utils/jwt.js`, `backend/src/middlewares/authMiddleware.js`, `backend/src/controllers/authController.js`, `backend/src/config/env.js` (names only).

| Check | Baseline observation (verify at HEAD) | Controlled test / evidence |
|---|---|---|
| Algorithm pinning | `jwt.verify` calls reportedly omit `algorithms: ['HS256']` in `jwt.js` (sign/verify helpers) and `authMiddleware.js` | Inspect options; in local test craft a token with `alg: none` or unexpected alg using synthetic secret knowledge only on local config, expect 401. Report missing pinning with risk framed by jsonwebtoken version behavior |
| Secret separation and strength | `JWT_SECRET` and `JWT_REFRESH_SECRET` loaded in `env.js`; verify both non-empty, distinct, and strong by presence/length only (never print values) | Read `env.js` validation; ask owner to confirm secret rotation/length; test that a refresh token signed with one secret is rejected as access token and vice versa |
| Access-token lifetime and claims | 24h access token reportedly carries no `jti` and no `pwSig`; `authMiddleware` spreads `...decoded` then overrides `userId`/`role`/`schoolId` from DB | Decode synthetic access token payload (do not log full token): list claim names only. Test extra-claim injection does not alter `req.user` fields |
| Access token after logout / password change / reset | Because access tokens are stateless for 24h, a token issued before logout, password reset, or admin password change may remain accepted unless `authMiddleware` checks `pwSig`/password-changed state | Issue token to synthetic `USER_A_ADMIN`; call logout/reset/change; replay old access token against `GET /api/auth/me` and a mutating endpoint; record status and whether `pwSig` exists in payload |
| Refresh rotation | Refresh token has `jti`; `POST /api/auth/refresh` rotates, stores consumed `jti` in `revokedRefreshJtis`; replay returns `TOKEN_REVOKED` | Two sequential refreshes with token R1; second should fail; then test burst concurrency (5-10 parallel) with same R1 on local synthetic user and record how many succeed |
| `pwSig` bypass | `authController.js` reportedly checks `if (decoded.pwSig && currentPwSig && ...)`; a refresh token minted without `pwSig` (or crafted pre-change token if signing key known only in local test) may skip the password-signature check | Inspect condition; forge with local test secret a token omitting `pwSig`; expect rejection; if accepted, report with preconditions explicit (requires signing secret or legacy token) |
| Token-family revocation | Reuse detection in baseline reportedly revokes only the presented `jti`, not the family | Replay consumed token; try the newest child refresh token; if still valid, report as session-revocation gap |
| `revokedRefreshJtis` store | In-memory `Map`, `MAX_REVOKED_CACHE = 10000` with FIFO eviction, pruned on each revoke | Restart local API and replay consumed refresh token -> accepted if still within TTL. Insert >10,000 synthetic jtis in unit context or inspect eviction to prove oldest revoked jti becomes reusable. Note multi-replica impact |
| DB user/school checks | `authMiddleware` must reject `USER_NOT_FOUND`, `ACCOUNT_ARCHIVED`, `ACCOUNT_DISABLED`, `SCHOOL_ARCHIVED`, `SCHOOL_INACTIVE` on every request using DB state | With synthetic users, mutate each state in local DB, call `GET /api/auth/me`, expect documented 401 code; restore state afterward in disposable DB |
| `GET /api/auth/me` | Uses `authMiddleware`; verify response omits `passwordHash`, OTP hashes, internal flags | Inspect keys only; flag excessive fields |

Report missing algorithm pinning and unrevoked long-lived access tokens as Medium/High based on exploitability and business impact; do not inflate to Critical without a takeover chain.

## 3. Login, logout, and multi-tenant disambiguation

Targets: `backend/src/controllers/authController.js`, `backend/src/routes/auth.routes.js`, `frontend/src/pages/Login.jsx`, `frontend/src/lib/api.js`, `frontend/src/store/authStore.js`, `packages/shared/src/.../auth*`, `mobile/app/login.tsx`.

- **Login input**: `erpId` (+ optional `schoolId` for colliding `erpId`), password. `loginLimiter` 10/15m reportedly does not skip `NODE_ENV=test` — tests expecting 429 must account for this; do not exhaust limits accidentally.
- **Colliding `erpId` matrix** (synthetic School A/School B same `erpId`):
  1. No `schoolId`, both active: response must not authenticate ambiguously; record status/code/message.
  2. With `schoolId = SCHOOL_A`: succeeds only for School A user.
  3. With `schoolId = SCHOOL_B` while presenting School A password: fails.
  4. Archiving/disabling/expiring one candidate: compare error message/status before vs after valid password to detect post-password account-state enumeration; pre-password messages must be non-enumerating.
  5. `bcrypt.compare` fan-out: inspect code; count how many synthetic duplicate `erpId` rows trigger comparisons without `schoolId`. Do not run large fan-out; 2-5 rows in local DB is proof.
- **Password hashing**: `bcryptjs`, cost 10 at baseline; verify no plaintext or reversible storage. Do not benchmark exhaustively or run cracking tools.
- **Default password creation**: `POST /api/users` (`userController.js` + `UserManagement.jsx`) and bulk imports (`importService.js`) reportedly assign a shared default password. Verify whether it is the same literal across users/schools, whether first-login rotation is forced, and whether the value is in documentation/UI. **Never print the literal password**; refer to "the shared default password constant at `<file>`". Recommend generated per-user random onboarding secret or email-set/reset flow with forced change.
- **Logout**: `POST /api/auth/logout` is unauthenticated, has no Zod validator, no dedicated limiter, only revokes submitted refresh `jti` in memory; web/mobile call it fire-and-forget.
  - Test: logout with no body, malformed body, valid refresh token, another user's refresh token (possession-based; note behavior), then replay the revoked refresh token.
  - Race: on web login, let access token expire or force 401 to start `/auth/refresh`, delay refresh response (local proxy or mock), call `logout()` during flight; observe whether rotated tokens re-populate `localStorage` after logout (`api.js` `isRefreshing`/`failedQueue` not cleared on logout at baseline). Check in Playwright or unit simulation.
- **Refresh endpoint errors**: `refreshToken` reportedly returns `res.status(...).json({ error: error.message })` directly, bypassing global handler — trigger malformed/expired/revoked refresh tokens and inspect for internal message leakage.
- **Frontend contract**: `frontend/src/pages/Login.jsx` lacks a `schoolId` input at baseline; `mobile` schema accepts optional `schoolId` UUID. If a user with colliding `erpId` cannot log in on web, that is a Functional/Contract finding (Medium) and a security-relevant UX ambiguity. Also verify `sessionStorage` access in `Login.jsx` is inside try/catch.

## 4. Password reset flow

Targets: `backend/src/services/passwordResetService.js`, `backend/src/controllers/authController.js`, `backend/src/routes/auth.routes.js`, `backend/src/validators/authSchemas.js`, `frontend/src/pages/ForgotPassword.jsx`, `ResetPassword.jsx`.

Verify each control:

1. **Token**: 32 CSPRNG bytes base64url, stored as SHA-256 hash in `PasswordResetToken`, 30-minute TTL, single-use; reset link carries raw token in query string (`/reset-password?token=...`).
2. **Atomic consumption**: token claim uses `updateMany` guarded by `usedAt`/expiry; test two concurrent `POST /api/auth/reset-password` with the same token (5 parallel) -> exactly one succeeds. Then test replay -> fails.
3. **Cooldown**: 60s per-user cooldown returns `429 RESET_COOLDOWN`; test cross-user independence and whether cooldown applies before/after enumeration checks.
4. **Forgot-password enumeration matrix** (`POST /api/auth/forgot-password`): use synthetic accounts and compare status, error code, body keys, and response timing roughly (don't over-claim timing without repetition):
   - nonexistent erpId/email;
   - duplicate `erpId` without `schoolId` -> reportedly `400 SCHOOL_ID_REQUIRED`;
   - user with no email on file -> reportedly `400 EMAIL_NOT_SET`;
   - archived user / archived or inactive school -> reportedly `400`;
   - cooldown active -> `429 RESET_COOLDOWN`;
   - success -> `200` with extra timing fields.
   Any differing messages that reveal whether an account/school exists or whether email is set is an enumeration finding (CWE-204). Note that some preconditions (e.g. needing exact `erpId`) affect severity.
5. **Usability gates**: `assertResetRecordUsable` reportedly omits `isActive` and school status checks — verify whether a disabled user (`isActive: false`), archived user, or user of `INACTIVE` school can request and complete a reset. If yes, test whether login is still blocked afterward (impact = limited unless combined with reactivation). Also verify unverified email (`emailVerifiedAt === null`) reset behavior against product intent.
6. **Validate endpoint PII**: `GET /api/auth/reset-password/validate?token=...` reportedly returns `name`, `erpId`, `emailMasked`, `schoolName`, `themeColor` before token consumption. This is unauthenticated PII disclosure to anyone holding/guessing a link. Token entropy is high, so risk is link leakage via referrer/history/logs; report as part of privacy/headers findings and recommend minimization (masked name or consume-on-submit). Test invalid/expired/used token -> uniform 400.
7. **Post-reset invalidation**: after reset, existing refresh tokens and access tokens should be invalid (baseline uses `pwSig` on refresh only); verify. Check that reset revokes outstanding reset tokens and ideally email-change requests.
8. **Rate limiters**: forgot/reset/email limiters reportedly skip `NODE_ENV=test`; verify limiter configuration in `backend/src/middlewares/` or route files and ensure tests for 429 run without skip or via unit-level config.

## 5. Email verification and 2-step email change with 24h revoke

Targets: `backend/src/services/emailChangeService.js`, `backend/src/controllers/authController.js`, `backend/src/routes/auth.routes.js`, `backend/src/controllers/userController.js` (`/api/users/me/email/*`), `frontend/src/components/EmailUpdateModal.jsx`, `packages/shared/src/api/domains/authAndUsers.ts`, `backend/src/services/emailOtpService.js` (legacy).

### 5.1 Live flows (verify routes mounted in `user.routes.js` / `auth.routes.js`)

- Self email change: `POST /api/users/me/email/start` → `verify-old-otp` → `verify-new-otp` → `resend-otp`; revoke: link `GET /api/auth/revoke-email-change/validate?token=...` then `POST /api/auth/revoke-email-change`.
- Signup/email verification: `POST /api/users/me/email/send-verification` and `GET /api/auth/verify-email/validate` + `POST /api/auth/verify-email`.
- Legacy unmounted: `POST /api/users/me/email/request-otp`, `/verify-otp` in `emailOtpService.js` (`requestSelfEmailOtp`/`verifySelfEmailOtp` exported around `userController.js:1020-1021`). Shared `users.requestEmailOtp`/`verifyEmailOtp` still calls them (`authAndUsers.ts` ~165-171); `backend/tests/emailUpdateOtp.test.js` tests dead code and `packages/shared/tests/domainApis.test.ts` still covers dead endpoints.

### 5.2 Controls and baseline gaps to re-verify

| Area | Baseline observation | Test / check |
|---|---|---|
| Re-auth | `startEmailChange` requires current password | Wrong password -> uniform failure; rate limiting on start |
| OTP generation | 6 digits via `crypto.randomInt(100000, 1000000)`; HMAC-SHA256 hash stored; `timingSafeEqual` comparison; 10m TTL; 60s resend cooldown; 5-attempt cap | Inspect code. OTP is only 900k space — security depends on attempt cap + TTL + rate limiting |
| OTP HMAC key reuse | HMAC key reportedly `config.jwtSecret` | Confirm source. Reusing JWT signing secret for OTP HMAC violates key separation; report Medium (or higher if secret exposed via token forgery) |
| Concurrent attempt race | `verifyOldEmailOtp` and `verifyNewEmailOtp` check attempt count outside `$transaction` before increment | Fire 10-20 parallel invalid OTP guesses on local synthetic request (bounded); if more than 5 wrong attempts are processed without lockout, report race. Never brute force real accounts |
| Attempt reset | `resendEmailChangeOtp` reportedly resets attempts to 0; restarting `startEmailChange` resets attempts to 0 | Verify code paths; if resend requires cooldown and old password, risk is reduced but attempt cap is per-OTP; demonstrate with synthetic request |
| `EMAIL_TAKEN` enumeration | `startEmailChange` returns `EMAIL_TAKEN` if target email exists on any user in any school; `User.email` has no `@unique` in `schema.prisma`; `createUser`/`updateUser` skip uniqueness checks | Authenticated School A user attempts change to synthetic School B user's email -> learn existence. Also race two users claiming the same email concurrently; verify both can end with duplicate email (login/reset lookup ambiguity) |
| Email collision during pending change | No unique constraint; `createUser` can create duplicate emails | Create two synthetic users with same email via admin API/import, check behavior |
| Revoke flow (24h) | `confirmEmailChangeRevoke` uses single-use hashed token; reportedly missing check that `previousEmail` is still unclaimed by another user; missing session/refresh revocation; missing security-alert notification; sets `emailVerifiedAt: now` | Complete email change A->B, then within 24h redeem revoke link. Inspect user row. Test whether existing sessions remain active after revoke. Test if another user claimed old email in between (create synthetic user with old email) and whether revoke succeeds producing duplicate email |
| Revoke token leakage | revoke link sent by email contains raw token in query; frontend `_headers` lacks Referrer-Policy at baseline | Combined with web header finding |
| Error rollback quirk | `verifyOldEmailOtp` reportedly clears `newOtpIssuedAt` but leaves `newOtpHash` if sending new OTP fails | Simulate email provider failure (mock) and inspect row state; user cannot retry until start over? Verify UX/reliability impact |
| Web/Shared drift | `frontend/AGENTS.md` documents legacy request-otp paths; actual `EmailUpdateModal.jsx` uses live `/me/email/*` routes | Confirm no live caller uses legacy routes; report docs drift |
| Token validate endpoints | `GET` validate endpoints return pre-consumption info (masked email, name) | Check response keys; recommend minimization and uniform errors |

## 6. Primary-admin and primary-super-admin governance

Targets: `backend/src/controllers/userController.js` (`updateUser`, `disableUser`, `enableUser`, `archiveUser`, `restoreUser`, `deleteUser`, `resetUserPassword`, `transferPrimary`), `backend/src/controllers/schoolController.js` (super-admin primary), `backend/src/routes/user.routes.js`.

Baseline rules to verify against source (do not assume):

1. **Who can manage whom**: Non-primary `ADMIN` must not create, promote to, demote, edit, reset password for, disable, archive, delete, or restore another `ADMIN` (including self-promotion to another role where disallowed). They also must not manage `SUPER_ADMIN`. Test each verb as `ADMIN_NONPRIMARY` against synthetic `ADMIN_PRIMARY`, `ADMIN_NONPRIMARY_B`, `TEACHER`, `STUDENT`, `ACCOUNTS`.
2. **Primary protection**: `isPrimary: true` admins (and the primary `SUPER_ADMIN`) cannot be disabled/archived/deleted/edited in ways that remove primary control without `transferPrimary` first. Check both API enforcement and UI affordance.
3. **`transferPrimary`**: Target must be an active admin of the same school; caller must be current primary. Baseline reportedly lacks advisory lock or partial unique index, so concurrent transfers could leave two `isPrimary: true` rows. Test with 5-10 parallel `transferPrimary` calls to two different synthetic targets (local DB), then count `isPrimary = true` admins in the school. Even if route serializes, note DB lacks invariant. Same for `SUPER_ADMIN`.
4. **Self-protection edge cases**: Baseline reportedly allows a non-primary admin to disable/archive/delete self. Verify behavior and whether it leaves the school with no active primary/other admin. Usually Low/Medium availability/governance finding.
5. **Self password change via `PUT /api/users/:userId`**: Baseline reportedly does not require `currentPassword` for self-change. Test with a stolen-token scenario framing (token holder can rotate password) — evaluate whether this is expected product behavior; note as hardening if no re-auth.
6. **Admin email changes via `PUT /api/users/:userId`**: Baseline reportedly bypasses old-email OTP (admins can change another user's email directly) and may set `emailVerifiedAt`. Test whether an admin can change the primary admin's email or their own email without verification. Combined with primary restrictions, rank appropriately.
7. **`erpId` uniqueness with `schoolId = null`**: PostgreSQL `UNIQUE ("schoolId","erpId")` treats NULLs as distinct; multiple `SUPER_ADMIN`s with same `erpId` are only prevented by `acquireErpLock` advisory lock. Test concurrent `POST /api/users` for platform admins (or direct service test) and verify lock works; verify `erpService` locks inside the same transaction as insert.
8. **Deletion**: `DELETE /api/users/:userId` must respect primary protection, non-primary limits, cascade rules (`StudentProfile` RESTRICT vs `TeacherProfile` CASCADE), and leave no PII in notification/search/error/import tables. See `database-and-tenancy.md` §5.

## 7. Role-based access control and TEACHER scoping

### 7.1 Full authorization matrix

Run every route with: unauthenticated; 5 roles in School A; `SUPER_ADMIN` with `schoolId = null`; expired-school `ADMIN` and non-admin; disabled/archived user; archived/inactive school; feature disabled by plan or override. Record in `assets/two-tenant-api-matrix.csv`.

| Router family | Expected minimum gate (baseline source; verify) | High-risk authorization checks |
|---|---|---|
| `/api/auth` | public + limiters; `/me` auth | enumeration, token replay, reset authz |
| `/api/schools/settings` | auth, school validity, `ADMIN` | Only own school; `upiId` validation; logo upload |
| `/api/schools` (rest) | auth, `SUPER_ADMIN` | `schoolId=null` platform admin; `:id` cross-checks |
| `/api/users` | base; `/me/*` self; management ADMIN/SUPER_ADMIN | Non-primary limits, primary protection, self-scope, list fields |
| `/api/bugs` | base; POST any auth; GET/PATCH SUPER_ADMIN | Reporting access, screenshot access, audience |
| `/api/search` | base | Role/content scoping within school; no cross-school |
| `/api/push` | base | Subscription belongs to authenticated user; endpoint validation |
| `/api/notifications` | base | `PUT /read` only own notifications |
| `/api/billing` | auth, `schoolActiveMiddleware` | `ADMIN` own school only; `simulate` SUPER_ADMIN; prod disabled |
| `/api/classes` | base, ctx; reads ADMIN/TEACHER/ACCOUNTS; writes ADMIN | TEACHER only assigned sections (baseline gap) |
| `/api/attendance` | base, ctx, feature; GET ADMIN/TEACHER/STUDENT; writes ADMIN/TEACHER | TEACHER assignment+current year; STUDENT self only; lock/unlock rules |
| `/api/timetable` | base, ctx, feature; reads all school roles; writes ADMIN | Student/teacher see only relevant schedule where intended; CRUD admin |
| `/api/assignments` | base, ctx, feature; list all; submissions TEACHER/ADMIN; create TEACHER/ADMIN; submit STUDENT | Section assignment checks, self submissions |
| `/api/notices` | base, ctx, feature; reads all; writes ADMIN/TEACHER | TEACHER target restrictions and author-or-admin edit/delete |
| `/api/academic-calendar` | base, ctx, feature; reads all; writes ADMIN | Tenant scope, date validation |
| `/api/fees` | base, ctx, feature; reads ADMIN/ACCOUNTS/STUDENT; mutations ADMIN/ACCOUNTS; UPI submit STUDENT/etc. | Student self-scope; accounts vs admin; cross-school IDs |
| `/api/import` | base, ctx, feature, ADMIN | Entire router admin-only; job ownership |
| `/api/reports` | base, ctx, feature; attendance ADMIN; fees ADMIN/ACCOUNTS | Filter IDs same school; no student access |
| `/api/plans`, `/api/features`, `/api/plan-features`, `/api/diagnostics`, `/api/subscriptions/*` | auth, SUPER_ADMIN | Platform routes must never be reachable by school roles |
| `/api/dashboard` | base, ctx; `/accounts` ACCOUNTS+feature(fees); `/activities` ADMIN/ACCOUNTS | `/stats` role/dashboard scoping; student forbidden unless explicitly allowed |

### 7.2 Known TEACHER horizontal over-access (baseline candidates to verify and reproduce)

Test Teacher A (assigned only to Section A1 in current `AcademicYear`) against Section A2 / Teacher B resources in the same school:

1. `GET /api/classes/sections/:sectionA2/students` and `GET /api/classes/:classId/students` — baseline reportedly allows any `TEACHER` to read any roster. Check pagination fallback too.
2. `GET /api/attendance?sectionId=<A2>&date=...` — baseline reportedly any `TEACHER`. Check `verifyTeacherSectionAccess` usage.
3. `POST /api/assignments` for Section A2 and `GET /api/assignments?sectionId=<A2>` — baseline reportedly allows any `TEACHER`.
4. `GET /api/assignments/:assignmentOfTeacherB/submissions` — baseline reportedly any `TEACHER`.
5. `PUT /api/attendance/unlock` — baseline reportedly allows `TEACHER` to unlock and emits wrong event.
6. Past-year assignment: create synthetic `AcademicYear` (previous, `isCurrent: false`) with `TeacherAssignment` for Teacher C to Section A1; log in Teacher C and attempt attendance mark/read/assignment create for current dates. `verifyTeacherSectionAccess` reportedly lacks `academicYear.isCurrent` check -> retained access after promotion/year change.
7. Notices: `POST /api/notices` as `TEACHER` with `targetRoles: ['ADMIN']` or `['ACCOUNTS']`; baseline allows. Define expected (teachers should reach students/parents or their sections, not admins).

Also test archived/deactivated users and sections as TEACHER; archived students must not be markable.

### 7.3 School expiry and status gates

Targets: `backend/src/middlewares/schoolMiddleware.js`.

- `schoolValidityMiddleware`: expired `ADMIN` should receive `403 SCHOOL_EXPIRED_ADMIN`; expired non-admin `401 SCHOOL_EXPIRED`; archived school `401 SCHOOL_ARCHIVED`; inactive school `401 SCHOOL_INACTIVE` (verify exact codes from source/tests).
- `schoolActiveMiddleware` on `/api/billing` intentionally lets expired `ADMIN` reach renewal routes; verify non-admin/expired are blocked appropriately and billing controller narrows `ADMIN` to own school.
- Verify `authMiddleware` already blocks `SCHOOL_ARCHIVED`/`SCHOOL_INACTIVE` before school middleware (no double weirdness).
- Test `SUPER_ADMIN` on school-scoped routers: `schoolId = null` -> `400 SCHOOL_CONTEXT_REQUIRED`; with `schoolId = SCHOOL_A` -> normal scoping, not global.

## 8. Feature-flag evaluation, cache, and quotas

Targets: `backend/src/config/features.js`, `backend/src/middlewares/feature.middleware.js`, `backend/src/services/featureEvaluator.js`, `featureContextLoader.js`, `userQuotaService.js`, `backend/src/controllers/{planController,featureController,planFeatureController,schoolSubscriptionController,schoolOverrideController,globalFlagController,diagnosticsController}.js`.

### 8.1 Feature keys (10 at baseline)

`attendance`, `fees`, `assignments`, `timetable`, `bulk_import`, `reports`, `academic_calendar`, `notices`, `students`, `teachers`. Core features: `students`, `teachers`, `notices` (from `FEATURES` and seed migration `20261217185000_seed_canonical_features`). Re-read `features.js` before relying on this list.

### 8.2 Precedence (verify order in `featureEvaluator.js`)

1. `Feature.isActive` — global registry active/inactive.
2. `GlobalFeatureFlag` — global kill-switch / forcing.
3. `SchoolFeatureOverride` — per-school allow/deny override.
4. `isCore` guarantee — core features (`students`, `teachers`, `notices`) remain enabled and cannot be disabled globally or via override.
5. Unexpired `SchoolSubscription` in `ACTIVE`, `TRIAL`, or `GRACE_PERIOD` — entitlement from plan.
6. `PlanFeature` — plan feature limit (and `limitValue` semantics).

Test matrix per feature: active/inactive feature; global flag on/off; override allow/deny; core vs non-core; subscription statuses (`ACTIVE`, `TRIAL`, `GRACE_PERIOD`, `SUSPENDED`, `CANCELLED`, `EXPIRED` — confirm enum at HEAD); expired `validUntil`; no subscription; plan lacks feature. Assert `403` with documented code on direct API when disabled, even if UI shows the link (zero client-side feature gating exists).

### 8.3 Baseline cache and invalidation issues to verify

- `featureContextLoader` holds a process-local `contextCache` (30s TTL, max 500 entries). Check every mutation that should invalidate: `deleteSchool` (reportedly misses), school `disable/enable/archive/restore`, plan pricing CRUD (`plans.routes.js` reportedly skips `invalidateAllFeatureContexts`), plan-feature CUD, global flags, overrides, subscription assign/suspend/reactivate/cancel/extend.
- `limitUnit` mismatch: `featureEvaluator.js` reportedly reads a `limitUnit` field absent from `SchoolFeatureOverride` schema — inspect and report if override limits misbehave.
- `Feature.isActive` / kill-switch changes: confirm core features protected at API layer (attempt `PUT /api/features/:id` deactivating `fees` or core feature, or deleting core; expect rejection or defined behavior).
- `GET /api/subscriptions/overrides/:schoolId`, `POST`, `PUT /:id/archive`, global flags, `schoolSubscription` routes: **zero Zod** at baseline on several; send malformed UUID, missing fields, extra fields; expect clean 400 not 500. `assignPlan`/`createSchoolOverride` reportedly don't verify school exists -> FK 500. `extend` reportedly accepts past expiry. `suspend`/`reactivate`/`cancel`/`extend` reportedly non-transactional.
- `updatePlanFeature` reportedly wipes `limitValue` to `null` when omitted — test by updating another field of an existing limit and re-reading; data-loss finding.

### 8.4 Quotas and ERP ID advisory lock

- `enforceUserQuota` middleware on `POST /api/users`; `assertUserQuotaInTx` must also run for role changes to `STUDENT`/`TEACHER` and for restore (`PATCH /restore`), and in bulk student/teacher imports. Baseline reportedly misses some; verify.
- `pg_advisory_xact_lock` (in `erpService.js acquireErpLock` and `userQuotaService.js`) must be acquired inside the same `$transaction` as the write. Test with 10-20 concurrent create/restore/role-change requests at quota boundary-1 in local DB: exactly quota-many succeed; no duplicate `erpId`; errors clean 4xx/409.
- Check archived users count toward quota according to product rule (verify code); document if inconsistent.
- For `SUPER_ADMIN` `schoolId = null`, uniqueness relies on lock only (see §6.7).

## 9. Privacy and DPDP-aligned data protection

Framing: SchoolChakra processes personal data of minors and staff; assess technical alignment with India's DPDP Act 2023 principles (purpose limitation, data minimization, retention/erasure, processor oversight, breach readiness). Do not provide legal conclusions.

### 9.1 Excessive exposure checklist

| Surface | Baseline behavior to verify | Expected / recommendation |
|---|---|---|
| `GET /api/users` | `TEACHER`/`ACCOUNTS` reportedly receive `email`, `emailVerifiedAt`, `phoneNo` for all school users including `ADMIN`; query params `role`/`schoolId`/`includeArchived` read raw | Role-based field projection; `ADMIN` sees contact details, teachers limited to what they need; `schoolId` from token only |
| `GET /api/fees/invoices/:id`, `/payments/:id` | Reportedly over-fetch `school`, `settings`, student `email`/`phoneNo` | Least-privilege selects; students see own only |
| `GET /api/auth/reset-password/validate` | Name, erpId, masked email, school name, theme color | Minimize/mask name; avoid pre-consumption disclosure |
| `GET /api/search` | `searchService.js` loads full `User` rows (including `passwordHash` in server memory) before formatting; logs raw `query` in `SearchLog` without `userId` | Explicit `select`; never serialize `passwordHash`; retention/redaction for `SearchLog`; max length and limiter |
| `GET /api/import/fees/:jobId/*` | Raw spreadsheet rows stored in `ImportJob.spreadsheetData`/`matchingData`/`previewData` JSONB | Retention TTL, cleanup on completion/failure, delete endpoint, encrypt/redact where feasible |
| `ProductionError` | Error webhook captures request metadata; redaction gaps for `keys.p256dh`, bare `auth`, `erpId`, `rollNo`, `admissionNo`, 6-digit OTPs, query tokens in free text | Strengthen redaction allowlist; avoid sending free-text PII to n8n/Gemini; verify retention |
| Cloudinary | Public `school_erp` folder URLs for logos/avatars/UPI screenshots/homework | Signed/authenticated delivery for UPI screenshots and student documents; restrict folder; delete on entity delete |
| Browser storage | `localStorage` JWT/refresh; `sessionStorage.redirectAfterLogin` (path+search) | Document XSS risk; avoid tokens in URLs; clear on logout; strict CSP |
| Query-string tokens | `/reset-password?token=`, `/verify-email?token=`, `/revoke-email-change?token=` with no `Referrer-Policy` in `_headers` at baseline | Strict `Referrer-Policy`, CSP, strip token from URL after use where feasible |
| Logs | `morgan('dev')`, error logs, push error logs with full endpoint (capability URL) | Verify no OTP/token/password/body logging; mask push endpoints |
| `TODO.md` future PII | Proposed Aadhaar number and correspondence address on `User` | Require DPDP review, encryption at rest, masking, access audit before merge |

### 9.2 Tenancy switching residue

Browser: login School A, set theme (`--app-theme-color`), read notifications, then logout and login School B in same tab. Check `localStorage` keys (`token`, `refreshToken`, `user`, theme), Zustand store, `sessionStorage.redirectAfterLogin`, service worker cache, and in-memory unread counts. Mobile: SecureStore keys, Zustand store, SQLite/cache (if any), theme color state, and Axios default headers after logout.

### 9.3 Deletion and retention

- `deleteUser`: inspect residual rows in `SearchLog` (no userId), `NotificationOutbox`, `NotificationDelivery`, `NotificationDeliveryAttempt`, `ProductionError` (nullable userId), `ImportJob`, `PushSubscription`, `BugReport`, and Cloudinary assets.
- `deleteSchool`: verify complete cascade list covers all 47-model relations introduced after original list (email/notification tables) and invalidates caches; test on synthetic School A and count School B rows before/after.
- Confirm there is no data-export endpoint leaking extra fields; if one is added later, verify ownership scoping.

## 10. STRIDE and abuse-case matrix

Use this matrix in threat-model updates; add rows for new modules.

| STRIDE | SchoolChakra abuse cases | Primary controls to test |
|---|---|---|
| Spoofing | Alg-confusion/none JWT; missing `pwSig` refresh; 24h access token after logout/reset; ambiguous multi-school `erpId`; forged Resend/Inngest webhooks when dev flags leak; unvalidated email link redirects | JWT alg pin, secret separation, pwSig, token revocation, login disambiguation, Svix/Inngest signature, redirect sanitization |
| Tampering | Cross-tenant FK binding; mixed-case concurrent UTR; unlocked `deletePayment`; `recordPayment` ignoring `PENDING_VERIFICATION`; malformed import amounts; `updateOverrideSchema` partial PUT; `updatePlanFeature` nulling `limitValue`; `transferPrimary` race; Resend webhook state regression; `Settings.jsx` blank overwrite | Safe FK validation inside transactions, locks, DB constraints, webhook monotonic states, client null-safety |
| Repudiation | No audit trail for fee edits/deletes; rejected UPI proof missing reviewer; `SearchLog` lacking userId; unauth logout; no admin action audit log | Audit columns/events, reviewer capture, auth on logout, structured logs |
| Information Disclosure | Cross-tenant reads/exports/search/notifications; TEACHER roster/submission access; contact over-fetch; reset enumeration; raw tokens in query with missing Referrer-Policy; public Cloudinary UPI/homework; `ProductionError` redaction gaps; `ImportJob`/`SearchLog` retention; `frontend/.env` tracked | Tenant scoping, field-level RBAC, generic auth responses, headers, signed media, redaction, retention, repo hygiene |
| Denial of Service | Unpaginated fallbacks; ExcelJS full-buffer load before 5000-row cap; O(N²) import loops; web fee page 20-request fan-out; login bcrypt fan-out; missing limiters; in-memory limiter replication; `revokedRefreshJtis` FIFO eviction; `contextCache` churn | Pagination enforcement, streaming/bounds before parse, limiter coverage, distributed store/replica awareness |
| Elevation of Privilege | Non-primary admin managing admins/primary; `SUPER_ADMIN` schoolId=null crossing; TEACHER unlocking/final-year retention; STUDENT hitting staff APIs; plan/feature bypass via direct API; shared default password; expired school accessing non-billing routes | Primary rules, context guards, role guards, assignment+year checks, feature middleware fail-closed, per-user onboarding credentials, validity middleware |

## 11. Maintenance notes

Update this reference whenever: role list or `UserRole` changes; auth routes/services change; JWT/refresh/token tables or migrations change; primary governance changes; feature keys/core features or evaluator precedence change; new PII fields or data flows are added; DPDP/retention controls are implemented. Re-verify baseline gaps and move fixed items to `VERIFIED_FIXED` in the registry with regression test paths.
