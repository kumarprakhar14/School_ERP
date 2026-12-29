# Synthetic Two-Tenant Fixture Specification

Use this specification to provision deterministic, synthetic test data for SchoolChakra security and QA audits. It replaces ad-hoc fixtures and never uses real school, student, parent, or staff data. All fixtures must be created only in a **disposable local PostgreSQL** or an **isolated staging environment approved in writing** for synthetic testing.

> Never run `backend/prisma/seed.js`, `seedDemoSchool.js --reset`, `prisma migrate reset`, or `prisma db push --force-reset` against staging/production or any shared database. Build fixtures through Prisma/service calls or an idempotent fixture script in an isolated database you created for this engagement. Seed scripts at baseline have no `NODE_ENV` guard.

## 1. Fixture design rules

- **Tags over real data**: names/emails/phones are obviously synthetic: `School A`, `School B`, `School C (Expired)`, `Student A1`, emails `<tag>@example.test`, phones `+91-00000-000xx`, UTRs `SYNTHUTR0001` etc., invoice numbers `SYN-A-INV-0001`, ERP IDs `SYN-A-ADM-01`.
- **No production identifiers**: never copy real IDs, names, or tokens into fixtures. Generate synthetic UUIDs (deterministic where possible via `uuidv5`/fixed UUID list) so matrix CSV and reports can refer to tags.
- **Credential handling**: generate unique random passwords per synthetic account per run (e.g., `crypto.randomBytes`), store only in memory/env for the run, never commit or print in reports; or use a known test-only rotation password for disposable local DBs and still never include it in reports. Baseline shared default passwords must **not** be used for fixtures unless specifically testing the default-password finding (do not print it).
- **Tenant separation**: all IDs are globally unique; School B must never share rows with School A except deliberate `erpId` collision and `invoiceNumber` collision test data. Track row counts per school before/after destructive tests.
- **Idempotent/repeatable**: fixture script can run against a fresh DB and return a JSON manifest of IDs keyed by tags (stored in local test output only). Keep manifest out of reports except tags.
- **Feature/plan coverage**: School A has full-feature active subscription (or explicit plan), School B has a different plan/feature mix, School C is expired/inactive/archived, plus fixtures for feature disabled states.

## 2. Schools (tenants)

| Tag | Name | Status / lifecycle | Subscription / plan | Purpose |
|---|---|---|---|---|
| `SCHOOL_A` | School A | `ACTIVE`, not archived, `validUntil` future (e.g., +1 year) | Plan A: all 10 features (`students`, `teachers`, `notices`, `attendance`, `fees`, `assignments`, `timetable`, `bulk_import`, `reports`, `academic_calendar`) with limits high enough | Primary tenant under test |
| `SCHOOL_B` | School B | `ACTIVE`, not archived, future `validUntil` | Plan B: all features or a defined subset for cross-tenant tests; include one plan difference (e.g., `reports` disabled or lower quota) | Cross-tenant target; plan-difference tests |
| `SCHOOL_C_EXPIRED` | School C Expired | `validUntil` in past, status ACTIVE | Any plan | Expired-school gates (`403 SCHOOL_EXPIRED_ADMIN`, `401 SCHOOL_EXPIRED`), billing renewal access |
| `SCHOOL_D_INACTIVE` | School D Inactive | `status: INACTIVE` or `isArchived: true` (create both archived and inactive variants if schema allows) | Any | School lifecycle gates (`401 SCHOOL_INACTIVE`/`SCHOOL_ARCHIVED`) |
| `SCHOOL_FEATURE_OFF` (optional) | School E | ACTIVE | Plan lacking `fees`/`attendance`/`reports`/`bulk_import` etc. or override deny | Disabled-feature tests direct API |

Verify exact fields/enums in `backend/prisma/schema.prisma` at current HEAD (`School`, `SchoolSettings`, `SchoolSubscription`, `SubscriptionPlan`, `PlanPricing`, `Feature`, `PlanFeature`, `GlobalFeatureFlag`, `SchoolFeatureOverride`).

## 3. Users and roles

Create for each of School A and School B:

