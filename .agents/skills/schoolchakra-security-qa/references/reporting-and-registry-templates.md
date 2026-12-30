# Reporting, Severity, Registry, and Release Gates

Use this reference to turn verified evidence into consistent, redacted findings, maintain `security/vulnerability-registry.json` (+ Markdown summary), run retests, and compute the five-track release verdict. Do not publish a finding that violates the redaction rules or lacks evidence.

## Contents

1. [Finding contract](#1-finding-contract)
2. [Finding statuses and verification](#2-finding-statuses-and-verification)
3. [Severity rubric and CVSS](#3-severity-rubric-and-cvss)
4. [Standards mapping](#4-standards-mapping)
5. [Evidence, redaction, and synthetic data rules](#5-evidence-redaction-and-synthetic-data-rules)
6. [SchoolChakra-idiomatic remediation](#6-schoolchakra-idiomatic-remediation)
7. [Persistent vulnerability registry](#7-persistent-vulnerability-registry)
8. [Retest protocol](#8-retest-protocol)
9. [Release-readiness gate](#9-release-readiness-gate)
10. [Report structure and final summary](#10-report-structure-and-final-summary)
11. [Quality checklist before delivery](#11-quality-checklist-before-delivery)
12. [Maintenance](#12-maintenance)

## 1. Finding contract

Every finding emitted by an audit must include all fields below (Markdown template: `assets/finding-template.md`; machine fields in `assets/vulnerability-registry.schema.json`). Use `---` separators or template headings.

| Field | Requirement |
|---|---|
| **ID & Title** | Stable ID `SC-YYYY-NNN` (or `SC-BASE-NNN` reference when reconciling baseline) + concise imperative title, e.g., `SC-2026-001 — Missing transaction and row lock in deletePayment` |
| **Category / Domain** | One of: `Multi-Tenancy`, `Auth/Session`, `RBAC`, `Finance`, `Academic`, `Privacy`, `File/Import`, `Frontend`, `Mobile`, `Notifications`, `Infra/CI`, `Functional/Contract` |
| **Status** | `Verified` \| `Potential (Needs Live Check)` \| `False Positive / Mitigated` \| `Retested — Fixed` \| `Accepted Risk` (pending items may be reported in an appendix, never mixed with verified findings) |
| **Severity & Rationale** | `Critical` \| `High` \| `Medium` \| `Low` \| `Info` + CVSS vector (v3.1 or v4.0) with base score + business-impact modifier and rationale (tenant scope, minor PII, financial ledger, scale) |
| **Standards Mapping** | OWASP Top 10:2021/2025 notes, OWASP API Security Top 10:2023, ASVS v4.0.3/v5.0 target L2, MASVS v2.0 (mobile), CWE ID(s), DPDP Act 2023 technical alignment (if privacy) |
| **Affected Locations** | Exact repo-relative file paths + line numbers (or symbol when lines drift) + HTTP `METHOD /path` + UI component/screen + Prisma model/migration + config file; include baseline commit/current HEAD SHA |
| **Preconditions** | Required role, tenant setup, feature flag/plan, `NODE_ENV`, replica count, config presence (e.g., "admin session; fees feature enabled; single replica; local Postgres") |
| **Controlled Reproduction Steps** | Minimal, deterministic, non-destructive, synthetic School A/B data only (`@example.test`); numbered steps, commands conceptually but no weaponized payloads; stop at first proof |
| **Observed vs Expected** | Redacted request/response: method, path, status, response keys/counts (not full bodies with tokens), DB delta (which synthetic rows changed, counts, invariant broken). State expected secure behavior |
| **False-Positive Check** | What was checked to rule out mitigation: server-side counterpart, DB constraint/index, middleware order, RLS absence, parameterization, client vs server enforcement, owner confirmation; name anything unresolved |
| **Root Cause & Business Impact** | Why it happens (code/design root cause), realistic harm (cross-school leak, over/underpayment, exam/fee integrity, PII of minors, outage, reputation/compliance), who is affected |
| **Recommended Remediation** | Concrete, minimal, root-cause fix aligned with SchoolChakra idioms (§6); list schema/migration, backend, frontend/mobile, docs; note tradeoffs/compatibility |
| **Regression Test** | Exact test file/path to add and case(s) (unit/integration/Playwright/contract) with expected assertion; include adjacent variants |
| **Retest Criteria** | Concrete conditions that prove fix (original failing case passes + listed adjacent cases + existing suites green + registry updated); specify evidence required |
| **Confidence** | `High`/`Medium`/`Low` + justification; `Potential` findings must state what evidence is missing (e.g., live DB FK state, production header check) |

Keep finding narrative tight (roughly 1-2 pages): summary, impact, evidence, root cause, fix, tests. No filler.

## 2. Finding statuses and verification

- **Verified**: deterministic non-destructive reproduction on local or isolated staging with current HEAD, DB constraints understood, false-positive checks done. Only these count toward release gates.
- **Potential (Needs Live Check)**: static evidence but environment-dependent (e.g., production headers, live Postgres index state, provider config). State the exact verification needed and who can perform it.
- **False Positive / Mitigated**: candidate disproven or effectively mitigated by a verified control (downstream authorization check, DB constraint, signing). Record the control and evidence briefly in an appendix/registry; do not inflate report length.
- **Retested — Fixed**: original finding plus regression verification after fix.
- **Accepted Risk**: owner formally accepts with rationale, compensating control, owner name, expiry date; must be listed with those four elements in any `CONDITIONAL GO`.

Registry statuses differ (workflow states): `OPEN`, `IN_PROGRESS`, `FIX_PR_OPEN`, `VERIFIED_FIXED`, `REOPENED`, `ACCEPTED_RISK`, `FALSE_POSITIVE`. Map report status to registry status explicitly.

## 3. Severity rubric and CVSS

### 3.1 Procedure

1. Score with CVSS v3.1 or v4.0 using the environment-appropriate assumptions for SchoolChakra (multi-tenant SaaS holding student/financial data). State the vector string and base score. Do not silently pick higher metrics; justify attack vector, complexity, privileges, user interaction, scope, confidentiality/integrity/availability.
2. Apply the SchoolChakra business-impact modifier below; final severity is the higher of CVSS qualitative rating and modifier-driven severity. Record both.
3. Cap at the evidence: do not rate Critical without a proven or strongly evidenced tenant-takeover/forgery/data-breach path; do not downgrade genuine cross-tenant or minor-PII exposure just because exploitation needs an authenticated role.

### 3.2 Critical (CVSS 9.0-10.0 or platform/cross-tenant breach)

- Cross-tenant read/write/delete of student, financial, or staff records across schools (School A acting on School B data).
- Unauthenticated takeover of `ADMIN`/`SUPER_ADMIN` or platform-wide authentication bypass.
- Forging verified fee/billing payments or bypassing `paymentProcessingService` to gain entitlements/financial credit.
- SQL injection, RCE, SSRF to cloud metadata/credentials (with proven internal reach), production database/JWT/Cloudinary master secret exposure.
- Unauthenticated production webhook forgery causing state/data change (Resend/Inngest when signature not enforced in production).
- Destructive seed run against production (data loss).

### 3.3 High (CVSS 7.0-8.9 or significant single-tenant/minor-PII/financial integrity impact)

- Within-school privilege escalation: `TEACHER` unlocking finalized attendance or retaining access via expired academic years; `STUDENT` accessing staff functions; non-primary managing primary/admin accounts; primary transfer race.
- Horizontal `TEACHER` access to unassigned sections' rosters, attendance, assignments, submissions.
- Missing DB FK constraints on core financial tables (enabling orphan/cross-tenant linkage), fee locking gaps (`deletePayment`, `recordPayment` pending-UPI double collection, mixed-case UTR race).
- Shared/hardcoded default passwords on bulk-created accounts; seeds without env guards on reachable DBs.
- OTP brute-force race bypassing attempt caps; email-change session revocation/alert gaps.
- Release mobile cleartext HTTP fallback; unvalidated deep-link redirect to external scheme; public Cloudinary URLs containing UPI bank screenshots or minors' homework.
- Unauthenticated password-reset enumeration exposing account/PII; reset usable for disabled accounts with impact.
- DNS-rebinding SSRF in Web Push delivery to internal networks; ExcelJS zip-bomb memory DoS reachable pre-auth or by low-privileged user.
- Missing access-token revocation allowing post-logout/reset use for 24h when tied to account takeover or shared-device risk (justify via CVSS).

### 3.4 Medium (CVSS 4.0-6.9)

- Missing web security headers / `Referrer-Policy` with query-string reset/verify tokens; service worker unvalidated `notificationclick`; raw `href` with user-influenced URL; logout vs refresh race + localStorage tokens (as a chain; otherwise evaluate).
- `Settings.jsx` overwrite on failed fetch; blank-email/phone `400` UI breakage; local-TZ metric drift; `ATTENDANCE_LOCKED` on unlock; timezone/calendar validation bypass.
- Resend webhook state regression; outbox stuck-row crash gap; `updatePlanFeature` silent `limitValue` wipe; billing orphan order in production; `Float`/`Decimal` money risk; plan feature cache staleness.
- Missing `admin/_layout.tsx` (API-mitigated); missing rate limiters on secondary endpoints; `ImportJob`/`SearchLog` indefinite PII retention; `ProductionError` redaction gaps; `TEACHER`/`ACCOUNTS` contact over-fetch (if limited to staff emails/phones, not students); `bugQuerySchema` invalid enum; `FeeImportStatus` type drift when causing functional failure.
- Missing `schoolSubscription`/`globalFlag` Zod validation with 500/FK leakage.

### 3.5 Low (CVSS 0.1-3.9)

- Missing `:id` UUID validators causing clean 500/404 exposure without data leak (if error leaks internals, raise to Medium).
- `window.open` missing `noopener,noreferrer`; minor existence oracles (`push/subscribe` 403, global `invoiceNumber` 409); stale docs/comments; dead legacy code; misleading QR; wrong email copy; external `transparenttextures.com` asset (privacy/availability low); `SuperAdminDashboard` `'Standard'` fallback; non-sensitive metadata exposure.

### 3.6 Informational

Hardening opportunities, missing CI/tests, architecture improvements, future DPDP readiness (e.g., `TODO.md` Aadhaar/correspondence-address ideation), documentation drift without runtime impact.

### 3.7 Calibration notes

- Combine related issues only when they share a root cause and fix; cross-reference IDs otherwise. Do not inflate counts by splitting cosmetic variants.
- `Potential (Needs Live Check)` items are not counted as Open in gates, but list them separately; if a live check is required for a gate (e.g., headers), the gate stays unpassed until checked.
- Re-score after reproduction: baseline provisional severities in `baseline-risk-backlog.md` are starting points.

## 4. Standards mapping

Map every finding to the most specific relevant entries; avoid dumping every framework.

- **OWASP Top 10:2021** (note 2025 updates where applicable): A01 Broken Access Control, A02 Cryptographic Failures, A03 Injection, A04 Insecure Design, A05 Security Misconfiguration, A06 Vulnerable Components, A07 Auth Failures, A08 Data Integrity Failures, A09 Logging Failures, A10 SSRF.
- **OWASP API Security Top 10:2023**: API1 BOLA (object level), API2 Broken Authentication, API3 BOPLA (property level — over-fetching), API4 Unrestricted Resource Consumption, API5 BFLA (function level), API6 Unrestricted Access to Sensitive Business Flows (billing/UPI/import), API7 SSRF, API8 Security Misconfiguration, API9 Improper Inventory (legacy/dead routes, unmounted BCR-001), API10 Unsafe Consumption of APIs (Resend/Inngest/Cloudinary/n8n).
- **OWASP ASVS v4.0.3 / v5.0**: target Level 2; cite chapter/requirement IDs where known (V2 Auth, V3 Session, V4 Access Control, V5 Validation, V7 Errors/Logging, V8 Data Protection, V12 Files, V13 API) with descriptive label if exact numbering differs by version.
- **OWASP MASVS v2.0** (Android): MASVS-STORAGE (SecureStore, backup), MASVS-CRYPTO, MASVS-AUTH (deep links, logout), MASVS-NETWORK (cleartext/HTTPS), MASVS-PLATFORM (intents, `Linking`), MASVS-CODE, MASVS-RESILIENCE.
- **CWE** examples: CWE-639 IDOR, CWE-862/863 Missing/Incorrect Authorization, CWE-284 Improper Access Control, CWE-362 Race Condition (concurrent), CWE-367 TOCTOU, CWE-798 Hardcoded Credentials, CWE-521 Weak Password Requirements, CWE-204 Observable Response Discrepancy/Enumeration, CWE-918 SSRF, CWE-1236 CSV Formula Injection, CWE-400/409 Resource Exhaustion/Zip Bomb, CWE-601 Open Redirect, CWE-200/359 PII Exposure, CWE-319 Cleartext Transmission, CWE-384/613 Session Fixation/Insufficient Session Expiration, CWE-330/321 Weak/Reused Crypto Key, CWE-682 Incorrect Calculation, CWE-209 Error Message Info Leak, CWE-444/436? (only if applicable), CWE-79 XSS, CWE-89 SQLi, CWE-22 Path Traversal, CWE-532 Log Info Exposure, CWE-266/269 Privilege Escalation.
- **India DPDP Act 2023 (technical alignment, not legal advice)**: purpose limitation, data minimization, minor data safeguards, retention/erasure, processor (third-party) disclosures, breach readiness. Cite the technical principle, not a claimed legal violation.

## 5. Evidence, redaction, and synthetic data rules

**Always forbidden in reports, logs, registry, commits, or chat:** real school/student/parent/staff names, emails, phones, addresses, real ERP IDs from production, real UTRs, full push endpoints, JWTs or refresh tokens, OTPs, passwords (including literal default passwords), `.env` values, API keys, keystore passwords, database URLs with credentials.

**Required redaction patterns:**

- Tag synthetic/sanitized values: `SCHOOL_A`, `SCHOOL_B`, `USER_A_ADMIN_PRIMARY`, `USER_B_TEACHER_1`, `STUDENT_A1`, `class-A1`, `section-A1-1`, `INVOICE_A1`, `UTR_SYNTH_0001`, emails `<tag>@example.test`.
- HTTP evidence: method, path (with UUIDs replaced by tags), status code, response JSON **key list and counts** (e.g., `200; keys: data, meta; rows=0`), not raw bodies containing tokens. Show only minimal field excerpts when necessary (e.g., `{"amount": 100000}` paise) from synthetic data.
- DB evidence: table, row count delta, key columns changed, invariant comparison (`sum(payments)=... vs invoice.paidAmount=...`), not dumps.
- Command output/transcripts: truncate stack traces, replace paths to secrets, never include full env; if a tool prints a secret accidentally, do not copy it into the report — note the tool output must be rotated/cleaned.
- If production read-only checks were authorized, report header observations (header names/values) and publicly visible static content only, never user data.
- Group real-world exposure separately if found (e.g., owner inadvertently shares a real `.env`): handle privately with owner, do not write values into any file.

**Synthetic fixture requirements** are in `assets/synthetic-tenant-spec.md`. At minimum every reproduction names the fixture tags/rows used and confirms data is synthetic.

## 6. SchoolChakra-idiomatic remediation

Recommend fixes that match existing repo patterns (and `AGENTS.md` rules) instead of generic advice:

**Backend**
- Error handling: extend `AppError` subclasses in `backend/src/utils/AppError.js` (verify path/name) and pass to `next(err)`; never `res.status(...).json({ error: err.message })` for unexpected errors. This preserves global handler masking, `cleanupUploadedFiles`, and `reportError`.
- Express 5 validation: routes using `validate({ query: schema })` must read `req.validatedQuery` (not raw `req.query`). Add Zod schemas for bodies and params (`z.string().uuid()` for `:id`/`:userId`/`:schoolId`/`:jobId`/`:planId`/`:pricingId`) in the matching `backend/src/validators/*Schemas.js`, reusing `zodHelpers.js` and `validate.js`.
- Tenant scope: always derive `schoolId` from `req.user.schoolId`; every query on indirect models must constrain through the parent/join (see ownership matrix in `database-and-tenancy.md`); validate all foreign IDs belong to the same school inside the same transaction as writes.
- Finance: wrap every `FeeInvoice`/`Payment` total-mutating path in `prisma.$transaction` and call `lockInvoiceForUpdate(tx, invoiceId, schoolId)` (`backend/src/utils/invoiceLock.js`); compute remaining due from locked invoice plus all non-rejected payments according to policy; keep integer paise; add `LOWER("utr")` partial unique index via a new Prisma/PostgreSQL migration (dedupe first); enforce `Payment.schoolId = invoice.schoolId` in code and DB; use generated/persisted UPI `tr` per invoice.
- Migrations: additive SQL migrations under `backend/prisma/migrations/<timestamp>_<name>/migration.sql`; never `db push --force-reset`; add missing FKs after cleaning orphans (optionally `NOT VALID` then `VALIDATE CONSTRAINT`), composite indexes, partial unique indexes; run `prisma migrate deploy` on fresh and upgrade paths.
- Quotas/ERP: ensure `assertUserQuotaInTx` and `acquireErpLock` (`pg_advisory_xact_lock`) are called inside the same transaction as create/restore/role-change/imports; add partial unique index for primary admin per school.
- Feature gates/cache: call `invalidateAllFeatureContexts` (or equivalent) after any mutation to features, plans, pricing, plan-features, global flags, overrides, subscriptions, school delete/lifecycle; enforce registry gate authority in `policyEvaluator`; keep core features protected.
- Auth/crypto: pin `algorithms: ['HS256']`; require non-empty distinct `JWT_SECRET`/`JWT_REFRESH_SECRET`; add `pwSig`/`jti` to access tokens or short TTL with revocation check; make `pwSig` check mandatory; use dedicated `OTP_HMAC_SECRET`/`EMAIL_CHANGE_SECRET`; persist revoked refresh token JTIs (DB/Redis) with replica awareness; lock attempts in transactions; uniform reset responses; generic errors.
- Files/uploads: validate content/type safely (magic bytes where feasible), set `resource_type` cleanup, delete assets on entity delete/failure, use authenticated/signed delivery for private files (UPI proofs, homework), don't log full endpoints; mock/sinkhole providers in tests.
- Dates: strict UTC midnight for calendar/attendance/report ranges; explicit `Asia/Kolkata` helpers only for display; test IST `00:00-05:30` window; consistent metric definitions.
- Notifications: monotonic Resend delivery state machine; atomic outbox retry scheduling + reclaim of expired claims; template escaping and CRLF subject sanitization; authoritative event registry gates; redact error reports.
- Tests: place in existing packages (`backend/tests/`, `backend/tests/integration/`, `packages/shared/tests/`, `mobile/tests/`, new `frontend/tests/`); use real Postgres for DB invariants, supertest/fetch for middleware, Playwright for UI, contract tests for route parity. Update `AGENTS.md` when routes/models/tokens/helpers change.

**Frontend**
- Reuse tokens from `frontend/src/styles/tokens.css` and `frontend/src/styles/pdfTokens.js` (no raw hex/arbitrary pixel values); use `useTheme`/shared tokens on mobile.
- Normalize empty strings `""` -> `undefined`/`null` before API calls; validate forms client-side but keep server authoritative.
- Use `getSafeHref`/`getSafeRedirectPath` (`sanitizeRedirect.js`) for all links/redirects; add `rel="noopener noreferrer"`; validate remote image URL schemes; avoid `dangerouslySetInnerHTML`.
- Guard `localStorage`/`sessionStorage` with try/catch; cancel refresh on logout; single-flight 401 handling; preserve SSR prerender safety (`typeof window !== 'undefined'`, no hydration mismatch).
- Replace external runtime assets with self-hosted; add security headers in `frontend/public/_headers` with CSP tested against app; fix service worker origin check.
- Keep currency conversions explicit (paise/INR/billing units); add empty/error states for failed fetches (no destructive save).

**Mobile / shared**
- Put pure logic/types/API/tokens in `packages/shared/src/` (ES2022 only, no DOM/Node/`Intl` assumptions).
- Enforce HTTPS release URLs in `mobile/src/lib/env.ts` (throw when missing/non-https in `!__DEV__`); add redirect sanitizer to `_layout.tsx`/`login.tsx`; validate schemes for `Linking.openURL` and `upi://pay`; add `admin/_layout.tsx`; harden `app.json`/`expo-build-properties` (`allowBackup: false`, `usesCleartextTraffic: false`, `FLAG_SECURE` where appropriate); execute `withUpiQueries` test.
- Keep shared contracts in sync (`FeeImportStatus`, endpoint paths); remove or implement dead wrappers; add contract tests.

## 7. Persistent vulnerability registry

### 7.1 Location and format

- Store `security/vulnerability-registry.json` and `security/VULNERABILITY_REGISTRY.md` (summary table) in the audited repository **when authorized to write**; otherwise in the engagement output directory (e.g., `audit-output/security/vulnerability-registry.json`). Never modify repo files during a read-only audit without asking.
- JSON schema: `assets/vulnerability-registry.schema.json`; validate with `node scripts/validate-registry.mjs <path>` (bundled). The schema is intentionally strict for required fields; optional fields may be added per finding in `notes` or extension if needed, keep backward-compatible.
- Top-level shape: `schemaVersion`, `project`, `baseline`, `updatedAt`, `findings[]`.

### 7.2 Required per-finding fields

| Field | Type | Notes |
|---|---|---|
| `id` | string | `SC-YYYY-NNN` (new) or `SC-BASE-NNN` for baseline reconciliation; unique, immutable |
| `title` | string | concise |
| `domain` | enum | same categories as §1 |
| `severity` | enum | `Critical`, `High`, `Medium`, `Low`, `Info` (final, post-modifier) |
| `cvss` | object/string | vector + base score + optional modifier note; for Info use `"N/A"` or omit metrics via null |
| `cwe` | array of strings | e.g., `["CWE-639"]` |
| `owasp` | array of strings | e.g., `["API1:2023","A01:2021"]` (plus ASVS/MASVS in `standards` optional field or notes) |
| `status` | enum | `OPEN`, `IN_PROGRESS`, `FIX_PR_OPEN`, `VERIFIED_FIXED`, `REOPENED`, `ACCEPTED_RISK`, `FALSE_POSITIVE` |
| `discoveredAt` | ISO date/date-time | when originally found/verified |
| `discoveredCommit` | string | commit SHA (or `0beff4e` for baseline) |
| `affectedPaths` | array of strings | repo-relative paths (optionally `path:line`) |
| `affectedEndpoints` | array of strings | e.g., `DELETE /api/fees/payment/:id` |
| `owner` | string | accountable owner (name/role/team; `unassigned` if unknown) |
| `targetSlaDate` | ISO date | computed from discovery/severity SLA unless fixed already |
| `retestCommit` | string or null | commit where retested/fixed/closed |
| `regressionTestPath` | string or null | path to added automated test (required when `VERIFIED_FIXED`) |
| `environmentVerified` | enum | `static`, `unit`, `local_db`, `staging` (highest level reached; `static` only for static-only items) |
| `notes` | string | evidence summary, false-positive control, accepted-risk rationale/expiry/compensating control, baseline reference |

Optional extended fields (allowed by schema if defined): `standards` (object/list), `retestEvidence`, `acceptedRisk` object `{owner, rationale, compensatingControl, expiresAt}`, `baselineRef`.

### 7.3 Lifecycle rules

```text
OPEN -> IN_PROGRESS -> FIX_PR_OPEN -> VERIFIED_FIXED
  \-> ACCEPTED_RISK (requires acceptedRisk fields + expiry)
  \-> FALSE_POSITIVE (requires mitigation check evidence)
VERIFIED_FIXED -> REOPENED (regression)
REOPENED -> IN_PROGRESS -> ... -> VERIFIED_FIXED
```

- `VERIFIED_FIXED` requires `retestCommit`, `regressionTestPath`, and `environmentVerified` at least `unit` or `local_db` as appropriate; a fix PR without retest is `FIX_PR_OPEN`.
- `ACCEPTED_RISK` requires owner, rationale, compensating control, expiry date; review on expiry.
- `FALSE_POSITIVE` requires `notes` stating why (verified control + evidence).
- SLA targets (from verification/discovery date): Critical 24-72 hours and release-blocking; High 7 days; Medium 30 days; Low 90 days/backlog; Info best-effort. `targetSlaDate` records due date; report overdue open items.

### 7.4 Baseline reconciliation

Each audit run reconciles all 47 `SC-BASE-*` items: run reverify checks for touched items; update statuses honestly. Newly discovered versions of a baseline issue can reuse `SC-BASE-NNN` as `baselineRef` on a new `SC-YYYY-NNN` finding or keep the baseline item open with updated evidence — choose one convention per engagement and document it in `notes`. Never leave stale "verified" claims after relevant code changes.

### 7.5 Markdown summary

`security/VULNERABILITY_REGISTRY.md` contains: header (repo, current HEAD, last audit date, registry validator result), counts by severity/status, a summary table (`ID | Severity | Status | Domain | Title | Owner | SLA | Retest commit | Regression test`), accepted risks table, and reconciliation note for `SC-BASE-*`. Generate/update alongside JSON so humans can review in PRs.

## 8. Retest protocol

For every claimed fix:

1. **Original case**: re-run the exact failing reproduction on the fix commit in the same environment class (local or isolated staging) with synthetic data; record pass evidence.
2. **Adjacent variants**: rerun boundary/bypass variants relevant to the fix:
   - casing/whitespace/encoding (UTR casing, email trim, redirect encodings);
   - concurrency (parallel requests for races, replays/idempotency);
   - other roles/tenants (all 5 roles + role in School B, `SUPER_ADMIN` null context, expired school, disabled feature);
   - archived/inactive/expired states and past-year assignments;
   - negative inputs still rejected cleanly (no new 500/leak).
3. **Regression test**: confirm automated test added in the right package and fails on parent commit/without fix where practical; `regressionTestPath` recorded.
4. **Suites**: run relevant test commands — backend `npm test` (+ integration with real DB), shared `npm run shared:test`, mobile `npm run mobile:test`/typecheck/lint, frontend `npm run lint` + `npm run build` (includes prerender) and new frontend tests; record commands/results. Do not claim suite passed without running.
5. **Docs/contracts**: confirm `AGENTS.md`/HLD/docs updated when routes/models/contracts changed; check no doc drift introduced.
6. Update registry status, `retestCommit`, `regressionTestPath`, `environmentVerified`; if regression found, set `REOPENED` with evidence and block gate.

## 9. Release-readiness gate

Compute only after completing all five tracks using `assets/release-readiness-checklist.md`. Summary of objective criteria:

| Track | Must-pass criteria |
|---|---|
| **1. Security** | Zero open `Critical` findings (verified); zero unaccepted/unmitigated `High` findings affecting multi-tenant isolation, auth, payment integrity, or minor PII; secret scan clean including resolution of tracked `frontend/.env`; all three lockfiles free of unaddressed reachable critical/high CVEs (documented risk acceptance otherwise) |
| **2. Database & Migrations** | `prisma migrate deploy` succeeds on fresh and cloned staging DB; `0_init` FK drift resolved or formally tracked in registry with accepted risk (baseline expects resolution before GO); `LOWER("utr")` (or equivalent) and `PaymentTransaction` partial unique indexes verified in real DB; zero unguarded destructive seed scripts in deploy hooks/commands |
| **3. Backend API** | Backend tests + real-DB integration suite passing; `req.validatedQuery` audit clean; production env flags verified by name/presence (`NODE_ENV=production`, signing/webhook secrets, DB SSL verify, `INNGEST_DEV` unset); limiter/cache multi-replica strategy acknowledged (accepted risk if single-process limits) |
| **4. Web PWA** | `npm run build` (including `scripts/prerender.mjs`) and `npm run lint` clean; `_headers`/live headers include CSP, HSTS, X-Frame-Options/frame-ancestors, nosniff, Referrer-Policy, Permissions-Policy; `serviceWorker.js` origin check fixed; blank email/phone 400 bugs fixed; Playwright smoke suite passing |
| **5. Android** | `packages/shared` + `mobile` typecheck/lint/test passing; `EXPO_PUBLIC_API_URL` HTTPS enforced in release; `allowBackup: false`, `usesCleartextTraffic: false`, deep-link sanitization, `Linking.openURL` guards, `admin/_layout.tsx`, `FeeImportStatus` parity verified; `withUpiQueries` plugin executed in test; preview APK/AAB smoke-tested on Android 11+ emulator/device with synthetic school |

**Verdicts**

- **`GO`**: all five tracks pass; no open Critical/High blockers; any accepted risks listed (even for GO, usually none or low only).
- **`CONDITIONAL GO`**: only explicitly accepted risks or non-security-blocking conditions remain. List each: risk ID, compensating control, owner, expiry date; conditions must be documented in the registry with `ACCEPTED_RISK`. Never use "conditional" to excuse an unverified gate — if a gate was not run, it is not passed.
- **`NO-GO`**: any failed track criterion or open blocking finding. List exact blocking finding IDs and the failed gate/check. Do not soften with narrative.

Include in the gate output: current HEAD SHA, audit date, environment(s) used, registry validation result, evidence sources per track, and exact unverified items (marked `Needs Live Check` — cannot be counted as pass).

## 10. Report structure and final summary

Suggested report skeleton:

1. **Header**: engagement scope, current HEAD/branch, baseline comparison, date(s), environment(s) (static/local/staging/prod-read-only), tester/agent, authorization note, tool versions.
2. **Executive summary**: overall verdict (if gate run) or audit posture, counts by severity and status, top risks in business terms, baseline delta (new/fixed/reopened), key limitations/uncertainties.
3. **Scope & methodology**: routes/modules covered, test layers executed, synthetic fixtures, constraints honored (no prod writes, etc.), what was not tested and why.
4. **Baseline reconciliation**: table of SC-BASE-001..047 statuses (only changed/verified rows detailed) and any new items.
5. **Findings**: verified findings ordered by severity; each using `assets/finding-template.md`; keep evidence minimal and redacted; cross-reference related findings/candidates.
6. **Potential (Needs Live Check) appendix**: items requiring owner/dashboard/live DB checks with exact steps and risk if confirmed.
7. **False positives / mitigated appendix**: brief candidate -> control -> evidence.
8. **Remediation roadmap**: ordered by severity and dependency; group quick wins, release blockers, structural fixes (migrations, auth model, test infrastructure).
9. **Verification & regression plan**: tests to add, commands, environment requirements, retest checklist.
10. **Release readiness**: five-track table with pass/fail/needs-check and final `GO` / `CONDITIONAL GO` / `NO-GO` with blocking IDs or accepted-risk register.
11. **Registry artifacts**: paths to JSON/Markdown registry and validator command/result.
12. **Appendix**: synthetic fixture map, route/authorization matrix summary (link to CSV), command log references, glossary.

Final chat summary for the user: concise — what was reviewed, key verified findings (IDs/severity), potential items needing live confirmation, verdict, registry/report paths, and next steps. Do not paste secrets or full exploit detail unnecessarily.

## 11. Quality checklist before delivery

- [ ] Every `Verified` finding has a deterministic synthetic reproduction, observed vs expected, DB/response evidence, and false-positive check.
- [ ] Severity includes CVSS vector/base score + business modifier; rubric consistent.
- [ ] Each finding has standards mapping (at least OWASP API/Top10 + CWE; ASVS/MASVS where relevant).
- [ ] Affected paths/lines verified on current HEAD (not copied from baseline without checking).
- [ ] No secrets, real PII, tokens, OTPs, default passwords, `.env` contents, full push endpoints in output.
- [ ] All baseline items touched by code changes reconciled; registry passes validator; statuses/SLA/owner honest.
- [ ] Remediation follows SchoolChakra idioms and includes regression test path + retest criteria.
- [ ] Gate computed across all five tracks with unverified items marked; verdict matches criteria.
- [ ] Docs drift reported separately; no invented environment facts.
- [ ] Limitations/uncertainties preserved (e.g., live DB state, provider dashboards, replica count).

## 12. Maintenance

Update this reference when finding schema fields, statuses, severity policy, standards versions, registry schema, SLA, gate criteria, or report template change. If the registry schema changes, update `assets/vulnerability-registry.schema.json`, `scripts/validate-registry.mjs`, and this file together, and note migration for existing registries.
