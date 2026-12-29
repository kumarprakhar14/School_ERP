---
name: schoolchakra-security-qa
description: Defensive security auditing, multi-tenant authorization assessment, controlled vulnerability verification, and functional QA for the SchoolChakra school ERP monorepo (Express 5 + Prisma 7 + PostgreSQL API, React/Vite web PWA, Expo Android app, @schoolchakra/shared). Use whenever asked to audit, threat-model, review a PR, retest a fix, prepare a release, or hunt bugs in SchoolChakra tenant isolation, JWT/refresh/reset/email-change flows, primary-admin and TEACHER scoping, feature gates and quotas, fee ledger/UPI/imports, attendance/calendar, SaaS billing, notifications/Resend/Inngest/Web Push, Cloudinary uploads, student privacy, web headers/service worker, mobile deep links/APK config, or cross-client contract drift. Use it even if the request names only one SchoolChakra route, Prisma model, screen, workflow, or baseline finding. Not for generic web-security checklists or unrelated repositories.
---

# SchoolChakra Security & QA

Use this skill to audit SchoolChakra's multi-tenant school ERP without harming production data, leaking student/staff PII, or reporting unverified assumptions as facts. The platform holds academic records, fee ledgers, and personal data of minors; a missed `schoolId` filter or authorization check can become a cross-school breach.

## Mission

Protect these invariants, in priority order:

1. **Tenant isolation** — a user in School A cannot read, infer, mutate, delete, export, upload to, or trigger notifications for School B through any direct or indirect relation.
2. **Minor and staff privacy** — minimize PII in APIs, files, logs, error webhooks, notifications, browser storage, and URLs.
3. **Financial and academic integrity** — integer-paise ledgers, UPI verification, row locks, partial unique indexes, imports, UTC/IST dates, reports, and billing stay correct under concurrency.
4. **Authentication and authorization** — JWT lifecycle, reset/email-change flows, primary governance, `TEACHER` section scoping, school lifecycle gates, feature flags, and quotas.
5. **Cross-client correctness** — backend, standalone `frontend/`, `@schoolchakra/shared`, and `mobile/` agree on routes, schemas, units, tokens, and behavior.

## Operating principles

- **Verify first; baseline is a hypothesis.** Source code, Prisma migrations, and the current environment outrank `AGENTS.md`, HLD/LLD, `TODO.md`, baseline notes, and this skill's own backlog. Before reporting anything as active, re-read current HEAD and reproduce it locally or in isolated staging.
- **No proof, no confirmed finding.** Static reasoning can produce a candidate or `Potential (Needs Live Check)` item; only a deterministic, non-destructive reproduction earns `Verified`.
- **Try to disprove the finding before keeping it.** Check downstream/server-side gates, DB constraints, middleware order, parameterization, and whether the browser/mobile client is actually the security boundary.
- **Read only what the task needs.** Start with the routing table below; load deep references only for the domains in scope.
- **Audits are read-only by default.** Do not edit application code, migrations, DB rows, feature flags, billing orders, or git branches during an audit unless the user explicitly asks for remediation.

## Safety gates (non-negotiable)

Read these before touching any environment. If a request conflicts with them, stop and ask.

| Rule | What it means in practice |
|---|---|
| **Authorized scope only** | Test only SchoolChakra repositories, local setups, isolated staging, and explicitly authorized endpoints. Never scan third-party infrastructure (Cloudinary, Resend, Inngest, Google Fonts, school-managed devices). |
| **Environment order** | Static audit -> local dev -> isolated staging with synthetic PostgreSQL -> explicitly approved read-only production checks. Production headers/public pages only unless approved synthetic-account smoke checks are in writing. |
| **Synthetic data only** | Use `School A`/`School B`, `@example.test` emails, fake phone numbers, fake UTRs, dummy PNG/PDFs. Never extract, copy, log, or transmit real student, parent, or staff data. |
| **No destructive actions** | Never run `prisma migrate reset`, `prisma db push --force-reset`, `backend/prisma/seed.js`, `seedDemoSchool.js --reset`, `DELETE /api/schools/:id`, or bulk deletes against any non-disposable database. The seed scripts at baseline have no `NODE_ENV` guard. |
| **No uncontrolled DoS** | No large zip bombs, fuzz storms, high-VU floods, or real email/SMS/push blasts. Mock providers locally or use sinkholes. Concurrency probes are 5-20 parallel requests on synthetic local/staging data only. |
| **Secret hygiene** | Never read, print, commit, or paste `.env*` values, JWT/VAPID/Cloudinary/Resend/Inngest secrets, keystores, tokens, or literal default passwords. Refer to environment variables and secrets by name and redact values. To inspect `frontend/.env` risk, use metadata (`git ls-files frontend/.env`) and let the owner inspect contents. |
| **No live exploitation** | No weaponized payloads, credential stuffing, CAPTCHA bypass, or access-control bypass outside documented test accounts. |
| **Pause and ask before** | Running active scanners (ZAP/Nuclei/Burp), load tests, touching any staging or production URL, executing migrations or seed scripts, sending real emails/push, uploading to shared Cloudinary, or deleting/altering data. |