| Tag | Role | Flags | Purpose |
|---|---|---|---|
| `USER_A_ADMIN_PRIMARY` | `ADMIN` | `isPrimary: true` | Primary admin governance, approvals |
| `USER_A_ADMIN_NONPRIMARY` | `ADMIN` | `isPrimary: false` | Non-primary restrictions; manage lower roles |
| `USER_A_TEACHER_1` | `TEACHER` | assigned to `section-A1-1` (Class A1) current year | Positive attendance/assignment flows |
| `USER_A_TEACHER_2` | `TEACHER` | assigned to `section-A1-2` (Class A1/A2) current year | Horizontal-access target |
| `USER_A_TEACHER_PAST` | `TEACHER` | only past-year `TeacherAssignment` | Past-year access tests |
| `USER_A_ACCOUNTS` | `ACCOUNTS` | — | Fee management, dashboard, reports |
| `USER_A_STUDENT_1` | `STUDENT` | `StudentProfile` in `section-A1-1`, ERP `SYN-A-STU-01` | Self-scope, fee/UPI submit, assignment submit |
| `USER_A_STUDENT_2` | `STUDENT` | `StudentProfile` in `section-A1-2`, ERP `SYN-A-STU-02` | Cross-student access tests |
| `SCHOOL_B` equivalents | `ADMIN` primary/non-primary, `TEACHER_1` (section-B1-1), `TEACHER_2`, `ACCOUNTS`, `STUDENT_1`, `STUDENT_2` | shared ERP collision where noted | Cross-tenant target |

Platform-level accounts (`schoolId = null`):

| Tag | Role | Flags | Purpose |
|---|---|---|---|
| `USER_PLATFORM_SUPER_PRIMARY` | `SUPER_ADMIN` | `isPrimary: true`, `schoolId: null` | Plan/feature/billing/school lifecycle management |
| `USER_PLATFORM_SUPER_NONPRIMARY` | `SUPER_ADMIN` | `isPrimary: false`, `schoolId: null` | Primary governance tests |

Additional variants (create lazily or all at setup):

- Disabled user in School A (`isActive: false`, not archived) — auth block and reset tests.
- Archived user in School A (`isArchived: true`) — auth/reset/list filters.
- User with `email: null` (student or teacher) — email channel `SKIPPED` vs in-app delivery; missing-email reset test.
- User with `emailVerifiedAt: null` — unverified email reset/login behavior.
- A `SUPER_ADMIN` scoped to School A (`schoolId = SCHOOL_A.id`) if required for context tests.
- **Colliding `erpId`**: assign `SYN-COLLIDE-01` to one user in School A and one in School B (same role/password or different) to test login/reset disambiguation and `bcrypt` fan-out.
- Duplicate student/teacher names across sections and near-matching ERP IDs for import ambiguity tests.

> Creating users via API exercises quota/ERP locks; for fixtures requiring specific flags (`isPrimary`, archived), use direct Prisma on the disposable DB or service helpers. Ensure password hashes use the app's bcrypt cost so login tests behave realistically.

## 4. Academic structure (per School A and School B)

- **AcademicYear**: `CURRENT-A` (`isCurrent: true`, e.g., 2026-2027), `PAST-A` (`isCurrent: false`, 2025-2026). Same for B. Date fields per schema.
- **Classes**: School A `class-A1` (`Class 1`, sections `section-A1-1` "A", `section-A1-2` "B"), optional archived class `class-A-ARCHIVED` with section; School B `class-B1` with `section-B1-1`, `section-B1-2`.
- **Subjects**: `subject-A-MATH`, `subject-A-SCI` (+ archived subject `subject-A-ARCHIVED`), School B equivalents.
- **Periods**: 4-6 periods with valid `HH:MM` start/end for A and B; include an intentionally invalid pair only in a malformed-input test, not baseline fixtures.
- **TeacherAssignments** (current year):
  - `USER_A_TEACHER_1` -> `section-A1-1`, subject `MATH`, `CURRENT-A`.
  - `USER_A_TEACHER_2` -> `section-A1-2`, subject `SCI`, `CURRENT-A`.
  - `USER_A_TEACHER_PAST` -> `section-A1-1` (or A2), `PAST-A` only.
  - School B equivalents for their sections.
