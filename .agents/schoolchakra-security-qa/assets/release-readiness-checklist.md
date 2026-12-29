# SchoolChakra Release-Readiness Checklist (5-Track Gate)

Complete every checked item with evidence before issuing a verdict. An unchecked or unverified item is **not** a pass. Record evidence references (redacted report paths, CI runs, commands) next to each line. Never test against production except explicitly authorized read-only checks (headers/public pages) and approved synthetic-account smoke checks in writing.

## Engagement metadata

| Field | Value |
|---|---|
| Repository / commit (HEAD) | |
| Baseline commit compared | `0beff4e` (or current baseline) |
| Release/PR under review | |
| Audit date(s) | |
| Audited by | |
| Environment(s) used | static / local / isolated staging / prod read-only (circle) |
| Registry path & validation result | `security/vulnerability-registry.json` — `node scripts/validate-registry.mjs <path>`: PASS/FAIL |
| Authorization / scope note | |

---

## Track 1 — Overall Security Gate

- [ ] Registry validated; totals computed: Critical `__`, High `__`, Medium `__`, Low `__`, Info `__` (Open: `__`).
- [ ] **Zero open `Critical` findings** (verified & open; `FIX_PR_OPEN`/`IN_PROGRESS` count as open).
- [ ] **Zero unaccepted/unmitigated `High` findings** affecting multi-tenant isolation, authentication/session, payment integrity, or minor/student PII. Each remaining High is either `VERIFIED_FIXED` with retest evidence or `ACCEPTED_RISK` with owner, rationale, compensating control, expiry.
- [ ] Secret scan clean on working tree **and** git history (Gitleaks, redacted output); tracked `frontend/.env` issue resolved (untracked or owner-verified public-only with written acceptance) and any exposed secret rotated.
- [ ] All three lockfiles (`package-lock.json`, `backend/package-lock.json`, `frontend/package-lock.json`) audited (`npm audit`/OSV); zero unaddressed reachable critical/high CVEs; any accepted vulnerability documented with compensating control.
- [ ] Baseline backlog `SC-BASE-001..047` reconciled for this commit; no stale `OPEN`/`VERIFIED_FIXED` claims.
- [ ] All reported findings have CVSS + business-impact severity, standards mapping, evidence, and redaction check (§11 of reporting reference).
- [ ] No open `Verified` cross-tenant, auth-bypass, finance-forgery, or privacy finding from any recent PR.
- **Evidence / notes:**

---

## Track 2 — Database & Migrations Gate

> Local/staging clone or disposable Postgres only. Read-only catalog checks on production require explicit written approval.

- [ ] `prisma migrate deploy` succeeds on a **fresh** empty PostgreSQL database with zero errors/warnings (record version, output redacted of connection strings).
- [ ] `prisma migrate deploy` succeeds on a **cloned staging** DB from prior release; upgrade path data preserved (check `20261227190000_split_user_contact_details` backfill and `20261229*` ordering).
- [ ] Catalog matches `schema.prisma` (verify via Prisma migrate diff or catalog queries); `0_init` FK drift resolved by migrations **or** formally tracked in the registry (unresolved drift on financial tables is an open High → NO-GO unless accepted risk).
- [ ] `FeeStructure.schoolId`, `FeeInvoice.schoolId`, `Payment.schoolId`, `ImportJob.schoolId` FKs present (or accepted risk); orphan and `Payment.schoolId <> FeeInvoice.schoolId` checks return 0 rows (or documented remediation plan).
- [ ] UTR uniqueness: `LOWER("utr")` partial unique index (or equivalent normalized constraint) exists in migration **and** deployed DB; concurrent mixed-case UTR test passes with one row.
- [ ] `PaymentTransaction_paymentOrderId_success_key` partial unique index exists and concurrent simulate test produces exactly one `SUCCESS` transaction with clean conflict handling.
- [ ] Row lock (`lockInvoiceForUpdate(tx, invoiceId, schoolId)`) verified inside transactions for every payment/invoice total mutation; concurrent ledger tests pass.
- [ ] Advisory locks (`acquireErpLock`, `assertUserQuotaInTx`) inside same transaction; quota/ERP concurrency tests pass; one primary admin invariant verified (partial unique index or advisory lock).
- [ ] `deleteSchool` / `deleteUser` cascade tests pass on synthetic School A; zero collateral row changes in School B; no orphan PII rows in notification/search/error/import tables (or documented residual risk).
- [ ] Seed safety: `backend/prisma/seed.js` and `seedDemoSchool.js` refuse non-local environments (`NODE_ENV`/host guard + explicit confirmation); no destructive seed invocation exists in deploy hooks/scripts/CI.
- [ ] `DATABASE_SSL_REJECT_UNAUTHORIZED` is not `false` in deployed env (verify name/presence only); DB network exposure/firewall, backups, PITR verified by owner.
- **Evidence / notes:**