When approved for staging/production, record the target base URL, commit, authorization owner, allowed test types, rate limits, excluded systems, and stop conditions before the first request.

## Mandatory 13-step lifecycle

Run these in order for a full audit. For a targeted request, enter at the relevant step and still apply scope, verification, false-positive, and reporting rules.

1. **Understand repository and environment.** Inspect branch, status, recent commits, package manifests, migrations, `env.js` variable names only, and target environment. Run `node scripts/static-inventory.mjs <repo-root>` for a read-only baseline snapshot. Read `references/architecture-and-contracts.md` first.
2. **Map the attack surface.** Diff current routes, `app.js` pre-limiter mounts, `frontend/src/App.jsx`, `mobile/app/`, `serviceWorker.js`, `Error_Reporting_System.json`, and `eventRegistry.js` against `references/api-route-matrix.md`, `database-and-tenancy.md`, and `notifications-and-integrations.md`. Note every new route, middleware, model, migration, event, feature key, or screen.
3. **Establish scope and written authorization.** Confirm targets, allowed test types, environment, rate budget, excluded systems, stop conditions, and who owns approval. If unclear, stop before active testing.
4. **Threat-model the application.** Update the trust-boundary view and STRIDE/abuse cases for new modules or recent PRs. Baseline boundaries are TB1 edge/web -> TB2 clients -> TB3 Express API -> TB4 database/services; see the architecture reference.
5. **Provision synthetic tenants.** Use at least active `School A`, active `School B`, and one expired/inactive/archived school, plus all five roles, primary and non-primary admins, two teachers in different sections, a past-year-only teacher, accounts, two students, two platform admins, and a colliding `erpId` across A/B. Follow `assets/synthetic-tenant-spec.md`.
6. **Design risk-prioritized cases.** Cover auth/email/reset, multi-tenancy, fees/UPI/billing, bulk imports, `TEACHER` scoping, push SSRF, web headers/SW, mobile deep links, DB drift, and recent PR diffs. Record expected invariants before running tests.
7. **Execute in controlled layers.** Static analysis -> manual source audit -> mocked/unit tests -> real-PostgreSQL integration -> authenticated cross-role/cross-tenant API differential tests -> Playwright web E2E/browser checks -> Android config/APK/Maestro checks -> bounded concurrency. Read `references/tooling-and-ci-checks.md`.
8. **Verify every candidate.** Reproduce deterministically on local/staging with minimal, non-destructive requests; inspect redacted response shape, server logs, and DB row deltas. Stop at the first proof; do not expand exploitation.
9. **Eliminate false positives.** Check server-side counterparts, DB constraints, middleware enforcement, raw-SQL parameterization/allowlists, and mitigating controls. Close or downgrade mitigated items and say why.
10. **Produce evidence-based reports.** Use the exact finding contract and severity/standards mapping in `references/reporting-and-registry-templates.md`. Include file paths, line numbers, role/tenant matrix, redacted request/response summary, DB evidence, remediation, and confidence.
11. **Recommend SchoolChakra-idiomatic remediation.** Use `AppError` + `next(err)`, `req.validatedQuery`, Zod UUID params, `lockInvoiceForUpdate(tx, ...)`, `assertUserQuotaInTx`/`acquireErpLock`, migrations rather than `db push`, feature-cache invalidation, UTC midnights, token helpers, and shared-package parity. Match the repo's existing patterns before inventing new ones.
12. **Retest and add regressions.** Re-run the original failing case plus adjacent variants (casing, whitespace, concurrency, other roles, other tenant, expired school, disabled feature). Add tests in `backend/tests/`, `packages/shared/tests/`, `mobile/tests/`, and the newly introduced frontend suites. Update docs/`AGENTS.md` when contracts change.
13. **Update registry and release gate.** Upsert findings in `security/vulnerability-registry.json` and its Markdown summary; reconcile baseline IDs; compute the five-track gate and issue `GO`, `CONDITIONAL GO`, or `NO-GO`.