- **TimeTableEntry**: at least 2 valid entries per school (linking class/section/subject/teacher/period) for read/update/delete tests; add archived/inactive variants as needed for negative checks.
- **AcademicCalendarOverride**: valid `HOLIDAY`/`VACATION` override in School A within current month, plus an edge override near month boundary; valid one in School B with distinct dates.
- **Attendance**: recorded for `section-A1-1` on a fixed past working date (not in a holiday override) with mixture: `PRESENT` student1, `LEAVE` another optional student, plus an `ABSENT`/`LATE` synthetic student if you create a third student. Include one locked day, one saved-unlocked day, one draft, one date >48h old for cron tests. School B separate.
- **Assignments**: `assignment-A1` (section `section-A1-1`, due future, created by TEACHER_1), `assignment-A2` (section A2, created by TEACHER_2, due future), `assignment-A-PASTDUE` (due yesterday), `assignment-A-ARCHIVED` (`isArchived: true`); School B equivalents. Submissions: student1 submitted synthetic text/file metadata to `assignment-A1`; student2 to `assignment-A2`.

## 5. Finance and UPI fixtures (School A and School B)

- **FeeStructure** per school (e.g., `Fee A 2026`) with `FeeStructureItems` (tuition 500.00 INR = 50000 paise, transport 100.00 INR = 10000 paise); School B separate.
- **FeeInvoices** (school-scoped student):
  - `INVOICE_A1_PAID`: student A1, total 600.00 INR (60000 paise), fully paid via manual payment `PAY_A1_MANUAL` (SUCCESS) — tests delete/lock.
  - `INVOICE_A1_UNPAID`: student A1, total 600.00 INR, 0 paid — tests UPI submit/verify, recordPayment.
  - `INVOICE_A1_PENDING_UPI`: student A1, total 600.00 INR with a `PENDING_VERIFICATION` UPI payment `PAY_A1_UPI_PENDING` (UTR `SYNTHUTR0001`, synthetic screenshot path) — tests recordPayment double-collection, verify/reject.
  - `INVOICE_A2_UNPAID`: student A2, total 300.00 INR — cross-student access tests.
  - `INVOICE_B1_UNPAID`: School B student, total 400.00 INR — cross-tenant target.
  - Optional invoice for archived student `USER_A_ARCHIVED_STUDENT` to test summary inclusion.
- **Payments** with statuses per `PaymentStatus` enum (`SUCCESS`, `PENDING_VERIFICATION`, `REJECTED`): include a REJECTED UTR row to test UTR reuse allowed, and a NULL UTR row if policy allows.
- **UPI test values**: synthetic UTRs (`SYNTHUTR0001`, `synthutr0002`, mixed-case pair `synthcase01`/`SYNTHCASE01`), fake PSP names (`TestPay`), never real UPI IDs/UTRs. Screenshot assets: tiny generated PNG (1x1 px) with distinct names, stored only in test Cloudinary or local mock; never real bank screenshots.
- **Billing fixtures** (platform): `SubscriptionPlan`s with `PlanPricing` for monthly/yearly and one `ONCE` plan (free price and paid price e.g., 19.99) to test Decimal/Float precision, `PaymentOrder`s in `CREATED` for simulate/cancel tests (DummyProvider only; never production), `PaymentTransaction` baseline none so concurrent simulate starts clean.

## 6. Feature/plan fixtures

- Seed canonical features via existing migration (`20261217185000_seed_canonical_features`) or fixture: 10 keys from `backend/src/config/features.js`; core = `students`, `teachers`, `notices`.
- Plans: `PLAN_A_ALL` (all features, high limits e.g., students/teachers 1000), `PLAN_B_LIMITED` (e.g., no `reports`, students limit 5, teachers limit 2) to test quota boundary (create users up to limit then one more), `PLAN_CORE_ONLY`.
- `SchoolSubscription`: School A `ACTIVE` (valid range), School B `ACTIVE`, School C expired; additionally create subscriptions in `TRIAL`, `GRACE_PERIOD`, `SUSPENDED`, `CANCELLED` states for evaluator tests in optional school(s).
- `GlobalFeatureFlag` and `SchoolFeatureOverride` rows: create on a test-only basis for evaluator tests, capture pre-state and clean up afterward. Remember cache TTL 30s / process-local.
- Quota boundary fixtures: in a dedicated optional school `SCHOOL_QUOTA` set limit e.g., students=2 with 1 existing student so one create succeeds and the next hits quota; use concurrency test there.

