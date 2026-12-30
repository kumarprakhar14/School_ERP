# Tooling, Test Layers, CI, and Environment Checks

Use this reference to choose tools and execute controlled verification without over-testing or harming environments. SchoolChakra has no CI/CD configuration at baseline (`0beff4e`); quality depends on disciplined local/staging execution. Never run load, active scanning, or mutation against production unless explicitly authorized in writing.

## Contents

1. [Tool selection matrix](#1-tool-selection-matrix)
2. [Baseline test inventory and gaps](#2-baseline-test-inventory-and-gaps)
3. [Test-layer architecture](#3-test-layer-architecture)
4. [Real PostgreSQL integration harness](#4-real-postgresql-integration-harness)
5. [HTTP/API differential harness](#5-httpapi-differential-harness)
6. [Web Playwright harness](#6-web-playwright-harness)
7. [Mobile verification harness](#7-mobile-verification-harness)
8. [Concurrency and fault-injection harness](#8-concurrency-and-fault-injection-harness)
9. [CI recommendations](#9-ci-recommendations)
10. [Dependency, secret, and supply-chain checks](#10-dependency-secret-and-supply-chain-checks)
11. [Host, edge, and deployment checks](#11-host-edge-and-deployment-checks)
12. [Command cookbook (safe subset)](#12-command-cookbook-safe-subset)
13. [Maintenance](#13-maintenance)

## 1. Tool selection matrix

| Tool | Fit for SchoolChakra | Role / scope |
|---|---|---|
| Manual source audit + `rg`/AST | **Mandatory** | Deepest ROI: multi-tenant `schoolId` filters, Prisma indirect FKs, Express 5 `req.validatedQuery`, locks/transactions, state machines, cross-client drift. Always start here |
| `node scripts/static-inventory.mjs` (bundled) | **Mandatory (read-only)** | Fast, non-destructive repo snapshot: counts, route mounts, pre-limiter checks, hotspots, lockfiles, `_headers`, tracked `.env` metadata. Never reads `.env` contents |
| Semgrep (custom rules) | **Recommended** | Enforce repo conventions: bare `req.user.id`, raw `req.query` on validated routes, direct `res.status().json({ error })`, fee mutations without `lockInvoiceForUpdate`, unsafe `window.open`, raw href, `Linking.openURL` without scheme checks, `jwt.verify` without `algorithms`, raw SQL `$queryRawUnsafe` review. Template rules in `assets/semgrep-schoolchakra.yml` |
| CodeQL | Optional (once GitHub Actions exists) | JS/TS taint tracking for SQLi/SSRF/XSS/path traversal; build database on PRs |
| `node --test` + Vitest + Supertest | **Mandatory** | Existing runners (backend `node --test`, shared/mobile Vitest); add Supertest/fetch against ephemeral Express app and real PostgreSQL |
| PostgreSQL `psql` + catalog queries + Prisma CLI | **Mandatory (local/staging clone)** | FK/index drift, partial unique indexes, locks (`FOR UPDATE`, advisory), `EXPLAIN`, migration deploy. Production only read-only with explicit approval |
| Playwright | **Recommended (fills 0-test web gap)** | Web E2E: role login, blank email/phone 400, cross-tenant URL substitution, Settings failed-fetch safety, PaymentVerification link safety, Fees fan-out, Attendance calendar failure, Reports filter race, logout/refresh race, prerender hydration, header assertions on staging |
| Bruno (version-controlled collection) or Postman/`curl` | **Recommended** | Two-tenant API differential matrix (School A vs B x 5 roles), saved as `api-tests/` Bruno files rather than opaque workspaces |
| OWASP ZAP / Burp Suite | Optional / targeted, local/staging only | Passive/baseline header scan; manual intercept for race/tamper verification. No active scanning on production |
| k6 / Artillery | Optional, local/staging only | Bounded concurrency (5-20 VUs) and targeted profiles for reports/import/unpaginated endpoints. No prod load tests |
| Gitleaks | **Mandatory** | Working tree + git history scan; redacted output only. Verify `frontend/.env` contents/history without printing secrets |
| `npm audit` + OSV-Scanner | **Mandatory** | All 3 lockfiles: root `package-lock.json` (shared + mobile), `backend/package-lock.json`, `frontend/package-lock.json` |
| Trivy | Optional | Filesystem/config/SBOM scan if containers/IaC added |
| Nuclei | Optional, local/staging headers/TLS only | Never broad internet scanning |
| Android tools (`apksigner`, `aapt2`/`apkanalyzer`, `jadx`, MobSF) + Maestro | Optional on release builds | Inspect APK/AAB for `allowBackup`, `usesCleartextTraffic`, exported activities, embedded API URL/env, R8; smoke test critical screens on Android 11+ |

Rules: prefer the existing test runner in each package; do not add overlapping frameworks without need; record tool versions and exact commands run; redact tool output containing tokens/PII before saving.

## 2. Baseline test inventory and gaps

| Package | Runner | Baseline inventory (`0beff4e`) | Gaps / caveats |
|---|---|---|---|
| `backend/` | `node --test` (`npm test`) | 30 `.test.js` files, 183 `test()` calls; mostly mocked Prisma; only `tests/notifications/engineFixes.test.js` (~242-274) touches a real DB; `tests/parity/*.parity.js` (4 files: `defaulters`, `feesHistory`, `feesSummary`, `lowAttendance`) are templates excluded from `npm test` | No HTTP middleware tests; `emailUpdateOtp.test.js` tests dead legacy code; `audienceResolver.test.js` only empty-param guards; mocked tests do not exercise partial unique indexes, locks, FKs, raw SQL, transactions |
| `packages/shared/` | Vitest | 11 `.test.ts` files, 58 `it()` (mocked Axios only) | `domainApis.test.ts` (~98-103) still tests dead email-OTP endpoints; no live backend contract verification |
| `mobile/` | Vitest | 2 `.test.ts` files, 10 `it()` (`releaseConfig.test.ts`, `tokensAndTheme.test.ts`), static config/token assertions | No component/screen/navigation tests; `withUpiQueries` only substring-checked |
| `frontend/` | **None** | 0 test files, no test runner in `frontend/package.json` | All UI regressions unguarded; introduce Playwright (and optionally Vitest + Testing Library) |

Backend test scripts in `backend/package.json` skip parity files; note exclusion clearly in reports. Login/refresh limiters `skip` behavior differs (`loginLimiter` 10/15m and `refreshLimiter` 30/15m reportedly do not skip `NODE_ENV=test`; forgot/reset/email limiters do) — tests expecting 429 must not run against skipped limiters.

## 3. Test-layer architecture

Run in this order; each layer narrows false positives before the next, and no layer uses production data:

1. **Static**: `static-inventory.mjs`, `rg` greps, Semgrep rules, `npm audit`/OSV, Gitleaks, schema/migration read.
2. **Manual source audit**: route trace, ownership data flow, transaction/lock inspection, client/server contract comparison.
3. **Mocked unit tests**: existing `node --test` + Vitest; add focused tests for pure helpers (validators, redirect sanitizers, URL checkers, formatters, state reducers).
4. **Real PostgreSQL integration**: ephemeral Postgres, `prisma migrate deploy`, real Prisma client (no mocks), test locks/indexes/FKs/raw SQL/cascades/cron queries.
5. **HTTP API differential tests**: real Express app + real DB + synthetic tenants: 5 roles x 2 schools x endpoints, response shapes, middleware chain.
6. **Web E2E (Playwright)**: browser flows against local API + synthetic DB, headers on preview, hydration, races, file uploads to local/test Cloudinary.
7. **Mobile config/unit + emulator**: config tests, plugin execution, deep links, offline, APK inspection, optional Maestro smoke.
8. **Bounded concurrency/fault injection**: 5-20 parallel requests only, on synthetic local/staging data, with sinkholed providers.

Every test result recorded for the report needs: commit, date, environment (OS/TZ, Node version, Postgres version, `NODE_ENV`), command, synthetic fixture IDs/tags, and pass/fail evidence.

## 4. Real PostgreSQL integration harness

### 4.1 Environment safety

- Use a disposable local PostgreSQL (Docker `postgres:16` or similar) with a dedicated database name (e.g., `schoolchakra_test`), local-only credentials that are obviously synthetic. Never point `DATABASE_URL`/`DIRECT_URL` at staging/production for automated tests.
- `backend/prisma.config.js` sets `directUrl: env("DIRECT_URL")` which throws if absent; set both `DATABASE_URL` and `DIRECT_URL` in the test environment (values local only; do not print).
- Guard commands: verify the resolved host is `localhost`/`127.0.0.1`/docker-internal test host before running migrate/reset/seed. Refuse otherwise.
- Never run `prisma migrate reset`, `db push --force-reset`, `seed.js`, or `seedDemoSchool.js --reset` unless the database is freshly created disposable local and you created it in this session. Prefer a fresh database per suite via `CREATE DATABASE`/`DROP DATABASE` (or per-run schema) and `prisma migrate deploy`; build fixtures via Prisma/service calls, not the destructive seed scripts (which wipe many tables and use hardcoded passwords with no `NODE_ENV` guard).

### 4.2 What must be tested against real Postgres

- `prisma migrate deploy` on fresh DB and on a clone of prior staging schema; capture warnings/errors; then compare actual catalog to `schema.prisma` (see `database-and-tenancy.md` §2). The 10 baseline migrations include four `20261229*` folders (one day after baseline commit) and `20261227190000_split_user_contact_details` — verify order/backfill.
- Missing FKs from `0_init` on `FeeStructure`, `FeeInvoice`, `Payment`, `ImportJob` `schoolId`; orphan/mismatch SELECTs.
- Partial unique indexes: `Payment_schoolId_utr_active_key` (case sensitivity, REJECTED allowed, NULL allowed) and `PaymentTransaction_paymentOrderId_success_key` (concurrent SUCCESS inserts).
- `lockInvoiceForUpdate` under two concurrent interactive transactions; `pg_advisory_xact_lock` in `acquireErpLock`/`assertUserQuotaInTx` under concurrent creates/restores/role changes.
- Raw SQL repositories (`AttendanceReportRepository`, `FeeReportRepository`, `FeeSummaryRepository`, `TransactionHistoryRepository`) including the four `parity/*.parity.js` templates adapted to real DB fixtures; verify no SQL injection by bound params/allowlists and result equivalence with Prisma paths.
- Cascades: `deleteSchool` transaction list covers all tables (including new notification/email tables) with zero collateral changes in School B; `deleteUser` behavior for `StudentProfile` RESTRICT vs `TeacherProfile` CASCADE, `BugReport`, tokens, `UserNotification`, etc.
- `cron.js` 48h auto-save query and invoice-lock query correctness.
- Check `DATABASE_SSL_REJECT_UNAUTHORIZED` default is true (`env.js`); local integration may disable TLS explicitly; production must not.

### 4.3 Suggested structure

Put real-DB tests under `backend/tests/integration/` with a helper that: reads a dedicated `TEST_DATABASE_URL` (never `DATABASE_URL` if it doesn't look local), runs `prisma migrate deploy` once, truncates/branches between tests (or uses unique synthetic schools per test), instantiates the real Prisma client via `@prisma/adapter-pg`, and closes pools. Gate with `RUN_DB_TESTS=1` so `npm test` without a DB stays fast; CI always sets it with a Postgres service container.

## 5. HTTP/API differential harness

- Start the real Express app from `backend/src/app.js` on an ephemeral port with local env (synthetic JWT secrets, provider mocks/sinkholes, `NODE_ENV=test` or `development`; be aware limiter `skip` behavior). Do not use `server.js` cron side effects unless testing cron.
- Seed synthetic tenants via Prisma + auth service helpers (not `seed.js`): `School A`, `School B`, `School C` (expired/inactive/archived), all five roles, primary/non-primary admins, teachers with assignments, students/sections/classes, fees. Use deterministic UUIDs or capture created IDs; tag emails `@example.test`, names `School A`, `Student A1`, erase nothing real.
- Obtain tokens via real `POST /api/auth/login` (tests auth too). Keep tokens in memory/short-lived test env files not committed.
- Represent the matrix as data (Bruno collection or JSON/CSV + runner) with columns matching `assets/two-tenant-api-matrix.csv`: testId, area, method, pathTemplate, callerSchool, callerRole, targetSchool, targetResource, bodyKind, expectedStatus, expectedScope, notes. For every request capture status, response JSON keys/counts (redacted), and DB delta for the relevant synthetic rows.
- Include negative middleware states: missing/expired token, wrong role, `SUPER_ADMIN` with `schoolId=null`, expired school `ADMIN` vs teacher, archived/disabled user, disabled feature/plan, malformed body/query/params, CORS evil origin, oversized JSON (>1mb), malformed JSON, unknown route 404, webhook unsigned.
- Do not log full response bodies with tokens or synthetic secrets; store summaries.

## 6. Web Playwright harness

- Install Playwright in a new `frontend/` devDependency when authorized to add tests (audit mode: do not modify repo without permission; can run an external Playwright config pointing at local dev server). Add scripts `test:e2e` and `lint`/`build` expectations.
- Config: start backend (local DB) and `frontend` Vite dev/preview (`npm run build && npm run preview` to include `_headers` checks on local static server that honors them, or verify headers via Cloudflare Pages preview only). Use `storageState` per synthetic role; create via API login once per project.
- Priority specs (from baseline candidates; verify current behavior before asserting):
  1. Auth: login for each role; logout clears tokens/theme; refresh race; colliding `erpId` without `schoolId` gap; `sanitizeRedirect` malicious redirects.
  2. Cross-tenant: with School A admin/teacher/accounts/student, navigate to/URL-substitute School B resource pages (invoice/payment/assignment/notice/user/class) and assert no School B data appears (server should 403/404/empty; UI should show error).
  3. `Settings.jsx`: intercept initial `GET` to return 500, click Save, assert no destructive `PUT` of blanks.
  4. `PaymentVerification.jsx`: inject payment with `screenshotUrl: 'javascript:alert(1)'` (or component test) -> link not raw clickable script.
  5. `Fees.jsx`: select class -> count `/fees/history` requests; assert bounded/deduped behavior and visible error on failed request.
  6. `Attendance.jsx`: calendar fetch fails -> mark/lock disabled or error shown.
  7. Reports filter race: delay earlier response; change filters rapidly; assert table matches final filter.
  8. Blank email/phone UI: clear optional email/phone in profile/admin forms -> no 400 toast; payload omits/undefined.
  9. Prerender hydration: logged out load `/login` and `/user-guide` with console error capture; logged in load same -> no hydration mismatch.
  10. Headers: on authorized staging/preview only, assert CSP/HSTS/XFO/nosniff/Referrer-Policy/Permissions-Policy; locally verify `_headers` file plus local server mapping.
- Mock external providers via route interception or local mock servers; never send real Resend/Cloudinary/Inngest traffic from E2E.

## 7. Mobile verification harness

- Unit (Vitest, existing): add tests for `mobile/src/lib/env.ts` (`__DEV__` false + env unset -> throws, not http; http URL rejected in release), redirect sanitizer helper (must be created/shared), URL validators for `Linking.openURL` sites, `withUpiQueries` plugin execution producing expected `<queries>` config, `feeDocuments.ts` HTML escaping/logoUrl scheme, `csvFiles.ts` filename sanitization, shared contract paths/status enum.
- Config/static: parse `mobile/app.json`, `eas.json`, `.easignore`; compare docs (`docs/mobile/PLAY_STORE_CHECKLIST.md` stale) and record drifts; inspect `mobile/app/` for missing `_layout.tsx` in `(app)/admin/`.
- Emulator/device (Android 11+ / API 30+): build a preview debug APK locally if tooling available (`eas build --local` or `npx expo run:android` when authorized; do not trigger cloud EAS builds or Play uploads without approval). Test deep link `adb shell am start -a android.intent.action.VIEW -d "schoolchakra://login?redirect=//evil.example"`; UPI intent via synthetic `upi://pay` link (no real payment; use UPI test intent if available); offline/reconnect; SecureStore persistence across restart; logout clearing; screenshot/FLAG_SECURE if implemented; `adb backup` behavior with `allowBackup` (on API where applicable) to confirm no backup of secrets.
- Built APK/AAB inspection: `apkanalyzer manifest print`/`aapt2 dump xmltree` for `allowBackup`, `usesCleartextTraffic`, `networkSecurityConfig`, permissions, exported activities/intent filters, `debuggable`; `apksigner verify --print-certs`; strings scan for `http://` dev URLs or secrets in bundle (public VITE/EXPO_PUBLIC vars are not secrets, but dev host leak is a finding).
- Maestro (optional): smoke flows for login, role navigation, attendance, fee invoice view, assignment submit (web+android), notifications; run against local/preview API and synthetic account. Never include real credentials in flows.

## 8. Concurrency and fault-injection harness

- **Bound**: only 5-20 parallel requests, only local or isolated staging with synthetic data, never production, never high-VU load. Stop at first proof of a race; do not escalate into stress.
- Scenarios (see `business-logic-and-finance.md` for detail):
  1. Same invoice: concurrent `recordPayment` + `submitPayment` (UPI) + `verifyPayment` + `deletePayment`.
  2. Same school mixed-case UTR submissions (`utr0001` vs `UTR0001`).
  3. Concurrent `POST /api/billing/orders/:id/simulate` on one synthetic order.
  4. Quota boundary: concurrent `POST /api/users` / `restore` / role-change to STUDENT or TEACHER / bulk import create.
  5. Concurrent `transferPrimary` to two targets.
  6. Concurrent wrong OTP submissions on `verify-old-otp` / `verify-new-otp` to test 5-attempt cap race.
  7. Concurrent overlapping `POST /api/academic-calendar`.
  8. Concurrent `/api/auth/refresh` with same token; Playwright `logout()` racing slow refresh.
  9. Two concurrent outbox publisher claim loops on local DB.
  10. Two `deleteSchool`/`deleteUser` calls or delete vs create child.
- Use a small script (Node `Promise.all` or k6 10 VUs) with unique synthetic IDs; record status distribution, DB final state, constraint errors (SQLSTATE), and lock waits (`pg_stat_activity`/`pg_locks`); restore fixtures in disposable DB.
- **Fault injection** (local/staging only): mock provider failures (Resend, Inngest, Cloudinary), DB transient disconnect, process restart (lost `revokedRefreshJtis`/`contextCache`), publisher crash between mark and retry, billing provider throw in production-like env, upload validation failure, `Settings.jsx` fetch failure. Verify graceful errors (no 500 leak), cleanup, and recovery.

## 9. CI recommendations

No `.github/` or other CI exists at baseline. Recommend (do not commit to repo without user approval) a GitHub Actions workflow set:

1. **PR validation**: per-package install with `npm ci` (backend, frontend, root workspace); `npm run lint` (frontend/mobile), `typecheck` (shared/mobile), `node --test` backend, shared Vitest, mobile Vitest, new frontend Vitest/Playwright smoke.
2. **Postgres integration job**: service container `postgres:16`, `prisma migrate deploy` on fresh DB, run `backend/tests/integration` and parity tests, catalog assertions (FK/index presence), `prisma migrate diff --exit-code` check (verify Prisma 7 CLI syntax).
3. **Frontend E2E job**: build frontend (`npm run build` includes prerender), Playwright against local preview + backend service; upload traces on failure.
4. **Security job**: Gitleaks (full history on push, working tree on PR), Semgrep rules from `assets/semgrep-schoolchakra.yml` (adapt), `npm audit --omit=dev`/OSV-Scanner across all 3 lockfiles, optional CodeQL.
5. **Release gate job**: run `scripts/validate-registry.mjs security/vulnerability-registry.json` and enforce zero open Critical / unaccepted High; ensure secret scan clean and all three lockfiles audited; artifact version/SBOM.
6. **Branch protection**: require checks, disallow force-push to main, require PR review; per repo `AGENTS.md`, commits/pushes only with explicit approval.

Note cost: frontend Playwright + Postgres can be path-filtered; backend/shared/mobile changes trigger affected jobs.

## 10. Dependency, secret, and supply-chain checks

- **Three lockfiles**: root `package-lock.json` (npm workspaces `packages/*` and `mobile`), `backend/package-lock.json`, `frontend/package-lock.json`. Run `npm audit --json`/OSV-Scanner in each directory; summarize advisories by package/severity/fix version; distinguish runtime vs dev; flag reachable critical/high (e.g., in `jsonwebtoken`, `express`, `multer`, `cloudinary`, `exceljs`, `web-push`, `inngest`, `resend`, `prisma`, `react-markdown`, `@react-pdf/renderer`, Expo packages). Do not paste secrets or auth tokens from npm config.
- **High-scrutiny dependencies**: `exceljs ^4.4.0` (older maintenance line, XLSX parse), `multer ^2.1.1`, `multer-storage-cloudinary ^4.0.0`, `express ^5.2.1`, `prisma ^7.8.0`/`@prisma/adapter-pg`, `zod ^4.4.3`, `inngest ^4.28.1`, `resend ^6.51.2`, `web-push ^3.6.7`, `@react-pdf/renderer ^4.5.1`, `react-markdown ^10.1.0`, `expo 58.1.2`/`react-native 0.88.2`. Check for install scripts, typosquats, unused deps, and floating ranges without lockfile pinning. Verify all packages are pinned by lockfiles in deploy (`npm ci`).
- **Secrets hygiene**: `git ls-files frontend/.env` shows tracked `.env` at baseline (**contents intentionally not read**). Owner must inspect contents in a controlled session and decide untrack/rotate if sensitive; scan history with Gitleaks (redacted), check `.gitignore` covers `.env.*` broadly while keeping `.env.example`; verify `.easignore` excludes `backend/`, `frontend/`, `docs/`, `*.md`, `.env*`; check for keystores (`*.jks`, `*.p8`, `*.p12`, `*.key`, `google-services.json`) accidentally tracked; check `skills-lock.json` origins.
- **Container/IaC**: none at baseline; if added later, run Trivy, pin base images, no secrets in images.

## 11. Host, edge, and deployment checks

Owner/read-only dashboard checks (never invent values; mark `Needs Live Check` until verified):

**Cloudflare Pages (`frontend/`)**
- `_headers` live headers: CSP, HSTS, X-Frame-Options/frame-ancestors, nosniff, Referrer-Policy, Permissions-Policy, X-Robots-Tag. Verify preview deployments (`*.pages.dev`) blocked/noindex and access-controlled; SPA fallback (`_redirects` or Pages behavior) and custom 404; HTTPS enforced; build env `VITE_API_BASE_URL` points to production API `https://api...` and no secrets in `VITE_*`.

**Node backend host**
- `NODE_ENV=production`; `trust proxy` (`1` at baseline) matches actual proxy hop count so rate-limit IP keying and `req.ip` are correct (test with expected proxy chain in staging).
- TLS terminates at proxy; API sets HSTS only in production (verify); `DATABASE_SSL_REJECT_UNAUTHORIZED` is not `false` and CA valid; DB not publicly reachable / firewall restricted; backups + PITR enabled.
- Required env present and non-empty (verify names only, not values): `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` (distinct), `INNGEST_SIGNING_KEY`, `INNGEST_EVENT_KEY` (if required), `INNGEST_DEV` unset/false, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `ERROR_REPORTING_WEBHOOK_SECRET`/URL if enabled, Cloudinary credentials, VAPID public/private keys, `API_URL` for keepalive, any CORS overrides. Inspect `backend/src/config/env.js` for names/defaults and any variable that weakens security.
- `NODE_ENV` also affects CORS (`DEV_ORIGINS` allowed only when not production), `simulate` billing blocked in production, cron enabled only in production, error reporting production-only, DummyProvider blocked in production. Confirm none accidentally inverted.
- Replica count/topology: process-local `revokedRefreshJtis`, `featureContextLoader` cache, `express-rate-limit` MemoryStore, cron on every replica, outbox publisher loop per replica. If >1 replica or autoscaling, note behavioral risks (logout/refresh revocation lost, 30s feature cache divergence up to TTL, rate limits per instance, duplicate cron). Ask owner; test two instances locally/staging if practical.
- Graceful shutdown handling `SIGTERM`/`SIGINT`; logging (morgan `dev` in production may be noisy/leaky; check no bodies/tokens/PII logged); error reporting webhook reachable/failing closed.

**External providers (owner-led review, do not access third-party infra directly)**
- Cloudinary: folder `school_erp` ACL/public delivery, upload preset restrictions, allowed formats, transformation/asset cleanup; consider private/signed for sensitive docs.
- Resend: sending domain SPF/DKIM/DMARC, webhook endpoint URL + secret configured, bounce/complaint handling; verify from domain matches product.
- Inngest: cloud mode (not dev), signing/event keys valid, function sync status, retention.
- n8n/Gemini: webhook auth (header/HMAC) and whether the workflow verifies; Gemini data retention/training settings; what PII is forwarded; `Error_Reporting_System.json` full review beyond first 60 lines.
- Google Play: App Signing, Play Integrity, release track, `allowBackup`/cleartext manifest, target API level, permissions declaration.

## 12. Command cookbook (safe subset)

Static/read-only (safe anywhere; never prints `.env`):

```bash
# Repo snapshot (read-only, writes nothing)
node scripts/static-inventory.mjs "/path/to/SchoolChakra"

# Identity and route/flag greps
rg -n "req\.user\??\.(id|userId|role|schoolId)|req\.schoolId" backend/src
rg -n "\$queryRaw|\$executeRaw" backend/src
rg -n "req\.query" backend/src/controllers backend/src/services
rg -n "res\.status\([^)]*\)\.json\(\{\s*error" backend/src
rg -n "algorithms|jwt\.verify|jwt\.sign" backend/src
rg -n "dangerouslySetInnerHTML|innerHTML|eval\(|new Function" frontend/src mobile packages/shared/src
rg -n "window\.open|target=\"_blank\"" frontend/src
rg -n "Linking\.openURL|router\.replace|Linking\.useURL" mobile
rg -n "localStorage|sessionStorage" frontend/src packages/shared/src
git ls-files frontend/.env   # metadata only; do not cat/read contents
```

Test commands (local only; check scripts in each `package.json` first):

```bash
cd backend && npm test          # node --test; may require local env names; never point to prod DB
cd backend && node --test tests/<file>.test.js
npm run shared:test             # root (if script exists; verify package.json)
npm run mobile:test             # root
cd frontend && npm run lint && npm run build   # build runs scripts/prerender.mjs (verify script)
```

Registry validation (bundled):

```bash
node scripts/validate-registry.mjs path/to/security/vulnerability-registry.json
node scripts/static-inventory.mjs "/path/to/SchoolChakra" --out inventory.json
```

Never run as part of an audit without explicit disposable-local confirmation: `prisma migrate reset`, `prisma db push --force-reset`, `seed.js`, `seedDemoSchool.js --reset`, `DELETE /api/schools/:id` on non-local data, any production request beyond approved read-only checks, real email/push sends, shared Cloudinary uploads, active scanners, load tests.

## 13. Maintenance

Update this file when package runners/scripts change, new tests are added (update §2 counts by re-running `static-inventory.mjs`), CI is introduced (replace §9 recommendations with actual workflow descriptions), tools are added/removed, environment variable names change in `env.js`, or hosting topology becomes known. Keep the safety boundaries aligned with `SKILL.md`; never add commands that violate them.