---

## Track 3 — Backend API Gate

- [ ] `backend/` `npm test` passes locally (record file/test counts; note exclusions such as parity templates).
- [ ] Real-PostgreSQL integration suite passes (locks, indexes, FKs, raw SQL, cascades, quota, cron query, parity tests wired).
- [ ] `req.validatedQuery` audit clean: every route using `validate({ query })` reads `req.validatedQuery` (not raw `req.query`); grep/audit results recorded; HPP/duplicate-key tests pass.
- [ ] All `$queryRaw*`/`$executeRaw*` sites reviewed: bound parameters or static allowlists only; injection tests on search/reports pass (baseline expected 0 SQLi but re-verify).
- [ ] Every `:id`-style path param validated as UUID (or documented exception) → clean `400`, no Prisma error/500/stack leak.
- [ ] Global error handler path: no direct `res.status(...).json({ error: error.message })` leaking internal errors (or list fixed/remaining).
- [ ] Auth/session tests pass: alg pinning, access/refresh revocation, password reset single-use/enumeration, email-change OTP caps, primary governance, TEACHER scoping, feature gates fail-closed, quotas.
- [ ] Production env verified (names/presence only, via owner/dashboard): `NODE_ENV=production`; `JWT_SECRET` and `JWT_REFRESH_SECRET` distinct & non-empty; `INNGEST_SIGNING_KEY` non-empty; `INNGEST_DEV` unset/false; `RESEND_WEBHOOK_SECRET` non-empty; `ERROR_REPORTING_WEBHOOK_SECRET`/URL as required; Cloudinary/VAPID keys present; `trust proxy` matches hosting hops; `cron.js` timezone intentional.
- [ ] Rate limiter & cache strategy acknowledged: memory `MemoryStore`, `revokedRefreshJtis`, `contextCache` process-local; single-replica confirmed **or** distributed store implemented **or** accepted risk with owner/expiry.
- [ ] Notification pipeline integrated tests pass (outbox claim/retry, Resend Svix states monotonic, audience isolation, template escaping, policy gates); real DB outbox rows verified.
- [ ] Webhook/Inngest endpoint protection: unsigned/invalid signatures rejected in production-like config; `/api/webhooks/resend` raw body before JSON; `/api/inngest` mounted correctly; no rate limit gap accepted unexamined.
- [ ] API matrix (two-tenant × roles) executed with synthetic fixtures; zero cross-tenant regressions open.
- **Evidence / notes:**

---

## Track 4 — Web PWA Gate

- [ ] `frontend/` `npm run lint` passes.
- [ ] `frontend/` `npm run build` passes **including** `node scripts/prerender.mjs` for public routes; hydration smoke test passes (logged-out prerendered and logged-in client render).
- [ ] Live/preview `_headers` (and/or Cloudflare Pages config) verified on authorized staging: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`/`frame-ancestors`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` present and effective; `X-Robots-Tag` on private routes/`*.pages.dev`; CSP tested against app features (PDF/QR/SW/fonts).
- [ ] `frontend/public/serviceWorker.js` `notificationclick` enforces strict same-origin URL; no unvalidated `client.navigate`/`openWindow`; fetch handler does not cache authenticated API responses.
- [ ] XSS/link safety: no raw `href` from API data (`PaymentVerification`); `getSafeHref`/`getSafeRedirectPath` applied; `window.open` uses `noopener,noreferrer`; remote image URL schemes validated; `react-markdown` without `rehype-raw`; JSON-LD escaped.
- [ ] Blank `email`/`phoneNo` `400` bugs fixed across all web callers (or server accepts empty consistently); tests cover.
- [ ] `Settings.jsx` failed-fetch overwrite fixed (Save blocked until successful load; no blank PUT); test passes.
- [ ] `Fees.jsx` fan-out/error swallowing fixed; report filter race fixed; `Attendance.jsx` calendar failure handled; login `schoolId` disambiguation implemented; logout/refresh race fixed; `localStorage`/`sessionStorage` guarded.
- [ ] No third-party runtime asset leaks (`transparenttextures.com` removed/self-hosted; Google Fonts self-hosted or risk accepted); CSP compatible.
- [ ] Playwright smoke suite exists and passes (auth, cross-tenant UI, settings failure, payment link, fee fan-out, reports race, prerender hydration; header assertions on staging).
- [ ] `VITE_API_BASE_URL` production value verified from build artifact/Cloudflare env (points to proper HTTPS API; no dev host leaked); `frontend/.env` handling resolved.
- **Evidence / notes:**