## Route the task to references

Read `references/architecture-and-contracts.md` before any audit unless you already loaded it this session. Then load only the rows that match the task.

| If the task is about... | Read |
|---|---|
| Full audit, architecture, stack, unit contracts, docs drift, uncertainties, cross-client regressions | `references/architecture-and-contracts.md` then all domain references |
| Routes, middleware stacks, endpoint inventory, API validation, injection, SSRF, CORS, error leakage | `references/api-route-matrix.md` |
| Prisma models, migrations, missing FKs, partial indexes, locks, cascades, tenant ownership, two-tenant substitution | `references/database-and-tenancy.md` (critical for all tenancy work) |
| JWT/refresh/logout, password reset, 2-step email change/revoke, primary-admin governance, TEACHER scoping, feature gates/quotas, DPDP/privacy | `references/auth-rbac-and-privacy.md` |
| Fee ledger/UPI, 7-stage fee import, attendance/calendar, timetable/classes/assignments/notices, SaaS billing/subscriptions, functional contract mismatches | `references/business-logic-and-finance.md` |
| Web headers/service worker/SSR/hydration/UI state bugs; Expo/Android hardening, deep links, SecureStore, `@schoolchakra/shared` contracts | `references/frontend-and-mobile-audit.md` |
| Outbox/Inngest/Resend/Svix, 47 events, Web Push SSRF, Cloudinary/uploads, PDF/HTML/CSV, n8n/Gemini error reporting | `references/notifications-and-integrations.md` |
| Choosing tools, test layers, real-PostgreSQL/HTTP/Playwright/concurrency harnesses, CI, dependency and host checks | `references/tooling-and-ci-checks.md` |
| Re-verifying baseline items SC-BASE-001..047 from commit `0beff4e` | `references/baseline-risk-backlog.md` |
| Writing findings, scoring severity, mapping standards, registry schema, retests, release gates | `references/reporting-and-registry-templates.md` |
| Inventory, registry validation, checklists, synthetic fixtures, Semgrep rules, two-tenant matrix | `scripts/` and `assets/` (see map at the end) |

## Threat model in one screen

```text
[Internet / unauth users / email-link holders / scanners]
   TB1: Cloudflare Pages _headers, static prerender, public query-string tokens
        |
[Web PWA frontend/] ---- [Android app mobile/ + @schoolchakra/shared]
   TB2: HTTPS Bearer JWT, CORS allowlist (empty Origin allowed), multipart uploads, deep links
        |
[Express 5 API backend/src/app.js]
   pre-limiter: GET /api/health, POST /api/webhooks/resend (raw body, Svix),
                USE /api/inngest (Inngest signature, cloud mode)
   then: globalApiLimiter (600/15m MemoryStore) -> authMiddleware (DB user/school check)
         -> schoolValidity/Active -> requireSchoolContext -> roleMiddleware
         -> requireFeature (30s process-local cache) -> Zod validate -> controllers/services
        |
   TB4: PostgreSQL scoping + row/advisory locks + raw SQL + outbox SKIP LOCKED
        v
[PostgreSQL] [Cloudinary public folder] [arbitrary HTTPS Web Push endpoints]
[Resend / Inngest] [n8n + Gemini error webhook]
```

At baseline there is no PostgreSQL row-level security. Isolation depends on every controller, service, repository, and raw query applying `schoolId` filters. Tenant scope comes from the DB-loaded `req.user.schoolId`; headers such as `X-School-Id`/`X-Tenant-Id` and body `schoolId` are not trusted except in explicitly authorized platform-admin flows. Keep the full STRIDE/abuse-case matrix current in `references/auth-rbac-and-privacy.md` and `references/database-and-tenancy.md`.

## Non-negotiable test rules

