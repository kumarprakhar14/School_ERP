# Architecture and Contracts

Load this reference first for any SchoolChakra audit. It defines what exists at the bundled baseline, where the truth lives, which cross-cutting contracts must hold, and which uncertainties must be resolved before drawing environment-specific conclusions.

Baseline snapshot: commit `0beff4e` (merge of PR #47 `feat/secure-email-change-flow`), 2026-12-28. All counts and observations below were taken from that tree. Re-measure on current HEAD with `node scripts/static-inventory.mjs <repo-root>` and current source before reusing numbers.

## Contents

1. [Source-of-truth order](#1-source-of-truth-order)
2. [Product and roles](#2-product-and-roles)
3. [Monorepo topology and packaging boundaries](#3-monorepo-topology-and-packaging-boundaries)
4. [Baseline inventory](#4-baseline-inventory)
5. [Stack and implementation status](#5-stack-and-implementation-status)
6. [Runtime pipeline and trust boundaries](#6-runtime-pipeline-and-trust-boundaries)
7. [Cross-cutting contracts](#7-cross-cutting-contracts)
8. [Documentation drift register](#8-documentation-drift-register)
9. [Uncertainties to resolve before concluding](#9-uncertainties-to-resolve-before-concluding)
10. [Functional and contract regression focus](#10-functional-and-contract-regression-focus)
11. [Updating this reference](#11-updating-this-reference)

## 1. Source-of-truth order

When sources disagree, use this order and record the disagreement as a finding:

1. Current source code on the audited commit, especially route files, controllers, services, middlewares, validators, and tests.
2. `backend/prisma/schema.prisma` plus the ordered SQL under `backend/prisma/migrations/` and, when authorized, the live PostgreSQL catalog.
3. Package manifests/lockfiles, `backend/src/config/env.js`, `mobile/app.json`, `mobile/eas.json`, `frontend/public/_headers`, and `frontend/scripts/prerender.mjs`.
4. Executed tests and controlled local/staging reproductions.
5. Repository docs (`AGENTS.md`, `docs/ARCHITECTURE_HLD.md`, `docs/ARCHITECTURE_LLD.md`, `docs/mobile/*`, `TODO.md`) — useful hints, never proof.
6. This skill's baseline notes and backlog — hypotheses to re-verify.

Never read `.env` contents to "confirm" configuration. Inspect variable names in `env.js`, examples, deployment dashboards, or ask the owner for redacted presence/absence checks.

## 2. Product and roles

SchoolChakra is a multi-tenant SaaS School ERP for academic records, fee ledgers, and personal information of students (including minors) and school staff. It has five roles (`UserRole` in `backend/prisma/schema.prisma`):

| Role | Tenant scope | Core responsibilities | Primary audit concern |
|---|---|---|---|
| `SUPER_ADMIN` | Platform-wide; normally `schoolId = null`, or scoped into a school for diagnostics/operations | School lifecycle (create/update/disable/enable/archive/restore/cascade delete), plans/pricing/features/plan-feature limits, global flags, per-school overrides, feature diagnostics, non-prod billing simulation, bug triage, primary `SUPER_ADMIN` governance | Platform-admin paths bypassing tenant checks; `schoolId = null` handling; cache invalidation; destructive lifecycle operations |
| `ADMIN` | Single school (`req.user.schoolId`) | Branding/logo/UPI settings, primary-admin governance, user management (`ADMIN`, `TEACHER`, `STUDENT`, `ACCOUNTS`), classes/sections, subjects/periods/timetable, academic calendar overrides, attendance, assignments, notices, bulk CSV/XLSX imports, fee invoices/payments/UPI verification, reports, billing renewals even when expired | Same-school privilege boundaries, primary-admin protections, bulk operations, financial mutations |
| `TEACHER` | Single school; should be limited to assigned sections in the current academic year | Daily attendance (`mark`/`lock`/`unlock`/`save`), assignments and submission review, role-targeted notices, personal timetable, roster reads | Horizontal over-access to unassigned sections/submissions; unlocking finalized attendance; past-year assignments; notice targeting |
| `ACCOUNTS` | Single school | Accounts dashboard, fee summaries, invoice/manual payment CRUD, UPI proof approval/rejection, transaction history, printable/PDF invoices/receipts, fee reports | Financial integrity, PII over-fetch, role boundaries vs `ADMIN`/`TEACHER` |
| `STUDENT` | Self-scoped in one school | Personal subjects/teachers, timetable, notices, assignments/submissions, fee summary/history/invoices/receipts, UPI QR/deep-link proof submission with UTR + screenshot | IDOR/BOLA into other students, sections, invoices, payments; direct API access to staff functions; attendance view is a placeholder on web and mobile at baseline |

`UserRole` is one of 17 Prisma enums. `isPrimary: true` exists on `User` for primary-admin/primary-super-admin governance; check the exact schema for defaults and constraints at current HEAD.

## 3. Monorepo topology and packaging boundaries

```text
SchoolChakra/
├── package.json            # npm workspaces: ["packages/*", "mobile"] ONLY
├── package-lock.json       # root lockfile (shared + mobile)
├── .gitignore              # .env, .env.local, .env.*.local, *.jks, *.p8, *.p12, *.key, google-services.json
├── .easignore              # excludes frontend/, backend/, docs/, *.md, TODO.md from EAS builds
├── skills-lock.json        # locks design skills (impeccable, unslop)
├── backend/                # standalone ESM Express 5 API + own package.json/package-lock.json
├── frontend/               # standalone React + Vite PWA + own package.json/package-lock.json
├── mobile/                 # Expo Router Android app (@schoolchakra/mobile), workspace member
├── packages/shared/        # pure TS @schoolchakra/shared, ES2022, no DOM lib
└── docs/                   # HLD, LLD, help guides, mobile inventory/checklist/progress
```

Rules that affect audits:

1. **Three independent lockfiles.** `frontend/` and `backend/` are NOT npm workspaces and deploy separately (Cloudflare Pages for `frontend/`, Node host for `backend/`). Dependency scanning and `npm audit`/OSV must cover root `package-lock.json`, `backend/package-lock.json`, and `frontend/package-lock.json`.
2. **`@schoolchakra/shared` has one runtime consumer: `mobile/`.** At baseline it contains 23 `.ts` source files. `frontend/` keeps standalone JS mirrors: `src/lib/api.js`, `src/store/authStore.js`, `src/lib/unwrapPaginated.js`, `src/lib/resolveNotificationRoute.js`, `src/styles/tokens.css`, `src/styles/pdfTokens.js`. Changes to shared schemas/routes/types can silently drift from web and backend.
3. **Design-token parity.** Canonical raw tokens live in `packages/shared/src/theme/tokens.ts`; web mirrors them in `frontend/src/styles/tokens.css` plus non-CSS `frontend/src/styles/pdfTokens.js` for `@react-pdf/renderer`; mobile consumes them through `mobile/src/theme/ThemeProvider.tsx`. A school's `themeColor` computes `--color-blue-50..950` via CSS `color-mix(in srgb, ...)` on web and linear-sRGB JS in `computeSchoolThemeVars.ts` on shared/mobile. Parity is a functional/QA contract, not just styling.
4. **EAS packaging.** `.easignore` should keep `backend/`, `frontend/`, `docs/`, markdown, and secrets out of mobile EAS archives. Verify it whenever the mobile build config changes.
5. **No CI/CD/IaC at baseline.** There is no `.github/`, `render.yaml`, `wrangler.toml`, `vercel.json`, `Dockerfile`, or compose file. Only `frontend/public/_headers`, `mobile/eas.json`, and `mobile/app.json` carry deployment/build policy. Do not assume automated gates exist.

## 4. Baseline inventory

| Item | Baseline at `0beff4e` | How to re-measure |
|---|---|---|
| Backend route files | 26 (`index.routes.js` + 25 feature routers under `/api`) | `scripts/static-inventory.mjs` / count `backend/src/routes/*.js` |
| Backend controllers | 28 files | count `backend/src/controllers/*.js` |
| Backend services | 14 files plus `services/billing/` (3-4) and `services/reports/` (4) | list `backend/src/services/**` |
| Prisma models / enums | 47 / 17 (`ProductionError` is indented in the schema file — regex must allow leading whitespace) | schema grep with `^\s*(model|enum)` |
| Migrations | 10 under `backend/prisma/migrations/` | count directories |
| Notification event types | 47 in `backend/src/notifications/eventRegistry.js` | count `new EventDefinition` entries |
| Frontend pages / components | 45 / 28 | count `frontend/src/pages`, `frontend/src/components` |
| Mobile screens / components | 37 / 38 | count under `mobile/app`, `mobile/src/components` using the mobile inventory definitions |
| Shared TS source files | 23 under `packages/shared/src/` | count `.ts` excluding tests |
| Backend tests | 30 `.test.js` files, 183 `test()` calls; 29 mock Prisma, 1 real-DB test; 4 `tests/parity/*.parity.js` templates not in `npm test` | run `npm test` in `backend/`; list parity files |
| Shared tests | 11 files, 58 `it()` calls (Vitest, mocked Axios) | `npm run shared:test` at root |
| Mobile tests | 2 files, 10 `it()` calls (config/token assertions only) | `npm run mobile:test` at root |
| Frontend tests | 0 files, no test runner installed | inspect `frontend/package.json` |

Counts change as PRs land. When source and docs disagree, report the drift as a QA finding and update this table and any affected reference.

## 5. Stack and implementation status

| Layer | Baseline stack/config | Status and audit implications |
|---|---|---|
| Backend runtime | Node ESM (`"type": "module"`), Express `^5.2.1` (`backend/src/app.js`, `server.js`) | Express 5 query semantics; use `req.validatedQuery` after `validate({ query })` |
| Database/ORM | PostgreSQL (`pg ^8.21.0`), Prisma `^7.8.0`, `@prisma/adapter-pg`, `prisma.config.js` | Migration/schema drift; see database reference |
| Auth/crypto | `jsonwebtoken ^9.0.3`, `bcryptjs ^3.0.3` (cost 10), Node `crypto` (SHA-256, HMAC-SHA256, CSPRNG) | Bearer JWT only, no cookies; `localStorage` on web, SecureStore on native |
| Validation | Zod `^4.4.3` via `backend/src/validators/validate.js` | Several routes/params lack Zod; `validatedQuery` misuse is a recurring bug class |
| Rate limiting | `express-rate-limit ^8.5.2`, in-memory `MemoryStore` | Process-local; missing on webhooks/Inngest/logout/search/bugs/push; some auth limiters skip tests |
| Uploads/media | `multer ^2.1.1`, `cloudinary ^2.10.0`, `multer-storage-cloudinary ^4.0.0`, `exceljs ^4.4.0` | Public Cloudinary folder, MIME-only filter, memory XLSX parse |
| Email + workflows | `resend ^6.51.2` (Svix webhook), `inngest ^4.28.1` (transactional outbox + publisher + consumer) | Email/in-app implemented; WhatsApp schema/policy stub only (`channelWhatsappEnabled: false`) |
| Web Push | `web-push ^3.6.7` (VAPID) + `frontend/public/serviceWorker.js` | Web implemented; mobile device-token push (`BCR-001`) is unimplemented/unmounted on backend |
| Cron | `cron ^4.4.0` (`backend/src/utils/cron.js`): `*/14` keepalive and `0 0` auto-save locked attendance older than 48h; only when `NODE_ENV === 'production'` | `ATTENDANCE_AUTO_SAVED` outbox event is unwired at baseline |
| Error monitoring | `ProductionError` / `ProductionErrorAnalysis`, HMAC webhook to n8n + Gemini (`backend/src/workflows/Error_Reporting_System.json`) | Production-only; live n8n/Gemini config unverified; redaction gaps |
| SaaS billing | Provider-agnostic `PaymentOrder`/`PaymentTransaction`, `DummyProvider` only | `STRIPE`/`RAZORPAY` not implemented; DummyProvider disabled in production; no billing webhook |
| Notification config | `NotificationConfig` model + `policyEvaluator.js` | Unwired: no admin CRUD API/UI; import-completion and retrospective/reconciliation Inngest workflows unwired |
| Web frontend | React `^19.2.6`, Vite `^8.0.12`, React Router `^7.15.1`, Zustand `^5.0.13`, Axios `^1.16.1`, Tailwind `^4.3.0`, `@react-pdf/renderer ^4.5.1`, `qrcode ^1.5.4`, `react-markdown ^10.1.0` + `remark-gfm ^4.0.1` | Static SSR prerender via `scripts/prerender.mjs` for 6 public routes |
| Mobile | Expo `58.1.2`, Expo Router `58.0.35`, RN `0.88.2`, React `19.3.0`, Zustand `5.1.0`, Axios `1.22.0`, SecureStore/Print/Sharing/FileSystem/ImagePicker/DocumentPicker, QR/SVG, `plugins/withUpiQueries.js` | v1.2.0 / versionCode 3; package `com.schoolchakra.app`; scheme `schoolchakra` |
| Legacy/dead code | `backend/src/services/emailOtpService.js` (`requestSelfEmailOtp`/`verifySelfEmailOtp`); `packages/shared/src/api/domains/authAndUsers.ts` (`users.requestEmailOtp`/`verifyEmailOtp` calling unmounted routes); `BetaNoticeBanner.jsx`; `frontend/src/services/api/reports.js` `getChronicAbsentees`; `reports/attendance/comparative` returns 501 | Flag for cleanup or regression confusion; verify still unmounted before claiming impact |
| Future PII | `TODO.md` ideates Aadhaar number and correspondence address on `User` | Not implemented; apply DPDP gate before merge |

## 6. Runtime pipeline and trust boundaries

```text
[Public internet / unauth users / email-link holders / scanners]
  TB1: Cloudflare Pages `_headers`, static prerender, query-string tokens
       |
[Web PWA frontend/]  <---->  [Android mobile/ + @schoolchakra/shared]
  TB2: HTTPS Bearer JWT, CORS allowlist (empty Origin allowed), multipart uploads, deep links
       |
[Express 5 API `backend/src/app.js`]
  App-level security headers + requestContext + CORS
  Pre-JSON/pre-limiter:
    - GET /api/health (registered before global limiter; static 200, no DB probe)
    - POST /api/webhooks/resend (express.raw, Svix verify, before express.json; no limiter)
  express.json({ limit: '1mb' })
  USE /api/inngest (Inngest `serve`, before global limiter; no limiter)
  globalApiLimiter (600/15m MemoryStore, skips NODE_ENV=test) on /api
  authMiddleware -> schoolValidity/Active -> requireSchoolContext -> roleMiddleware
    -> requireFeature -> Zod validate -> controller/service
  TB4: PostgreSQL scoping, row/advisory locks, raw SQL, outbox SKIP LOCKED
       v
[PostgreSQL] [Cloudinary public folder] [arbitrary HTTPS Web Push hosts]
[Resend / Inngest] [n8n + Gemini error webhook]
```

Important baseline details:

- `app.js` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and (production only) HSTS on API responses. Do not confuse this with the web PWA's `frontend/public/_headers`, which lacks those headers at baseline.
- `app.set('trust proxy', 1)`. Verify it matches the actual proxy hop count; otherwise IP-based rate limits can be spoofed or collapse all users into one bucket.
- Global error handler calls `cleanupUploadedFiles(req)` and `reportError` for unknown errors. Endpoints that bypass `next(err)` with `res.status(...).json({ error: error.message })` skip cleanup, masking, and reporting.
- CORS (`backend/src/config/cors.js`): `PROD_ORIGINS` is exact allowlist, `DEV_ORIGINS` is appended when `NODE_ENV !== 'production'`, `credentials: true`, no wildcard, absent `Origin` allowed for mobile/server-to-server. `PROD_ORIGINS` includes app and apex hosts; verify actual deployment domains and preview access separately.
- Inngest defaults to cloud mode and fails closed when `INNGEST_SIGNING_KEY` is missing/invalid; verify `INNGEST_DEV` is not `true` in staging/production. Resend webhook verification fails closed when `RESEND_WEBHOOK_SECRET` is empty.

## 7. Cross-cutting contracts

### 7.1 Currency and units

Mixing units causes real financial defects. Apply this matrix at every API/DB/UI boundary:

| Context | Input/contract | Stored | Returned/displayed | Baseline caveat |
|---|---|---|---|---|
| Fee invoice/payment create/update (`POST/PUT /api/fees/invoice`, `/payment`) | INR, max 2 decimals, range `0.01..21474836` | Integer paise (`Int`) in `FeeStructureItems.amount`, `FeeInvoice.totalAmount`, `Payment.amount` | `/api/fees/*`, `/api/dashboard/*`, `/api/import/fees/:jobId/preview` return **paise** | INT4 max `2147483647` paise = Rs 21,474,836.47; manual/import paths may not enforce it |
| Fee reports (`GET /api/reports/fees/*`) | Query filters in INR/date | Underlying DB paise | `ReportDTOs` converts paise -> **INR** | Confirm no double division; `studentErpId` omitted on defaulters at baseline |
| SaaS billing (`/api/billing/*`, plans/pricing) | Major currency units | `PlanPricing.price` is `Float`; `PaymentOrder.amount` and `PaymentTransaction.amount` are `Decimal(10,2)` | Major units | Float vs Decimal drift; `Number(x.toString())` round-trips in `paymentProcessing.service.js` |
| Mobile/PDF documents | From API paise or INR per endpoint | n/a | Explicit conversion | Verify `InvoiceDocument.jsx`, `PaymentReceiptDocument.jsx`, mobile `feeDocuments.ts` |

Tests must assert exact numeric values at boundaries (e.g., 19.99, 0.10 + 0.20, 21474836, 21474836.47, 0.01) rather than only "truthy amount".

### 7.2 Date and timezone contract

- Attendance is keyed by a date and belongs to a section; dashboard/report CTEs and `new Date(year, month-1, day)` in imports use process-local time at baseline. A host in UTC vs IST changes "today", month boundaries, and due dates.
- The dangerous IST window is 00:00-05:30 IST, which is the previous UTC day. Test reporting and attendance at that boundary, month/year ends, and leap day.
- Baseline metric drift: dashboard attendance percentage counts `PRESENT + LEAVE`, reports may count `PRESENT` only; summary denominator (`max(workingDays * studentCount, totalMarked)`) differs from ranking denominator (`COUNT(a.id)`).
- Use strict UTC midnight for calendar/report ranges and make timezone explicit in tests rather than inheriting host TZ.

### 7.3 Validation, errors, and identity contracts

- Under Express 5, `req.query` is a getter and middleware cannot mutate it. Routes using `validate({ query: schema })` must read `req.validatedQuery`. Test `?q=a&q=b`, `?role[]=ADMIN`, and unknown keys.
- `AppError` subclasses passed through `next(err)` produce safe message/code/field errors and trigger cleanup/reporting. Direct `res.status(...).json({ error: err.message })` bypasses this contract. Error envelopes vary across endpoints at baseline; report information leaks per endpoint rather than assuming uniformity.
- Missing UUID param validation yields Prisma errors (`500`) or misleading `404`s instead of clean `400`. Treat both reliability and information-leak risk.
- User identity and tenant scope must come from DB-backed `req.user.userId`, `req.user.role`, `req.user.schoolId`. Defensive alternatives such as `req.user.userId || req.user.id` exist in a few platform-admin controllers; bare `req.user.id` is not the convention.
- User optional `email`/`phoneNo` arrive as `undefined`/`null` when absent. Baseline Zod schemas reject `""`, so frontend callers must normalize empty form fields before sending. This is a confirmed-looking contract mismatch to re-verify at HEAD.

## 8. Documentation drift register

Re-check each item before reporting it; stale docs are QA findings, not security behavior claims.

| Document | Baseline claim | Source reality at `0beff4e` | Audit action |
|---|---|---|---|
| `backend/AGENTS.md` | 34 models / 15 enums; `simulatePayment` lacks schoolId check | 47 models / 17 enums; `simulatePayment` is `SUPER_ADMIN`-only and blocked when `NODE_ENV === 'production'` | Re-count, re-read route/guard, report drift |
| `frontend/AGENTS.md` | Legacy `/users/me/email/request-otp` and `/verify-otp`; API host `api.kumarprakhar.online/api` | `EmailUpdateModal.jsx` uses live 2-step `/me/email/start`, `/verify-old-otp`, `/verify-new-otp`, `/resend-otp`; `frontend/src/lib/api.js` reads `VITE_API_BASE_URL` in production; git log notes hotfix to `api.schoolchakra.com` | Verify live frontend API base checks and docs |
| `docs/ARCHITECTURE_HLD.md`, `docs/ARCHITECTURE_LLD.md` | Pre-Inngest/Resend engine, no password reset/email verification/2-step email change; HLD claims 51 shared files | Notification engine + auth flows exist; 23 shared `.ts` files | Do not use these docs for route/event inventories |
| `docs/mobile/PLAY_STORE_CHECKLIST.md` | `1.0.0`, `versionCode: 1` | `mobile/app.json`: `1.2.0`, `versionCode: 3` | Re-read `app.json`; treat doc as stale |
| `docs/mobile/PROGRESS.md` | `58/58` tests; omits recent auth/email screens | 58 shared + 10 mobile = 68 Vitest tests at baseline; recent auth/email screens exist | Re-run tests and inventory screens |
| `docs/mobile/INVENTORY.md` | `schoolId` on login is unused | `authSchemas.js` validates optional `schoolId` UUID | Verify login payload and transport; doc drift |

Additional known documentation gaps: web `Login.jsx` still lacks a `schoolId` field for colliding `erpId`s, and `frontend/public/docs/super-admin.md` is outside `GUIDE_IDS`.

## 9. Uncertainties to resolve before concluding

Never invent environment values. Treat the following as open questions until verified; report "Needs Live Check" when unresolved.

| Unknown | Why it matters | Safe verification |
|---|---|---|
| Contents of `frontend/.env` | `git ls-files` shows it is tracked. `VITE_*` values are build-time public, but unrelated secrets or private config must not be in git history | Owner inspects contents in a controlled session; audit `git log -- frontend/.env` metadata and rotated credentials if sensitive; never print values. Check whether `.gitignore` covers `.env.*` broadly |
| Production `VITE_API_BASE_URL`, DNS, and CORS | Wrong API host breaks clients; dev origins leaking to prod widen CORS; Cloudflare `*.pages.dev` preview access may expose staging/test builds | Check Cloudflare Pages env vars/dashboards, actual build artifact config, API CORS allowlist and DNS; do not probe unrelated domains |
| Hosting topology and replica count | `revokedRefreshJtis`, feature `contextCache`, and `express-rate-limit` `MemoryStore` are process-local. Multiple replicas or restarts change logout/refresh/cache/quota behavior | Ask owner or inspect hosting config (single vs scaled, autoscaling, restart policy); test in staging with two instances if authorized |
| Live PostgreSQL schema, migration status, DB exposure, backups | All 10 migrations (four dated `20261229*`, one day ahead of baseline) may not be applied; 4 missing FKs from `0_init` may exist only in `schema.prisma`; `DATABASE_SSL_REJECT_UNAUTHORIZED` must be `true`; network exposure and PITR unknown | On authorized local/staging clone run `prisma migrate status`, catalog FK/index queries, orphan queries; for production read-only DB inspection only with approval; verify SSL/backup/PITR in provider dashboard |
| External service dashboards | Cloudinary folder/preset ACLs, Resend SPF/DKIM/DMARC + webhook secret, Inngest Cloud (`INNGEST_DEV` unset), n8n webhook auth and Gemini retention (only lines 1-60 of `Error_Reporting_System.json` were inspected), Play App Signing/Play Integrity | Owner-led dashboard review; request redacted screenshots/exported settings; never access third-party infrastructure directly |
| Runtime behavior | Baseline reconnaissance was static read-only; no servers, DBs, or tests were executed | Run tests and controlled probes in disposable local environment, then isolated staging |

Also verify at runtime: whether `frontend/.env` is truly included in the deployed bundle/artifact and whether Cloudflare Pages env overrides it; whether public Cloudinary URLs are reachable without auth in the current account; whether `X-Request-Id` accepts arbitrary long/malicious input (regex `^[A-Za-z0-9_-]{1,64}$`); and whether `health` truly performs no DB call.

## 10. Functional and contract regression focus

These are baseline candidates from source inspection. Verify current HEAD before recording them; group them under Functional/Contract, Frontend, or Mobile findings as appropriate.

| Candidate | Baseline observation | Verify |
|---|---|---|
| Blank optional `email`/`phoneNo` rejected | `userSchemas.js` rejects `""` for optional fields; callers in `AdminUserProfile.jsx`, `SuperAdminProfile.jsx`, `Profile.jsx`, `SchoolDetail.jsx`, `SuperAdminManagement.jsx` send `""` after clearing a field | Send `email: ""`/`phoneNo: ""` as synthetic admin via API -> 400; fix callers to normalize to `undefined`/`null` |
| Login missing `schoolId` input | `Login.jsx:14` has no school field while backend supports optional `schoolId` for colliding `erpId`; mobile schema accepts it | Attempt two-school colliding `erpId` through web login -> ambiguity; confirm mobile field and UI affordance |
| School create drops `adminEmail` | `schoolController.js:77` reportedly drops `adminEmail`; `SchoolsManagement.jsx` silently skips admin if `adminName` sent without password | POST synthetic school with admin fields; inspect `SCHOOL_CREATED` event and resulting admin |
| Bug filter accepts invalid status | `bugQuerySchema` in `paginationSchemas.js` accepts `'RESOLVED'` while `BugStatus` is `OPEN|IN_PROGRESS|CLOSED` | Query `status=RESOLVED` -> Prisma error/leak vs clean 400 |
| `FeeImportStatus` drift | Shared type has `'CONFIRMED'`; backend emits `'READY_FOR_CONFIRMATION' | 'PROCESSING' | 'COMPLETED'` | Compare shared enum, wizard branches, and actual job statuses |
| `SuperAdminDashboard` plan name | Reads nonexistent `school.plan?.name`, always falls back to `'Standard'` | Inspect API relation shape and rendered value for a paid plan |
| Stub reports | `GET /api/reports/attendance/comparative` returns 501; chronic absentees route/API is a stub or legacy leftover | Confirm live route behavior and UI links |
| Other UI contract bugs | `SchoolsManagement` admin skip, `Settings.jsx` blank overwrite, `Fees.jsx` fan-out/error swallowing, report filter races, modal state bugs | See `frontend-and-mobile-audit.md` and `business-logic-and-finance.md` |

Boundary/negative-case checklist to apply to every changed endpoint:

- Empty, whitespace-only, Unicode/emoji, max-length, and unknown fields; duplicate query keys and array-form query params.
- Numeric edges: `0`, `-1`, `0.001`, `100.999`, `21474836`, `21474836.47`, `INT4_MAX`, `NaN`, `Infinity`, `"100abc"`, `"4x"`.
- Pagination: `page=0`, `-1`, `999999`, `limit=0`, `limit=10000`, and fallback branches that skip pagination entirely.
- Archived/inactive/disabled parents and children; past-year academic assignment; expired school; disabled feature.
- Leap day in 5-year report windows; UTC midnight vs IST early-morning boundaries; month-end/year-end.

Regression focus from recent PRs #37-#47: design tokens/Warm Campus theme sync (web vs mobile v1.2.0), notification engine outbox/Resend/Inngest, `User.email`/`phoneNo` split migration, admin/self-service password reset, 2-step email change OTP + verification + 24h revoke, hotfix `api.schoolchakra.com`, and `phase1`-`phase5` plus `scope1PartialFixes` C1-C13 backend regressions.

## 11. Updating this reference

Update this file whenever any of the following changes: package versions or workspace layout, counts, trust-boundary pipeline, unit/date/validation contracts, documentation drift status, or resolved uncertainties. Record the audited baseline commit/date at the top and remove resolved unknowns only after evidence exists; do not silently convert an unknown into an assumption.