## 7. Notifications, push, and other fixtures

- **Notification subscriptions / push**: synthetic `PushSubscription` endpoints using local mock push server URLs (e.g., `https://localhost` not allowed by validator; use unit tests for SSRF). Do not register real browser endpoints except your own local test browser. `WebPush` send must be mocked.
- **Notifications**: `NotificationConfig` default if required; create baseline `NotificationLog`/`UserNotification` rows via emitting a synthetic event through services or direct Prisma for `PUT /notifications/read` cross-user test (one unread per Student A1 and Student B1).
- **ImportJob**: one synthetic fee CSV/XLSX with rows (valid student match, malformed amount, archived student, unknown ERP) uploaded in local storage of job; JSONB PII synthetic only. Test both flow and cleanup.
- **BugReport**: synthetic bug from `USER_A_TEACHER_1` with synthetic screenshot metadata for audience/status tests.
- **SearchLog**: generated by search tests with fake query tokens (`School B Student` etc.).
- **EmailChangeRequest / RevokeToken / PasswordResetToken / EmailVerification* / EmailVerificationOtp**: create through service flows in tests (never hand-write hashes unless testing specific states); use mock email adapter/sink to capture links without sending real mail.

## 8. Expected invariant assertions (seed the matrix)

For every fixture-based test, assert both HTTP result and DB invariant:

| Invariant | Check |
|---|---|
| Tenant isolation | All rows read/written by School A callers have `schoolId = SCHOOL_A` (or owned via School A parents); School B row counts unchanged after A operations except tests explicitly targeting cross-tenant denial |
| Role boundaries | `STUDENT` only sees own invoices/payments/attendance/assignments/notifications; `TEACHER` only assigned current-year sections (once fixed); `ACCOUNTS` no user-admin mutations; non-primary `ADMIN` cannot touch admins/primary |
| Money | `FeeInvoice` paid/remaining equals sum of non-rejected/SUCCESS payments per policy; integer paise; reports INR; billing Decimal equals plan price representation |
| UTR uniqueness | Active non-rejected payments per `(schoolId, normalized utr)` unique under concurrency |
| Invoice lock | Concurrent mutations serialize; final totals equal payment sum; no lost update |
| Attendance state | Locked attendance cannot be edited by teacher after lock; unlock state transitions valid; working-day guards respected |
| Feature gates | Disabled feature endpoints return 403 for all roles including admin; core features stay enabled |
| Quota | Student/teacher counts never exceed plan limit; ERP IDs unique per school; concurrent creates respect lock |
| Outbox/notifications | Same-school recipients only; no duplicate in-app log per idempotency key; delivery states monotonic |
| Files | Only synthetic test assets; URL cleanup on delete/error (where applicable) |

## 9. Fixture manifest and teardown

- Emit a local `fixtures.manifest.json` mapping tags -> UUIDs (never commit; only used by harness). Matrix CSV rows reference tags, not raw IDs.
- Teardown: drop/recreate the disposable local database (or delete only rows created by the fixture run via recorded IDs in FK-safe order). Never bulk delete in staging/production; use a disposable DB per run where possible.
- If testing migrations/cascades requires existing data, snapshot row counts by school before/after and compare.

## 10. Two-tenant API matrix usage

Use `assets/two-tenant-api-matrix.csv` as the starter matrix. Add rows for every endpoint in scope with columns:
`testId, area, method, pathTemplate, callerSchool, callerRole, targetSchool, targetResource, bodyKind, expectedStatus, expectedScope, resultStatus, dbDelta, notes`

Populate `resultStatus`/`dbDelta` only with redacted summaries (status, count/keys, invariant), e.g. `200; rows=0`, `403; no change`, never full response bodies or tokens. Cover at least roles (unauthenticated, 5 roles, `SUPER_ADMIN` null context, expired admin/non-admin), tenant pairs (A->A, A->B, B->A), and negative states (archived/disabled/feature off).