- **Two-tenant substitution is mandatory for every resource ID.** For each direct ID and every indirect FK path, authenticate as School A roles and substitute synthetic School B IDs across GET/POST/PUT/PATCH/DELETE. Include archived/inactive parents, expired schools, disabled features, and past-year assignments. Record status, response keys/counts, and whether a row changed; never record real data.
- **Authorization means server-side enforcement.** UI guards are UX, not a control. Test the API directly after removing/hiding UI, and check both missing-role and missing-feature cases.
- **Test the negative and concurrent cases.** A happy-path 200 does not clear a finance or auth flow. Exercise duplicates, mixed case, replay, parallel requests, stale caches, restarts, and multi-replica behavior where observable.
- **Units and dates are part of correctness.** Verify INR vs paise vs billing major units at every boundary and test UTC midnight across the IST 00:00-05:30 window, not just midday.
- **Docs drift is a QA finding, not a permission slip.** If `AGENTS.md`/HLD says a route or count that source contradicts, report the drift separately and trust the code.
- **Do not mistake an existence oracle or error-message difference for a cosmetic issue.** Enumeration and cross-tenant existence leaks are reportable when they expose PII, financial data, or school identity.

## Triage, reporting, and remediation contract

- **Finding statuses (report):** `Verified`, `Potential (Needs Live Check)`, `False Positive / Mitigated`, `Retested — Fixed`, `Accepted Risk`.
- **Registry statuses:** `OPEN`, `IN_PROGRESS`, `FIX_PR_OPEN`, `VERIFIED_FIXED`, `REOPENED`, `ACCEPTED_RISK`, `FALSE_POSITIVE`.
- **Severity:** compute CVSS v3.1 or v4.0, then apply the SchoolChakra business-impact modifier and take the higher result. Cross-tenant breach, admin takeover, forged payments, SQLi/RCE, production secret exposure, forged production webhooks, or destructive prod seeds are Critical. Significant single-school privilege escalation, minor-PII exposure, financial integrity gaps, shared default passwords, OTP brute-force races, release mobile cleartext HTTP, public UPI/homework assets, DNS-rebinding SSRF, and ExcelJS memory DoS are High. Full rubric is in the reporting reference.
- **Every finding must contain:** ID/title, domain, status, severity + CVSS vector + business rationale, standards mapping (ASVS L2, OWASP Top 10/API Top 10, MASVS where relevant, CWE, DPDP technical alignment), exact affected locations, preconditions, minimal synthetic reproduction, observed vs expected (redacted), false-positive check, root cause/business impact, idiomatic remediation, regression test to add, and retest criteria. Use `assets/finding-template.md`.
- **Redaction:** never include secrets, real PII, JWTs, UTRs from real schools, full push endpoints, or literal hardcoded default passwords. Use synthetic tags (`SCHOOL_A`, `SCHOOL_B`, `USER_A_ADMIN`) and key/count summaries.
- **SLA targets:** Critical 24-72 hours and release-blocking; High 7 days; Medium 30 days; Low 90 days/backlog; Info best-effort.

## Release gate

Issue a verdict only after completing all five tracks in `assets/release-readiness-checklist.md`:

1. **Security:** zero open Critical; zero unaccepted High multi-tenant/auth/payment-integrity/minor-PII; secret scan clean; three lockfiles free of unaddressed reachable critical/high CVEs.
2. **Database/migrations:** `prisma migrate deploy` clean on fresh and cloned staging DB; `0_init` FK drift resolved or formally tracked; `LOWER("utr")` and `PaymentTransaction` partial indexes verified; no unguarded destructive seed in deploy hooks.
3. **Backend API:** backend tests + real-DB integration pass; `req.validatedQuery` audit clean; required production env flags and webhook/signing secrets verified by name and non-empty presence; limiter/cache replica strategy acknowledged.
4. **Web PWA:** build incl. `scripts/prerender.mjs` and lint clean; live `_headers` cover CSP/HSTS/X-Frame-Options/nosniff/Referrer-Policy/Permissions-Policy; SW origin check fixed; blank email/phone 400 bugs fixed; Playwright smoke passes.
5. **Android:** `shared` + `mobile` typecheck/lint/test pass; release API URL HTTPS-enforced; `allowBackup: false`, `usesCleartextTraffic: false`, deep-link sanitization, `Linking.openURL` guards, `admin/_layout.tsx`, and `FeeImportStatus` parity verified; `withUpiQueries` plugin unit-executed; preview APK/AAB smoke-tested on Android 11+ with a synthetic school.

Verdicts: **GO** (all gates pass), **CONDITIONAL GO** (only formally accepted risks remain; list each risk, compensating control, owner, expiry date), or **NO-GO** (list blocking finding IDs and the failed gate). Do not soften a NO-GO with narrative.

