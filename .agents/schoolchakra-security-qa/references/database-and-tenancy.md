# Database Integrity and Multi-Tenant Isolation

This is the critical reference for SchoolChakra's multi-tenant security. At baseline there is **no PostgreSQL Row-Level Security (RLS)**; isolation depends on every controller, service, repository, and raw SQL statement applying `schoolId` or an equivalent ownership path. A missing filter on one indirect relation is a cross-school breach.

Targets: `backend/prisma/schema.prisma` (47 models, 17 enums at `0beff4e`), `backend/prisma.config.js`, 10 migrations under `backend/prisma/migrations/`, repositories/services using Prisma and raw SQL, and `backend/prisma/seed.js`/`seedDemoSchool.js` for safety only.

## Contents

1. [Schema ownership map](#1-schema-ownership-map)
2. [Migration and schema drift audit](#2-migration-and-schema-drift-audit)
3. [SQL-only partial unique indexes](#3-sql-only-partial-unique-indexes)
4. [Monetary types and numeric integrity](#4-monetary-types-and-numeric-integrity)
5. [Locks, transactions, cascades, and seed safety](#5-locks-transactions-cascades-and-seed-safety)
6. [Multi-tenant isolation test protocol](#6-multi-tenant-isolation-test-protocol)
7. [Maintaining this reference](#7-maintaining-this-reference)

## 1. Schema ownership map

### 1.1 Enums (17 at baseline)

`ErrorResolutionStatus`, `ErrorReportingStatus`, `UserRole`, `AttendanceStatus`, `BugStatus`, `FeeStatus`, `PaymentStatus`, `SchoolStatus`, `SubscriptionStatus`, `DayOfWeek`, `CalendarDayStatus`, `EmailChangeStage`, `PaymentOrderPurpose`, `PaymentOrderStatus`, `TransactionStatus`, `NotificationOutboxStatus`, `DeliveryChannel`.

Relevant enum values to verify from schema before tests:

- `UserRole`: `SUPER_ADMIN`, `ADMIN`, `TEACHER`, `STUDENT`, `ACCOUNTS`.
- `BugStatus`: `OPEN`, `IN_PROGRESS`, `CLOSED` (not `RESOLVED`).
- `SchoolStatus`: includes `ACTIVE`, `INACTIVE`; lifecycle also uses `isArchived`.
- `SubscriptionStatus`: includes `ACTIVE`, `TRIAL`, `GRACE_PERIOD`, `SUSPENDED`, `CANCELLED`, `EXPIRED` (check exact set at HEAD before asserting transitions).
- `FeeImportStatus` on `ImportJob` is the source of truth for the 7-stage fee flow; shared TypeScript drift is tracked in the business-logic reference.
- `NotificationOutboxStatus`: `PENDING`, `CLAIMED`, `PUBLISHED`, `FAILED`, `PERMANENTLY_FAILED`.
- `DeliveryChannel`: `in_app`, `email`, `whatsapp` (WhatsApp disabled by default and policy-stub only at baseline).

### 1.2 Models grouped by domain (47)

| Domain | Models | Direct tenant anchor / ownership |
|---|---|---|
| Tenant & identity | `School`, `SchoolSettings`, `User`, `StudentProfile`, `TeacherProfile` | `School` is the root; `SchoolSettings` -> `School`; `User.schoolId` nullable (null for platform admins); `StudentProfile.userId` + `sectionId`; `TeacherProfile.userId` |
| Auth/email tokens | `EmailChangeRequest`, `EmailChangeRevokeToken`, `EmailVerificationToken`, `PasswordResetToken`, `EmailVerificationOtp` | `userId` -> `User`; tenant derived via user; every query must scope `userId` (and request id/token hash) |
| Academic operations | `Class`, `Section`, `Subject`, `Period`, `TimeTableEntry`, `Attendance`, `Assignment`, `AssignmentSubmission`, `AcademicYear`, `TeacherAssignment`, `Notice`, `AcademicCalendarOverride` | `Class`, `Subject`, `Period`, `Attendance` (via section), `Assignment`, `AcademicYear`, `Notice`, `AcademicCalendarOverride` are owned via direct `schoolId` or section/class; `Section` has no direct `schoolId`; see matrix |
| School finance | `FeeStructure`, `FeeStructureItems`, `FeeInvoice`, `Payment` | `FeeStructure.schoolId`, `FeeInvoice.schoolId`, `Payment.schoolId` (all direct, but see missing FKs); `FeeStructureItems` via `feeStructureId` |
| SaaS billing & features | `SubscriptionPlan`, `PlanPricing`, `Feature`, `PlanFeature`, `SchoolSubscription`, `SchoolFeatureOverride`, `GlobalFeatureFlag`, `PaymentOrder`, `PaymentTransaction` | Platform-global tables (plans/features/flags/pricing) plus school-scoped subscriptions/overrides/orders; `PaymentTransaction` via order |
| Notifications | `NotificationConfig`, `NotificationOutbox`, `NotificationDelivery`, `NotificationDeliveryAttempt`, `NotificationLog`, `UserNotification` | `NotificationConfig.schoolId`; outbox `schoolId`; delivery has `recipientSchoolId` + `recipientUserId` without FKs; attempt via `deliveryId` without FK; log `schoolId`; user notification via `userId` + log |
| Operations, import, errors | `BugReport`, `ImportJob`, `SearchLog`, `PushSubscription`, `ProductionError`, `ProductionErrorAnalysis` | `ImportJob.schoolId`; `SearchLog.schoolId` nullable, no FK; `PushSubscription.userId` + nullable `schoolId`; `BugReport.reportedById` (derive school from user); `ProductionError` has nullable `schoolId`/`userId`; analysis via `productionErrorId` |

`ProductionError` is declared with leading spaces in `schema.prisma`; regex-based scripts must allow indentation (`^\s*model`).

### 1.3 Direct `schoolId` resources (test substitution directly)

Users, classes (via `schoolId`), subjects, periods, attendance (through section), assignments, notices, academic years, fee structures/invoices/payments, import jobs, academic calendar overrides, subscription/feature data, and notification configuration/outbox rows carry or derive a school anchor. For every route that accepts one of these resource IDs, authenticate as School A and substitute synthetic School B IDs across GET/POST/PUT/PATCH/DELETE and list filters.

### 1.4 Indirect / multi-hop ownership matrix

These models have **no direct `schoolId`** (or rely on a parent). Verify every FK is constrained to the same school before create/update, not just that the row exists.

| Resource | Ownership path(s) | Required invariant / test |
|---|---|---|
| `SchoolSettings` | `SchoolSettings.schoolId -> School.id` | One settings row per school; settings update must use `req.user.schoolId` |
| `Section` | `Section.classId -> Class.schoolId` | Class and section must both resolve to caller school; section create under School B `classId` denied; list/update/delete scope through class |
| `StudentProfile` | `userId -> User.schoolId`; `sectionId -> Section.class.schoolId` | Student's user and section must be same school; moving section must not accept School B section; `userId` delete is `RESTRICT` at baseline |
| `TeacherProfile` | `userId -> User.schoolId` | Profile school matches user; `userId` delete is `CASCADE` at baseline |
| `TeacherAssignment` | `teacherId -> TeacherProfile -> User.schoolId`; `sectionId -> Section -> Class.schoolId`; `subjectId -> Subject.schoolId` (nullable); `academicYearId -> AcademicYear.schoolId` | **Every** FK must resolve to the same school; test mixing School A teacher with School B section, subject, or academic year. `verifyTeacherSectionAccess` must also require the assignment's academic year to be current |
| `TimeTableEntry` | `classId -> Class.schoolId`; `sectionId -> Section -> Class.schoolId`; `subjectId -> Subject.schoolId`; `teacherId -> TeacherProfile -> User.schoolId`; `periodId -> Period.schoolId` | Five-FK cross-school permutations on POST and PUT; section must belong to class; each entity active/not archived; no partial update bypass |
| `Attendance` | `sectionId -> Section -> Class.schoolId`; `studentId -> User.schoolId`; `studentProfileId`/`createdBy` relations (no FK on `createdBy` at baseline) | Student must belong to same school and section; teacher must be assigned to that section in current academic year; no duplicate `studentId` in one mark request; no future/pre-admission/archived-student marking |
| `Assignment` | `schoolId`; `sectionId -> Section -> Class.schoolId`; `createdBy` (no DB FK at baseline) | CreatedBy teacher must be assigned to section; teacher list/submissions scoped; archived assignment handling defined |
| `AssignmentSubmission` | `assignmentId -> Assignment.schoolId`; `studentId -> User.schoolId` | Student must be the authenticated student and belong to assignment's school/section; file metadata belongs to submitter; teacher can read only their assignment's submissions |
| `FeeStructureItems` | `feeStructureId -> FeeStructure.schoolId` | Parent school must equal caller; no cross-school item injection on fee structure create/update |
| `FeeInvoice` / `Payment` linked access | `FeeInvoice.schoolId`, `Payment.schoolId`, plus `studentId`, `invoiceId` | Student/user must be same school; payment invoice must be same school; payment's `schoolId` must equal invoice's `schoolId` (DB FK missing, so enforce in code AND repair in migration) |
| `FeeReportRepository.payAgg`, `getPaymentMethods` | Filter `payment.schoolId` and rely implicitly on `invoice.schoolId` | Verify no query joins across school; cross-school payment row with valid invoice must be impossible; if found, flag as critical data-integrity issue |
| `PaymentTransaction` | `paymentOrderId -> PaymentOrder`; `PaymentOrder.schoolId` | Transactions and partial unique index must stay within order/school; concurrent success attempts must not create duplicates |
| Email/auth tokens (`EmailChangeRequest`, `EmailChangeRevokeToken`, `EmailVerificationToken`, `PasswordResetToken`, `EmailVerificationOtp`) | `userId -> User` | All lookup/claim/consume queries include `userId` (e.g., `where: { id: requestId, userId }`) and token hash/state; no cross-user token redemption |
| `NotificationDelivery` / `NotificationDeliveryAttempt` | No DB FK on `recipientUserId` or `deliveryId` at baseline; optional `recipientSchoolId` | Verify audience selection resolves only same-school recipients; `audienceResolver` interpolations (`${entity.id}`, `${metadata.x}`) cannot cross schools; attempt lookup via `deliveryId` is delivery-owner scoped; orphan rows reported |
| `BugReport` | `reportedById -> User.schoolId` | `BUG_REPORTED`/`BUG_STATUS_CHANGED` audience must not leak to other schools; `BUG_STATUS_CHANGED` carries reporter's `schoolId ?? null` at baseline; super-admin triage sees all by role, not by tenant header |
| `NotificationLog`, `UserNotification` | `schoolId`; `userId` | `PUT /notifications/read` updates only `userId = req.user.userId`; School B IDs ignored or 404 |
| `SearchLog` | `schoolId` nullable, **no FK** | Search results scoped by `schoolId`; logged raw query is PII retention risk; no cross-school aggregates |

### 1.5 Specific multi-hop attack checks

- **Timetable five-FK permutations:** create/patch with one of `{classId, sectionId, subjectId, teacherId, periodId}` from School B while the rest are School A; repeat for archived/inactive parent. Also mutate an existing School A entry to point one FK at School B.
- **TeacherAssignment mixing:** School A teacher + School B section; School B subject; School B academicYear. Test past-year only assignment against current attendance/assignment endpoints.
- **Attendance and submissions:** School A teacher marks/reads a School B section; marks School A student into School B section (if IDOR exists); student submits to School B assignment; student reads another student's attendance/invoice/payment.
- **Files/imports:** `resolvedStudentId` on import resolve accepts only same-school active student; `jobId` from School B 404/403; uploaded assignment file cross-linked to School B assignment.
- **Notifications/push:** `PUT /notifications/read` with School B `UserNotification.id`s; push subscription status/unsubscribe with another user's synthetic endpoint; audience queries for `BUG_STATUS_CHANGED`, `SCHOOL_*`, `USER_DELETED`.
- **Billing:** `ADMIN` from School A calls `GET /orders/school/{SCHOOL_B_ID}`, `POST /orders/{SCHOOL_B_ORDER_ID}/cancel`; `POST /orders` with School B `schoolId` body; `ADMIN` tries `simulate` (must be `SUPER_ADMIN` only and non-production).
- **Token tables:** redeem a School B user's reset/verify/revoke token while authenticated as School A user (should fail because user/token binding), and test validated token endpoints for cross-user pre-consumption PII.

## 2. Migration and schema drift audit

### 2.1 Baseline drift findings to re-verify

At `0beff4e` source inspection reported:

- **Four missing FK constraints in `0_init/migration.sql`**, although `schema.prisma` declares relations:
  - `FeeStructure.schoolId -> School(id)`
  - `FeeInvoice.schoolId -> School(id)`
  - `Payment.schoolId -> School(id)`
  - `ImportJob.schoolId -> School(id)`

  At baseline `0_init` adds FKs for `FeeInvoice.studentId`/`createdBy` and `Payment.invoiceId`/`receivedBy`, but not the four school FKs. An orphan `FeeInvoice`/`Payment`/`FeeStructure`/`ImportJob` row can exist and cross-school linkage is only prevented in application code.
- **Non-FK audit/relation columns:** `NotificationDeliveryAttempt.deliveryId`, `NotificationDelivery.recipientUserId`, `Assignment.createdBy`, `Attendance.createdBy`, `SearchLog.schoolId`, `PushSubscription.schoolId`, `NotificationLog.schoolId`, `NotificationOutbox.schoolId`, `ProductionError.{schoolId,userId,resolvedById}`. Missing FKs mean orphaned/orphan-able rows and no cascading cleanup.
- **Cascade inconsistency:** `StudentProfile.userId` is `ON DELETE RESTRICT`, while `TeacherProfile.userId` is `ON DELETE CASCADE`. `deleteUser` must explicitly handle/deny students vs cascade teachers.
- **Missing composite indexes reported at baseline:** `ImportJob(schoolId, status)`, `FeeStructure(schoolId)`, `FeeStructureItems(feeStructureId)`, `BugReport(reportedById, status)`.
- **Migration ordering quirk:** four auth/email migrations have `20261229*` folder timestamps, one day ahead of the 2026-12-28 baseline commit/PR date; verify ordering and deployment on live DB. `20261227190000_split_user_contact_details` reportedly drops `User.contactDetails` unconditionally — check backfill/idempotency before applying to any DB with data.

### 2.2 Safe audit procedure (local/staging clone first)

1. Use a disposable PostgreSQL instance. Set only test-scoped env vars; never point `DATABASE_URL`/`DIRECT_URL` at production.
2. Note `backend/prisma.config.js`: `directUrl: env("DIRECT_URL")` throws if `DIRECT_URL` is absent (even though `url` has a fallback). Run `prisma migrate deploy` on a fresh DB and on a clone of staging; record every warning/error.
3. Run migration/schema diff with `prisma migrate diff --help`-verified flags for the installed Prisma 7 version; compare `schema.prisma` to the migration-applied DB. Do not use `db push` or reset outside disposable local.
4. Run read-only catalog checks on the clone; only with explicit read-only production approval use equivalent SELECTs against production.

```sql
-- Foreign keys on school-finance/import tables (read-only)
SELECT c.relname AS table_name, con.conname, pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
WHERE con.contype = 'f'
  AND c.relname IN ('FeeStructure','FeeStructureItems','FeeInvoice','Payment','ImportJob','NotificationDelivery','NotificationDeliveryAttempt')
ORDER BY 1, 2;

-- Partial unique indexes (read-only)
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN ('Payment_schoolId_utr_active_key','PaymentTransaction_paymentOrderId_success_key');

-- Orphan check for missing school FKs (read-only; replace table/column as needed)
SELECT 'FeeInvoice' AS table_name, COUNT(*) AS orphans
FROM "FeeInvoice" t LEFT JOIN "School" s ON s.id = t."schoolId" WHERE s.id IS NULL
UNION ALL
SELECT 'Payment', COUNT(*) FROM "Payment" t LEFT JOIN "School" s ON s.id = t."schoolId" WHERE s.id IS NULL
UNION ALL
SELECT 'FeeStructure', COUNT(*) FROM "FeeStructure" t LEFT JOIN "School" s ON s.id = t."schoolId" WHERE s.id IS NULL
UNION ALL
SELECT 'ImportJob', COUNT(*) FROM "ImportJob" t LEFT JOIN "School" s ON s.id = t."schoolId" WHERE s.id IS NULL;

-- Other likely orphan checks (read-only)
SELECT 'Payment_invoice_mismatch' AS check_name, COUNT(*) AS bad_rows
FROM "Payment" p JOIN "FeeInvoice" i ON i.id = p."invoiceId"
WHERE p."schoolId" <> i."schoolId";
SELECT 'ImportJob_school' AS check_name, COUNT(*) AS bad_rows
FROM "ImportJob" j LEFT JOIN "School" s ON s.id = j."schoolId" WHERE s.id IS NULL;
SELECT 'NotificationDeliveryAttempt_orphan' AS check_name, COUNT(*) AS bad_rows
FROM "NotificationDeliveryAttempt" a LEFT JOIN "NotificationDelivery" d ON d.id = a."deliveryId" WHERE d.id IS NULL;
```

5. Verify `DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false'` (default true via `env.js`) and valid CA config in deployed environments; note DB firewall/private networking, backup and PITR status. These are read-only dashboard checks.
6. If applying fixes, create additive Prisma/PostgreSQL migrations (constraints `NOT VALID` then validate after cleanup, indexes, expression indexes). Never recommend `db push --force-reset`.

### 2.3 Migration safety checklist

- Backfill/cleanup orphan rows before adding FKs; add constraints as `NOT VALID` if large, validate separately.
- Check `20261227190000_split_user_contact_details` data preservation and rollback plan.
- Verify all new tables have PKs, tenant anchors, cascade behavior, and needed composite indexes.
- For every migration, run fresh `migrate deploy` and upgraded-from-prior migration path on local clones; check both schemas produce the same catalog.
- Confirm no migration runs seed scripts or destructive DDL implicitly.

## 3. SQL-only partial unique indexes

These indexes exist only in SQL migrations, not as Prisma `@@unique` declarations. Standard mocked Prisma tests do not exercise them. Run real concurrent transactions.

| Index | Definition (baseline) | Intended invariant | Baseline defect / test |
|---|---|---|---|
| `Payment_schoolId_utr_active_key` (`20261217183000_payment_active_utr_unique`) | `UNIQUE ("schoolId", "utr") WHERE "utr" IS NOT NULL AND "status" <> 'REJECTED'` | At most one non-rejected payment per school per UTR | Index is **case-sensitive** while app check is case-insensitive per baseline. Insert `testutr0001` and `TESTUTR0001` in same school via concurrent UPI submissions; if accepted, High financial-integrity finding. Recommend `CREATE UNIQUE INDEX ... ON "Payment" ("schoolId", LOWER("utr")) WHERE "utr" IS NOT NULL AND "status" <> 'REJECTED'` after dedupe |
| `PaymentTransaction_paymentOrderId_success_key` (`20261217184500_billing_transaction_success_unique`) | `UNIQUE ("paymentOrderId") WHERE "status" = 'SUCCESS'` | At most one `SUCCESS` transaction per `PaymentOrder` under concurrent simulate/webhook success | Fire 5-20 concurrent simulations for same synthetic order in non-production; expect exactly one success and clean conflict handling, no duplicate school entitlement/cache corruption |

Also test `REJECTED` UTR reuse (should be allowed), `NULL` UTR (multiple allowed), and whitespace/case variants (`" abc "` vs `"ABC"`). Record exact SQL/index plan observed on current DB, not just code.

## 4. Monetary types and numeric integrity

| Table / field | Type at baseline | Boundary / risk |
|---|---|---|
| `FeeStructureItems.amount`, `FeeInvoice.totalAmount`, `Payment.amount` | `Int` (integer paise) | INT4 max `2,147,483,647` paise = Rs 21,474,836.47; validate sums before insert/update; import parser must reject `Infinity`, `NaN`, > INT4, negatives, >2 decimals, trailing junk |
| `PlanPricing.price` | `Float` | Binary floating drift possible; compare with `Decimal` orders and formatted billing output |
| `PaymentOrder.amount`, `PaymentTransaction.amount` | `Decimal(10,2)` | Ensure conversions from/to `Float` pricing use decimal-safe strings, not raw floats; check currency rounding |
| Fee import preview/error rows | JSON/text/number | Validate at parsing and again before DB write; never rely on frontend validation |

Test exact values: `0.01`, `19.99`, `0.10 + 0.20`, `100.999` (reject), `21474836`, `21474836.47`, `21474836.48` (reject/overflow), `2147483647` paise, `"100abc"`/`"4x"`/`"1e3"` (behavior must be explicit and safe). Confirm API unit conversions at each boundary against the currency matrix in `architecture-and-contracts.md`.

## 5. Locks, transactions, cascades, and seed safety

### 5.1 Row and advisory locks

- `backend/src/utils/invoiceLock.js` (verify path/name at HEAD) should expose `lockInvoiceForUpdate(tx, invoiceId, schoolId)` using `SELECT id FROM "FeeInvoice" WHERE id = $1 AND "schoolId" = $2 FOR UPDATE`. Test with two concurrent Prisma interactive transactions: second waits, re-reads updated remaining balance, and cannot overpay/delete based on stale totals. Confirm lock queries include `schoolId` so cross-tenant invoice IDs fail closed.
- `pg_advisory_xact_lock` usage in `erpService.js` (`acquireErpLock`) and `userQuotaService.js` (`assertUserQuotaInTx`) must be inside the same transaction as the write. Test concurrent user creates/role changes/restores and bulk imports against student/teacher quotas; expect no plan overrun and no duplicate ERP IDs, including `SUPER_ADMIN` with `schoolId = null` (PostgreSQL `UNIQUE ("schoolId","erpId")` allows multiple NULL `schoolId`s; lock is the only guard at baseline).
- Fault injection: force an error after lock acquisition; verify transaction rollback releases locks and nothing partially persists.

### 5.2 Cascades and deletion completeness

- `deleteSchool` (`schoolController.js`) reportedly runs a 35+-table array `$transaction`. Re-derive all tables referencing School/User and compare: newly added email/notification/reset/outbox/delivery/attempt/search/error tables must be included or have FK cascades; otherwise FK failure or orphaned PII remains.
- `deleteUser` must handle: `StudentProfile` (`RESTRICT`), `TeacherProfile` (`CASCADE`), `BugReport`, `EmailChange*`, `EmailVerification*`, `PasswordResetToken`, `Notice`, `SchoolSubscription`, `PushSubscription`, `UserNotification`, assignments/submissions, attendance, and audit trails. Run on synthetic School A user and verify zero rows in School B and no orphan PII in notification/search/error/import tables.
- Verify external Cloudinary assets are scheduled/deleted when users/schools/invoices/payments are deleted (see notifications-and-integrations reference).
- `deleteSchool` and lifecycle changes must invalidate feature contexts/caches for that school; `deleteSchool` reportedly misses cache invalidation at baseline.

### 5.3 Seed and migration-command safety

- `backend/prisma/seed.js` wipes many tables and creates hardcoded accounts/passwords with **no `NODE_ENV` guard** at baseline. `seedDemoSchool.js --reset` also exists. Never execute either against staging/production or any shared DB. Only consider in a disposable local container with synthetic env; report absence of guard and recommend explicit environment/confirmation checks.
- Add to prohibited commands unless the user explicitly confirms a disposable target: `prisma migrate reset`, `prisma db push --force-reset`, `seed.js`, `seedDemoSchool.js --reset`, `DELETE /api/schools/:id` on non-local data.
- `prisma.config.js`: `directUrl: env("DIRECT_URL")` throws when absent; document required env names for local integration and never print values.

## 6. Multi-tenant isolation test protocol

### 6.1 Provisioning

Use `assets/synthetic-tenant-spec.md`. Minimum: active School A, active School B, expired/inactive/archived school, two `SUPER_ADMIN`s (primary/non-primary, `schoolId = null`), and for A and B: primary/non-primary `ADMIN`, two `TEACHER`s assigned to different sections, one past-year-only `TEACHER`, one `ACCOUNTS`, two `STUDENT`s in different sections. Include identical `erpId` collisions across A/B and mixed-case synthetic UTR pairs. All values fake (`@example.test`, `School A`, etc.).

### 6.2 Direct-resource substitution

For every route accepting an ID (see route matrix), authenticate as each School A role and substitute synthetic School B IDs in path/query/body. Test GET/POST/PUT/PATCH/DELETE where applicable. Expected: 403/404 with no School B data, no mutation, no existence leak. Note endpoints that return 200 with empty/zero data: decide whether that's acceptable or an oracle (e.g., existence-check endpoints).

### 6.3 Indirect relationship bypasses

Walk §1.4 and test each multi-hop relation. At minimum:

1. `POST/PUT /api/timetable` and `/api/timetable/:id`: every single-FK School B permutation.
2. `POST /api/users`, `PUT /api/users/:userId`: School B `sectionId`, `classId`, `role` changes, `profileData`.
3. `POST /api/classes/:classId/sections`, `PUT /api/classes/sections/:sectionId`: School B class/section mix; section/class mismatch.
4. `POST/PUT /api/attendance`: School B `sectionId`/`studentId`; duplicate students; past-year assignment; archived student.
5. `POST/PUT /api/assignments`, `POST /api/assignments/:assignmentId/submit`: School B section/assignment; student from School B; cross-assignment submission.
6. Fee invoice/payment create/update: School B student/invoice IDs; payment `invoiceId` mismatched to another school; ensure DB rejects orphan/mismatch even if app misses.
7. Import: School B `jobId` on every `/fees/:jobId/*` step; `resolvedStudentId` from School B; `confirm` with School B student.
8. Notifications/push/search/reports: School B notification IDs, push endpoints, search terms (School B student name, ERP ID, invoice number, notice, assignment), report `classId`/`sectionId` filters.

### 6.4 Cross-school search, reports, exports, contexts

- `GET /api/search` from every role in School A with School B synthetic names, ERP IDs, invoice numbers, notice titles, assignment titles, payment UUID substrings. Baseline Payment UUID search uses `{ id: { contains: query, mode: 'insensitive' } }`; confirm school filter is present.
- Reports with School B `classId`/`sectionId`: expect empty/403/404, never School B aggregates. Check CSV/PDF/export paths too.
- Body `schoolId` spoofing (`POST /api/users`, `/api/billing/orders`, `/api/fees/invoice`) and headers `X-School-Id`, `X-Tenant-Id`, `X-Forwarded-Host`: confirm ignored or rejected; tenant comes from DB-backed `req.user.schoolId`.
- `POST /api/schools` cross-school invoice number collision: `FeeInvoice.invoiceNumber` is globally `@unique`; test whether `409` leaks existence of School B's synthetic invoice number, and whether same invoice number is allowed in different schools by design.
- `DELETE /api/users/:userId` and `DELETE /api/schools/:id`: with synthetic School A target, verify zero collateral row changes in School B (row counts by table before/after).
- Client tenant switch: login A, then logout/login B in same browser context; inspect Zustand store, `localStorage`, `sessionStorage` (`redirectAfterLogin`), unread count, and `--app-theme-color` for residue from A. Repeat with mobile SecureStore/logout.

### 6.5 Evidence rule

For each test capture: test ID, caller school tag and role, method/path, target school tag/resource tag, status code, response keys/counts (redacted), DB delta (which synthetic rows changed), and result (`pass`, `fail`, `needs-review`). Do not paste full real or synthetic response bodies containing tokens; use key/count summaries. Use `assets/two-tenant-api-matrix.csv` for the raw matrix.

## 7. Maintaining this reference

Update this file when adding/removing models, enums, migrations, indexes, tenant anchors, FK/cascade behavior, lock helpers, or deletion routines. Re-run the catalog checks on every new migration and record the current baseline commit/date at the top. If a missing FK/index/lock is remediated, move it from "baseline drift" to a verified-fixed note with its regression test path.