---

## Track 5 — Android Release Gate

- [ ] `packages/shared` typecheck + tests pass (`npm run shared:typecheck`, `npm run shared:test`); pure ES2022/no DOM assumptions verified.
- [ ] `mobile/` typecheck, lint, tests pass (`npm run mobile:typecheck`, `npm run mobile:lint`, `npm run mobile:test`).
- [ ] Release API URL: `mobile/src/lib/env.ts` throws/fails closed when `EXPO_PUBLIC_API_URL` missing or non-HTTPS in `!__DEV__`; unit test covers; built release APK/AAB contains the HTTPS production URL (or none) and no dev `http://` fallback.
- [ ] Android manifest/build hardening verified in built APK/AAB and `app.json`/`expo-build-properties`: `allowBackup: false`, `usesCleartextTraffic: false`, `RECORD_AUDIO` blocked, minimal `<queries>` (no `QUERY_ALL_PACKAGES`), R8/shrink on, `FLAG_SECURE`/screen protection applied to sensitive fee/profile screens or accepted risk.
- [ ] Deep-link/redirect sanitization: `_layout.tsx`/`login.tsx` only navigate to in-app absolute paths; malicious `redirect=//evil.example`, `https://evil.example`, backslash/encoded variants rejected; `publicPaths` includes `/user-guide`.
- [ ] `Linking.openURL` guards at `assignments.tsx`, `PaymentVerification.tsx`, `UpiPaymentModal.tsx` enforce `https:`/expected `upi://pay`; server validates URLs.
- [ ] `mobile/app/(app)/admin/_layout.tsx` guard present (or compensating server enforcement verified for every admin screen call; accepted risk if omitted).
- [ ] `FeeImportStatus` / shared contracts match backend; dead unmounted wrappers (`requestEmailOtp`, `verifyEmailOtp`, device-token push BCR-001) resolved or documented; no runtime calls to unmounted routes.
- [ ] `withUpiQueries` plugin executed in unit test (not substring-only) producing expected `<queries>` manifest config.
- [ ] Token storage/logout verified: SecureStore only on native (no AsyncStorage tokens), logout clears tokens/store/theme, offline/reconnect does not replay non-idempotent mutations, no tokens in logs.
- [ ] Preview APK/AAB built and smoke-tested on Android 11+ device/emulator with synthetic school: login all roles, admin navigation blocked for non-admin (UI + API 403), attendance, fee invoice/UPI flow (no real payment), assignment submit, notifications deep link, offline behavior.
- [ ] Play Store checklist/docs updated (`1.2.0`/versionCode `3` or current) or doc drift tracked.
- **Evidence / notes:**

---

## Accepted-risk register (required for any `CONDITIONAL GO` or accepted High)

| Finding ID | Severity | Risk summary | Compensating control | Owner | Expiry date | Approval reference |
|---|---|---|---|---|---|---|
| | | | | | | |

> Rule: accepted risks cannot include an unmitigated cross-tenant breach, auth bypass, payment forgery, or exposed production secrets without executive/owner written acceptance, and even then the gate verdict must state them prominently. An unverified item is **not** an accepted risk unless it is explicitly accepted with expiry.

## Unverified items (Needs Live Check)

| Item / finding | Why not verified | Required check | Owner to perform | Gate impact |
|---|---|---|---|---|
| | | | | |

## Gate results summary

| Track | Result (`PASS` / `FAIL` / `NEEDS CHECK`) | Blocking IDs / notes |
|---|---|---|
| 1. Security | | |
| 2. Database & Migrations | | |
| 3. Backend API | | |
| 4. Web PWA | | |
| 5. Android | | |

## Final verdict

- [ ] **`GO`** — all five tracks PASS; no open Critical/High blockers; no conditions except optionally documented accepted risks (list them).
- [ ] **`CONDITIONAL GO`** — only formally accepted risks / non-blocking conditions remain; every condition listed with risk ID, compensating control, owner, expiry date, approval reference.
- [ ] **`NO-GO`** — list exact blocking finding IDs and failed track criteria below. Do not soften.

**Blocking finding IDs / failed criteria:**

1.
2.
3.

**Verdict rationale (2-4 sentences):**

**Sign-off:** Name/Role: ____________________  Date: __________  Commit: __________

**Next review date / trigger:** [date or event, e.g., after accepted-risk expiry, new migration, new provider integration]