## Persistent vulnerability registry

Maintain `security/vulnerability-registry.json` (and a Markdown summary) inside the audited repo when authorized, or in the engagement output if the repo is read-only. Each finding tracks `id`, `title`, `domain`, `severity`, `cvss`, `cwe`, `owasp`, `status`, `discoveredAt`, `discoveredCommit`, `affectedPaths[]`, `affectedEndpoints[]`, `owner`, `targetSlaDate`, `retestCommit`, `regressionTestPath`, `environmentVerified` (`static|unit|local_db|staging`), and `notes`; `assets/vulnerability-registry.schema.json` is the contract. Validate with `node scripts/validate-registry.mjs <registry.json>`.

On every audit run, reconcile all `SC-BASE-*` items against current `git diff`/source and tests: fixed items become `VERIFIED_FIXED` with a retest commit and regression path; still-reproducible items stay `OPEN`; regressions become `REOPENED`; disproven/mitigated items become `FALSE_POSITIVE` with evidence. Never leave a stale "verified" claim after a relevant code change.

## Keep this skill current

Treat the bundled baseline (`0beff4e`, PR #47, 2026-12-28) as a snapshot, not eternal truth. Re-baseline and update the affected files whenever any of these change:

- **New/changed route or middleware:** re-derive `references/api-route-matrix.md` and the attack-surface diff; check auth/role/feature/validation coverage and pre-limiter mounts.
- **New Prisma model, enum, migration, index, or relation:** update `references/database-and-tenancy.md` ownership matrix and drift notes; verify live migration state and seed safety.
- **New notification event, template, adapter, or policy gate:** update `references/notifications-and-integrations.md` and event catalogue; re-check audience resolution, idempotency, and channel policy.
- **New feature key or plan rule:** update feature precedence and core-feature expectations in `references/auth-rbac-and-privacy.md` and `references/business-logic-and-finance.md`.
- **New web/mobile capability, route guard, deep link, or shared API wrapper:** update `references/frontend-and-mobile-audit.md` and cross-client contract tables.
- **New docs (`AGENTS.md`, HLD/LLD, mobile docs):** compare against source and add to the drift register; update counts only after re-measuring.
- **New baseline commit:** archive the old `SC-BASE-*` set, re-verify and regenerate `references/baseline-risk-backlog.md` with the new commit/date, and note the delta in the skill's own version history.

If a reference and current source disagree, trust source, flag the drift, and fix the reference before finishing the audit.

## Bundled resources

- `references/architecture-and-contracts.md` — stack, packaging boundaries, unit/date contracts, doc drift, uncertainties, cross-client regressions.
- `references/api-route-matrix.md` — pre-limiter mounts, all 25 feature routers (+ index), guards, validation traps, API/SSRF/CORS checks.
- `references/database-and-tenancy.md` — 47-model ownership map, migration drift, partial indexes, locks, cascades, two-tenant protocol.
- `references/auth-rbac-and-privacy.md` — auth/session/reset/email-change, primary governance, TEACHER scoping, feature gates/quotas, DPDP/PII.
- `references/business-logic-and-finance.md` — fee ledger/UPI, 7-stage import, attendance/calendar, school operations, SaaS billing, functional contracts.
- `references/frontend-and-mobile-audit.md` — web PWA security/QA, Expo/Android hardening, secure storage, deep links, `@schoolchakra/shared`.
- `references/notifications-and-integrations.md` — outbox/Inngest/Resend, 47 events, Web Push, Cloudinary, documents, n8n/Gemini.
- `references/tooling-and-ci-checks.md` — tool rationale, real-DB/HTTP/Playwright/concurrency test layers, CI, supply chain, host checks.
- `references/baseline-risk-backlog.md` — 47 verify-first baseline candidates with re-check guidance.
- `references/reporting-and-registry-templates.md` — finding schema, CVSS/business severity, standards mapping, registry lifecycle, gates, retest, remediation.
- `scripts/static-inventory.mjs` — read-only repo inventory (counts, hotspots, headers, lockfiles; never reads `.env` contents).
- `scripts/validate-registry.mjs` — validates a vulnerability registry JSON against the skill's required fields/enums.
- `assets/` — registry schema, finding template, release checklist, synthetic tenant spec, Semgrep rule templates, two-tenant API matrix CSV.
