# Business Logic, Finance, and Academic Workflows

Use this reference for functional and integrity testing of SchoolChakra's fee ledger, UPI verification, bulk imports, attendance/calendar, timetable, classes, assignments, notices, SaaS billing/subscriptions, and cross-client contract bugs. Every baseline observation below is a hypothesis until re-verified at current HEAD and reproduced locally/in isolated staging with synthetic tenants.

## Contents

1. [Money and unit contracts](#1-money-and-unit-contracts)
2. [Fee ledger and UPI verification](#2-fee-ledger-and-upi-verification)
3. [7-stage bulk fee import](#3-7-stage-bulk-fee-import)
4. [Attendance and academic calendar state machine](#4-attendance-and-academic-calendar-state-machine)
5. [Timetable, classes, assignments, notices](#5-timetable-classes-assignments-notices)
6. [SaaS billing, plans, and subscriptions](#6-saas-billing-plans-and-subscriptions)
7. [Feature gates and limits from the business side](#7-feature-gates-and-limits-from-the-business-side)
8. [Functional and contract regression checks](#8-functional-and-contract-regression-checks)
9. [Boundary and negative-case suite](#9-boundary-and-negative-case-suite)
10. [Maintenance](#10-maintenance)

## 1. Money and unit contracts

Currency mixing is a recurring defect class. Verify every touched endpoint against this matrix:

| Boundary | Input | Stored | Returned / displayed |
|---|---|---|---|
| `POST/PUT /api/fees/invoice`, `POST/PUT /api/fees/payment` | INR as number/string with max 2 decimals, range `0.01..21474836` (baseline Zod `feeSchemas.js`) | Integer paise in `FeeStructureItems.amount`, `FeeInvoice.totalAmount`, `Payment.amount` (`Int`) | `/api/fees/*`, `/api/dashboard/*`, `/api/import/fees/:jobId/preview` return **paise** |
| Fee reports `GET /api/reports/fees/*` | Query filters (dates/class/section in INR/date) | Underlying DB paise | `ReportDTOs.js` converts paise -> **INR**; never divide again on the client |
| SaaS billing `/api/billing/*`, `PlanPricing.price` | Major currency units | `PaymentOrder.amount`/`PaymentTransaction.amount` `Decimal(10,2)`; `PlanPricing.price` is `Float` | Major units; check `paymentProcessing.service.js` `Number(x.toString())` round-trips |
| Mobile/PDF documents (`InvoiceDocument.jsx`, `PaymentReceiptDocument.jsx`, `mobile/src/lib/feeDocuments.ts` + fee screens) | From API paise or INR per endpoint | n/a | Explicit conversion; verify no double ×100 or ÷100 |
| Mobile UI inputs (assignments/fees forms) | Check each screen's schema against backend Zod (`feeSchemas.js`, `assignmentSchemas.js`) | n/a | Contract parity |

Test exact values at boundaries: `0.01`, `0.10`, `0.20` (sum), `19.99`, `100.999` (reject), `21474836`, `21474836.47`, `21474836.48`, `2147483647` (INT4 max paise), `0`, `-1`, `"100abc"`, `"4x"`, `"1e3"`, `NaN`, `Infinity`. Assert exact stored integer paise and returned numbers, not truthiness.

## 2. Fee ledger and UPI verification

Targets: `backend/src/controllers/feeController.js`, `backend/src/routes/fee.routes.js`, `backend/src/validators/feeSchemas.js`, `backend/src/utils/invoiceLock.js`, `backend/src/repositories/{FeeSummaryRepository,TransactionHistoryRepository}.js`, `backend/src/controllers/dashboardController.js`, frontend/mobile fee screens.

### 2.1 Endpoint behavior checklist

| Endpoint | Baseline risks to re-verify | Tests |
|---|---|---|
| `GET /api/fees/summary` | Unpaginated; reportedly includes archived students | Add synthetic archived student with invoice; confirm inclusion/exclusion vs product intent; large-data shape |
| `GET /api/fees/history` | Unpaginated; student sees own only | Student A requests history; confirm no Student B rows/payments; test pagination params |
| `GET /api/fees/invoices/:id`, `/payments/:id` | Reportedly over-fetches `school`, `settings`, student `email`/`phoneNo`; no UUID param Zod | As Student A request Student B invoice/payment ID -> 403/404; inspect keys; malformed id -> clean 400 |
| `POST /api/fees/invoice` | Student/school IDs must be same school and active (?) | Cross-school studentId; archived student; duplicate invoiceNumber across schools (`@unique` globally -> 409 oracle); cross-tenant class/section if accepted |
| `PUT /api/fees/invoice/:id` | Amount recompute; paid amount interaction; lock | Update total below paid amount; cross-school id; archived invoice |
| `DELETE /api/fees/invoice/:id` | Reportedly hard delete, orphans Cloudinary screenshots; lock usage | Invoice with SUCCESS payment; invoice with pending UPI screenshot (check asset cleanup); FK `Payment.invoiceId` RESTRICT |
| `POST /api/fees/payment` (`recordPayment`) | Reportedly ignores `PENDING_VERIFICATION` UPI payments -> double-collection risk; lock must be inside transaction | Create invoice with pending UPI proof for full remaining due, then record manual payment for full remaining due; inspect remaining/overpayment; then approve UPI -> is school overpaid/credited? |
| `PUT /api/fees/payment/:id` | Reportedly allows editing `REJECTED`/`SUCCESS` payments | Change amount/status of SUCCESS payment; verify lock + totals invariant |
| `DELETE /api/fees/payment/:id` | **Reportedly missing `$transaction` + `lockInvoiceForUpdate`** (`feeController.js` ~575-590) | Concurrent: delete a payment and record another payment/verify on same invoice (5-10 parallel on local DB); check final totals vs payments sum; race invoice balance |
| `GET /api/fees/upi/pending` | Role/scope; pagination | ACCOUNTS/ADMIN only; school scoping |
| `GET /api/fees/upi/:invoiceId/uri` | `tr=TXN${Date.now()}` non-persistent, collision-prone; amount must equal remaining due; student self only | Two requests within same ms unlikely; inspect code for missing uniqueness/persistence; Student A requests Student B invoice; paid invoice behavior |
| `POST /api/fees/upi/:invoiceId/submit` | `uploadImage.single('screenshot')`; creates `Payment` status `PENDING_VERIFICATION`; self-verify block; duplicate UTR handling; mixed-case race | Submit with synthetic PNG + synthetic UTR; duplicate submit case variants `utr0001` vs `UTR0001` concurrently; cross-school invoice; archived school/student |
| `POST /api/fees/upi/:paymentId/verify` | Approve/reject; reject reportedly omits reviewer (`receivedBy`); self-verification block; lock + transaction | Student verifying own payment -> 403; ACCOUNTS approving pending -> invoice paid/remaining update; rejecting -> status REJECTED with reviewer missing?; approve already-rejected/approved payment -> idempotency/error; concurrent approve+reject same payment |
| Fee routes gating | `requireFeature(fees)`, roleMiddleware per route | Disabled plan -> direct API 403 even with valid ids |

### 2.2 UTR uniqueness and partial index (critical financial integrity)

Migration `20261217183000_payment_active_utr_unique` defines:

```sql
CREATE UNIQUE INDEX "Payment_schoolId_utr_active_key"
ON "Payment" ("schoolId", "utr")
WHERE "utr" IS NOT NULL AND "status" <> 'REJECTED';
```

- The index is **case-sensitive** while the application duplicate check is reportedly case-insensitive (`mode: 'insensitive'`). On a real PostgreSQL local/staging DB, create two submissions in the same school with `utr = 'testutr0001'` and `'TESTUTR0001'` (sequentially and concurrently 5 requests each). If both rows are inserted, report as High financial-integrity defect (CWE-362/CWE-682) with the exact index definition and rows (synthetic).
- Also test: whitespace variants (`' testutr0001 '` vs `'testutr0001'`), duplicate after first is REJECTED (should be allowed), NULL UTR (multiple allowed), same UTR in School A and School B (should be allowed), duplicate on same invoice.
- Verify query/index behavior with `EXPLAIN` on local DB and capture `pg_indexes.indexdef`.
- Recommended fix direction: trim/normalize UTR on write and create a `LOWER("utr")` partial unique index after deduplicating existing rows via a migration.

### 2.3 `deletePayment` locking race

1. On a disposable local DB, create synthetic invoice total 1000.00 INR (100000 paise) and payment P1 of 400.00 INR (40000 paise).
2. Concurrently (bounded 5-10 requests): `DELETE /api/fees/payment/P1` and `POST /api/fees/payment` for 400.00 INR on the same invoice (or `POST /upi/:invoiceId/verify` on pending payment).
3. Inspect `FeeInvoice` paid/remaining fields, all `Payment` rows, and whether sum(payments) equals recorded paid amount. Baseline reportedly lacks transaction/lock on delete -> lost update/overpay.
4. Repeat with two simultaneous deletes of different payments; repeat approval vs delete of pending payment. Record exact DB delta and status codes.

### 2.4 Pending-UPI double-collection

Create invoice 1000 INR; student submits UPI proof for 1000 INR (`PENDING_VERIFICATION`). ACCOUNTS records manual payment 1000 INR (`POST /api/fees/payment`). Verify whether `recordPayment` rejects due to `remainingDue` or ignores pending payment (baseline reportedly ignores). If invoice becomes fully paid while a pending payment still exists, approving it later must not over-credit; test verify-after-paid. Expected: calculate `remainingDue` considering pending payments or cancel pending proofs when recording manual payment; reject overpayment/duplicate.

### 2.5 Transaction & lock verification

- `lockInvoiceForUpdate(tx, invoiceId, schoolId)` in `backend/src/utils/invoiceLock.js` must issue `SELECT ... FOR UPDATE` scoped to `schoolId`; verify in real Prisma transaction (two services calling concurrently -> second blocks until first commits).
- Verify every path mutating invoice totals uses it inside `$transaction`: `recordPayment`, `updatePayment`, `deletePayment`, UPI submit/verify, invoice update/delete, import confirm.
- Check `Payment.schoolId` vs invoice's `schoolId` equality at write time even though DB FK is missing (see `database-and-tenancy.md`).

## 3. 7-stage bulk fee import

Targets: `backend/src/services/feeImportService.js`, `backend/src/controllers/importController.js`, `backend/src/routes/import.routes.js`, `backend/src/validators/importSchemas.js`, `backend/src/utils/spreadsheetParser.js`, `frontend/src/components/BulkImport.jsx`/`FeeImportWizard.jsx` (verify filenames), `packages/shared/src/types/*`, `mobile` fee import wizard.

### 3.1 State machine

`ImportJob.status` transitions (verify from service/Prisma enum): `UPLOADED` -> `VALIDATED` -> `MATCHED` -> `AWAITING_RESOLUTION` (when ambiguities) -> `READY_FOR_PREVIEW` -> `READY_FOR_CONFIRMATION` -> `PROCESSING` -> `COMPLETED`, with `FAILED` terminal/retryable. Endpoints under `/api/import/fees`: `POST /upload`, `POST /:jobId/validate`, `/:jobId/match`, `/:jobId/reconcile-matching`, `/:jobId/resolve`, `GET /:jobId/ambiguous-rows`, `POST /:jobId/preview`, `POST /:jobId/confirm`.

Check:
- Out-of-order transitions rejected with clean 4xx.
- Every `:jobId` query includes `schoolId` from token; School B `jobId` cannot be validated/matched/resolved/previewed/confirmed.
- `resolve` body `resolvedStudentId` must belong to same school and be active (not archived); replay/duplicate resolve idempotent or clean error.
- Concurrent `confirm` on same job (5 requests) -> exactly one set of invoices/payments created; others clean 409/400.
- `FAILED` job retry/cleanup endpoint: baseline reportedly missing; stuck jobs leave raw PII in JSONB.

### 3.2 Parsing and numeric integrity

- `POST /upload` uses `multer.memoryStorage` 5MB, extension-only filter (`.xlsx`/`.csv`), no MIME check, no `files: 1`. Test double file field, wrong extension, spoofed MIME with benign file, empty file, oversize rejection.
- **ExcelJS memory risk**: `spreadsheetParser.js` reportedly calls `workbook.xlsx.load(buffer)` before enforcing `MAX_SPREADSHEET_ROWS = 5000`, and `exceljs ^4.4.0` parses the whole ZIP. Create a *small synthetic* multi-sheet/sparse XLSX to inspect decompressed sheet/row expansion behavior; do not build large zip bombs. Report DoS risk with static evidence and file-size threshold; recommend streaming/row cap before full parse or safer parser.
- Numeric fields for fees: baseline report of `Infinity`, values > INT4 max, `amountPaid > totalFee`, trailing junk (`"100abc"`, `"4x"`), `100.999`, negative/zero, local-TZ `new Date(year, month-1, 10)` dueDate. Build a small synthetic CSV/XLSX containing each malformed value in separate rows and walk upload -> validate -> preview -> confirm; expected: row-level validation errors, no DB write for invalid rows, no 500/overflow.
- Date handling: dueDate parsed in server local TZ; run parser unit/script under `TZ=UTC` and `TZ=Asia/Kolkata` to show off-by-one; recommend strict UTC/`YYYY-MM-DD` parsing. (Check shell timezone override on Windows vs WSL/local node with `TZ` env if supported; otherwise unit-test with explicit dates.)
- Case sensitivity: `erpIdMap` reportedly case-sensitive; test student `erpId` `STU-A1` in file vs `stu-a1` in DB; define expected normalization (match ERP IDs per repo convention).
- Ambiguity resolution: duplicate names/classes in sheet; two students same name; verify ambiguous rows listing and `reconcile-matching`; ensure skipping it doesn't leave `MATCHED` inconsistent.

### 3.3 Matching against students

- Archived/inactive students: baseline reportedly matched; verify whether import creates invoices/payments for archived students. Expected deny with row error.
- Multi-school: file containing School B student's `erpId` (collision) must never match School B; query scoped by `schoolId`.
- Payment rows applied to invoices: verify allocation logic, overpayment handling, partial payment creation, pending vs success status mapping, and lock/transaction on confirm.
- PII retention: inspect `ImportJob` row after completion — `spreadsheetData`, `matchingData`, `previewData` JSONB contain names/parent info/phones/amounts. There is reportedly no TTL or delete endpoint. Report as privacy/retention finding; recommend deleting raw payload after preview/confirm and/or TTL purge.

### 3.4 Shared/frontend contract drift

- `FeeImportStatus` in `@schoolchakra/shared` reportedly includes `'CONFIRMED'` while backend emits `'READY_FOR_CONFIRMATION' | 'PROCESSING' | 'COMPLETED'` (verify exact enum/type at HEAD). Compare `packages/shared/src/types/`, `FeeImportWizard.tsx`, and backend responses; test wizard step branch for real statuses.
- `FeeImportWizard.jsx` reportedly drops `jobId` on step 2-4 errors (state reset) and lacks failure display; `BulkImport.jsx` error CSV sharing uses `shareCsvText`; `shareCsvText` uses `cacheDirectory` (verify path safety and cleanup).
- Verify CSV export formula neutralization (`neutralizeCsvCell` prefixes `=`, `+`, `-`, `@`, `\t`, `\r` with `'`) and test leading-space variants (`" =SUM(A1)"`), embedded newlines, and MIME `text/csv; charset=utf-8`.

## 4. Attendance and academic calendar state machine

Targets: `backend/src/controllers/attendanceController.js`, `academicCalendarController.js`, `backend/src/services/academicCalendarService.js`, `backend/src/routes/attendance.routes.js`, `academicCalendar.routes.js`, `backend/src/utils/cron.js`, `frontend/src/pages/Attendance.jsx`, `AcademicCalendar.jsx`, mobile attendance screens.

### 4.1 Attendance states and transitions

Expected flow: draft mark -> `Save Temp` (`isLocked: false`, `isSaved: true`) -> `Lock` (`isLocked: true`) -> `Unlock` (admin only; `isLocked: false`) -> `Final Save` (`isSaved: true`), plus 48h auto-save cron for locked attendance older than 48h.

- **Feature + context**: requires `attendance` feature, `requireSchoolContext`, roles per route; `TEACHER` must have current-year `TeacherAssignment` for the section.
- **Working-day guards**: marking/locking/saving on `HOLIDAY`, `VACATION`, or Sunday (calendar defaults + overrides) should be blocked with clean error. Baseline has `attendanceHolidayGuard.test.js`; verify both `attendance` and `academic-calendar` overrides affect it. Test half-day/custom day statuses if enum allows.
- **Date rules**: future dates, dates before student admission, archived students, students not in section, duplicate `studentId` in one mark request. Baseline reportedly misses future/pre-admission/duplicate checks.
- **Lock/unlock bugs to verify**:
  - `TEACHER` allowed to call `PUT /api/attendance/unlock` (route roles reportedly include TEACHER) -> horizontal/vertical privilege issue.
  - Unlock allowed when `{ isLocked: false, isSaved: true }` (reportedly only checks `isLocked`).
  - Unlock emits `ATTENDANCE_LOCKED` instead of `ATTENDANCE_UNLOCKED` (`attendanceController.js` ~245-251) -> wrong notification/audit event.
  - `PUT /save` reportedly skips requiring existing lock; direct `draft -> saved` possible.
  - `deleteMany` + `createMany` save path reportedly drops `remarks`/`studentProfileId` columns; verify data loss on re-save.
  - `unlock` / `save` audit actor and payload correctness.
- **Cron**: `backend/src/utils/cron.js` schedules `0 0` auto-save for locked attendance older than 48h only when `NODE_ENV === 'production'` and `*/14` keepalive. Verify query timezone/age boundary (47h vs 49h), idempotency, and note `ATTENDANCE_AUTO_SAVED` outbox event reportedly unwired. Do not trigger production cron.
- **Read path**: `GET /api/attendance?sectionId=&date=&studentId=` reads raw `req.query`; any TEACHER at baseline; unpaginated fallback. Test STUDENT requesting another student/section -> must be self-only; TEACHER unassigned section -> should fail (baseline gap); archived section/student.

### 4.2 Academic calendar

- Routes under `/api/academic-calendar`: `GET /status`, `GET /today`, `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`; feature `academic_calendar`; writes `ADMIN`.
- `updateOverrideSchema` reportedly skips `superRefine` cross-field validation when only one of `startDate`/`endDate` is sent -> `PUT` can create `endDate < startDate` or invalid ranges. Test partial PUT with only `startDate`, only `endDate`, both, neither.
- `POST /` overlap check reportedly non-transactional; race test with 5-10 concurrent overlapping overrides for same school -> check duplicate/overlapping rows; recommend advisory lock or exclusion constraint.
- `listOverrides` reportedly misses overlapping ranges / containment logic; test filters relative to date ranges.
- `GET /today`: verify UTC vs local date at 00:00-05:30 IST boundary (see below).
- `DELETE /:id` lacks UUID Zod; cross-school id must fail.

### 4.3 Timezone and metric drift

- Host TZ: `dashboardService.js`, `ReportEngine.js` (~69-70), `feeImportService.js` (~487 `new Date(year, month-1, 10)`), and reports use process-local time. Run local tests with `TZ=UTC` vs `TZ=Asia/Kolkata` (or inject dates) around `2026-03-31T18:30:00Z` (IST 2026-04-01 00:00) and `2026-12-31T20:00:00Z` (IST 2027-01-01 01:30) to show "today"/month attribution differences. Contract in `AGENTS.md`: attendance/calendar use UTC midnight; reports should be explicit.
- Metric drift: dashboard attendance percentage reportedly uses `PRESENT + LEAVE` while reports count `PRESENT` only; summary denominator `max(workingDays * studentCount, totalMarked)` vs ranking denominator `COUNT(a.id)`. Construct a synthetic section with known present/leave/absent/late rows and compare dashboard vs report outputs; report inconsistent metrics.
- Leap-day 5-year report window (`ReportEngine.js` ~73): generate synthetic attendance on `2028-02-29` and range spanning leap year; verify included correctly.
- `academicCalendar` "today" at early IST morning vs UTC.

## 5. Timetable, classes, assignments, notices

### 5.1 Timetable (`/api/timetable`, feature `timetable`, writes ADMIN)

- Five-FK entity `TimeTableEntry`: `classId`, `sectionId`, `subjectId`, `teacherId`, `periodId`. For `POST /` and `PUT /:id`, test each single-FK School B substitution and archived/inactive target (Class/Section/Subject/Teacher/Period). Baseline reportedly omits `isArchived`/`isActive` checks.
- Verify `sectionId` belongs to `classId`; `subjectId` belongs to school and section mapping if applicable; teacher belongs to school; period belongs to school.
- `Period`: no `HH:MM` format validation and no `startTime < endTime` at baseline (`timetableSchemas.js`). Test `25:00`, `9:00` vs `09:00`, `start == end`, `start > end`.
- Double-booking: same teacher two classes same slot, or same class/section slot -> 409 via DB; test update path (moving entry into conflict).
- Delete semantics: `Period` and `TimeTableEntry` hard delete while `Subject` soft delete (`DELETE /subjects/:id` archives). Check entries referencing deleted period/subject, orphan handling, and feature/role gates.
- Reads: student/teacher see entries; verify a STUDENT only sees own class/section timetable, TEACHER sees personal, not other school.

### 5.2 Classes and sections (`/api/classes`, `base + ctx`, reads ADMIN/TEACHER/ACCOUNTS, writes ADMIN, no feature gate)

- List/create/update class; create/update/delete section under class. Verify `schoolId` path via class; test School B `classId`/`sectionId` on every route.
- `PUT /sections/:sectionId` reportedly doesn't check `isArchived: false`; `DELETE /sections/:sectionId` hard delete — test deleting section with students/attendance/timetable references; capture FK error vs cascade; ensure cross-school delete impossible.
- Roster reads `GET /sections/:sectionId/students`, `/:classId/students`: pagination schema with unpaginated fallback; baseline any TEACHER can read any section. Test `TEACHER` unassigned section, archived students, `sectionId` not under `classId`, `limit` extremes, and archived/inactive classes.
- Class/section name uniqueness per school (`@@unique([classId, name])`); duplicate errors must be clean 409 not leaked SQL.

### 5.3 Assignments (`/api/assignments`, feature `assignments`)

- `GET /` list: reads raw `req.query.sectionId`; any TEACHER; unpaginated fallback. Test section scoping per role: STUDENT sees assignments for own section and not archived (unless defined); TEACHER only assigned sections (baseline gap).
- `GET /:assignmentId/submissions`: any TEACHER at baseline including archived assignments; test Teacher A reading Teacher B's assignment submissions in same school and other school.
- `POST /`: `uploadDocument.single('file')` (10MB); reportedly any TEACHER can create for any section; unvalidated `dueDate` (past/invalid date accepted). Test dueDate past, invalid format, cross-school section, file MIME/extension/size, Cloudinary cleanup on validation failure (mock).
- `POST /:assignmentId/submit` (STUDENT): self only, own school, assignment targeted to student's section, not past dueDate (baseline reportedly no dueDate enforcement), no resubmission route (verify product spec). URL safety helper `isSafeHttpUrl` reportedly allows `http:` — check whether submission stores file URL or link; if URL accepted, require `https` (and reject credentials in URL). Cross-school/other-student submission must fail.
- Archived assignment behavior: students must not see/submit archived; teachers must not list archived unless explicitly allowed.
- File storage: Cloudinary public URLs for student homework; see `notifications-and-integrations.md`.

### 5.4 Notices (`/api/notices`, feature `notices` core, reads all school roles, writes ADMIN/TEACHER)

- `GET /`: pagination with unpaginated fallback; filter by role targeting: student sees notices targeted to `STUDENT` or all; teacher sees `TEACHER`/all; admin sees all. Verify a notice targeted to `ADMIN` is not returned to students; cross-school isolation.
- `POST /`: `targetRoles` accepts `SUPER_ADMIN` at baseline and `TEACHER` can target `ADMIN`/`ACCOUNTS`. Test invalid roles, empty vs omitted normalization, cross-school `sectionId`/`classId` target if supported, title/body length limits.
- `PUT /:id`: author-or-`ADMIN` edit rule; no `isArchived: false` check (archived notice editable); test Teacher A editing Teacher B's notice -> 403. `DELETE /:id`: author-or-ADMIN; hard delete; test audit/notification.
- Emits `NOTICE_CREATED`, `NOTICE_UPDATED`, `NOTICE_DELETED` events (see notifications reference); verify audience only same-school targeted roles.

## 6. SaaS billing, plans, and subscriptions

Targets: `backend/src/controllers/billing.controller.js`, `backend/src/services/billing/billingOrder.service.js`, `paymentProcessing.service.js`, `paymentProvider.interface.js`, `providers/*`, `backend/src/controllers/{planController,featureController,planFeatureController,schoolSubscriptionController,schoolOverrideController,globalFlagController}.js`, `frontend` super-admin billing screens.

### 6.1 Billing endpoints (`/api/billing`, `auth + schoolActiveMiddleware`)

- `GET /orders` (`SUPER_ADMIN`), `GET /orders/school/:schoolId` (`SUPER_ADMIN`/`ADMIN`), `POST /orders` (`SUPER_ADMIN`/`ADMIN`), `POST /orders/:id/cancel`, `POST /orders/:id/simulate` (`SUPER_ADMIN`, body validated, blocked when `NODE_ENV === 'production'`).
- **ADMIN tenant boundary**: ADMIN from School A must only read/create/cancel orders for School A. Test `GET /orders/school/SCHOOL_B`, `POST /orders` with body `schoolId = SCHOOL_B`, cancel School B order ID, list `GET /orders` as ADMIN (403), simulate as ADMIN (403). Baseline has no `:schoolId`/`:id` UUID Zod.
- **Orphaned order**: `billingOrder.service.js` reportedly creates `PaymentOrder` `CREATED` before calling provider; if `DummyProvider` throws in production (or provider failure), order remains orphaned. Verify source; in local test mock provider failure and inspect order state; recommend transaction/status handling.
- **No idempotency** on `POST /orders`: double-click/duplicate request can create two orders. Test two identical requests; report as reliability/financial finding (Medium) with synthetic plan.
- **Free plans** (`price === 0`) reportedly still routed through `DUMMY` provider; verify expected flow (should activate without payment?).
- **Amount precision**: `PlanPricing.price` `Float` vs `PaymentOrder.amount` `Decimal(10,2)`; create plan price `19.99`, `0.1`, `0.2`, `21474836.47` (check Decimal(10,2) max 99,999,999.99), verify stored/displayed/converted values. Look at `Number(x.toString())` in `paymentProcessing.service.js`.
- **ONCE plan sentinel**: `2099-12-31T23:59:59.999Z` synced to `School.validUntil`; verify assignment/extend/reactivate behavior and that sentinel does not produce timezone drift.
- **`simulate` concurrent**: fire 5-20 parallel `POST /orders/:id/simulate` for same synthetic order in non-production; partial unique index `PaymentTransaction_paymentOrderId_success_key` (`WHERE status = 'SUCCESS'`) should permit exactly one SUCCESS; check error handling and school/subscription entitlement/cache update idempotency.
- **No billing webhook**: baseline has no provider webhook endpoint; note when new provider added, add signature/state tests (API10).

### 6.2 Plans, features, plan-features, diagnostics

- `/api/plans`: CRUD + pricing CRUD (`POST /:id/pricing`, `PUT /:id/pricing/:pricingId`, `DELETE /:id/pricing/:pricingId`); `SUPER_ADMIN` only. No `:id`/`:pricingId` UUID Zod at baseline. Pricing create/update/delete reportedly skip `invalidateAllFeatureContexts` -> stale feature context up to 30s. Test create/delete plan with dependent subscriptions; error handling direct `res.status().json({error})` may leak Prisma messages (see API matrix §4.4).
- `/api/features`: CRUD feature registry (`SUPER_ADMIN`); core features (`students`,`teachers`,`notices`) protection: try deactivate/delete via API; verify behavior.
- `/api/plan-features`: `GET /:planId`, `POST /`, `PUT /:id`, `DELETE /:id`. **`updatePlanFeature` reportedly sets `limitValue: null` when omitted** (`planFeatures.controller.js` ~72) — verify by PUT without `limitValue` on a limited feature; data loss. Also missing UUID params.
- `/api/diagnostics`: `GET /features/:schoolId` (`SUPER_ADMIN`); no UUID Zod; verify no PII in feature context output.
- Subscription administration:
  - `/api/subscriptions/schools`: `GET /:schoolId`, `POST /:schoolId/{assign,suspend,reactivate,cancel,extend}` — **zero Zod at baseline**. Test missing fields, non-existent school UUID (FK 500), invalid status transitions, `extend` with past date, concurrent assign/suspend.
  - `/api/subscriptions/overrides`: `GET /:schoolId`, `POST /:schoolId` (body schema), `PUT /:id/archive`; create doesn't verify school exists -> FK 500; verify override precedence and cache invalidation.
  - `/api/subscriptions/global-flags`: `GET /`, `POST /`, `PUT /:id/archive` — **zero Zod**; test core feature kill-switch blocked; cache invalidation after changes.
- Feature cache stale tests: after changing subscription/override/flag via API, immediately call a gated endpoint (within 30s) and record whether old decision persists; then repeat against a second process/replica if available. Note expected invalidation points.

## 7. Feature gates and limits from the business side

See `auth-rbac-and-privacy.md` §8 for evaluator precedence. In business workflow tests:

- Disabled `fees` must block `/api/fees/*` and `/api/dashboard/accounts` (has `requireFeature(fees)`); disabled `reports` blocks report endpoints; disabled `attendance` blocks attendance routes; disabled `bulk_import` blocks `/api/import/*`; disabled `timetable`, `assignments`, `academic_calendar` on their routers; core `notices` cannot be disabled.
- `students`/`teachers` feature and plan limits: quota limits enforced via `enforceUserQuota`/`assertUserQuotaInTx` including bulk import. Note `/api/classes` and `/api/users` list have no feature middleware — verify whether `students`/`teachers` feature is meant to gate creation only (quota) or also access; report ambiguity if UI/plan semantics expect gating.
- `bots`/feature UI: zero client-side feature gating at baseline means UI may show links that 403; functional QA issue if UI does not hide based on `/api/features`/subscription info (verify what `/api/auth/me` or features endpoint returns to clients).

## 8. Functional and contract regression checks

These are baseline candidates to verify against current source and reproduce with synthetic data (all are defects when still present):

| Candidate | Baseline observation | Verification |
|---|---|---|
| Blank optional email/phone rejected | `backend/src/validators/userSchemas.js` rejects `""` for optional `email`/`phoneNo`; web callers `AdminUserProfile.jsx`, `SuperAdminProfile.jsx`, `Profile.jsx`, `SchoolDetail.jsx`, `SuperAdminManagement.jsx` send `""` when cleared | As ADMIN create/update synthetic teacher with `email: ""` or `phoneNo: ""` -> 400; identify each caller; expected normalize `""` -> `undefined`/`null` in UI or accept empty in schema consistently |
| Login missing `schoolId` | `frontend/src/pages/Login.jsx` no school selector/input while backend supports optional `schoolId`; mobile schema validates optional `schoolId` | Two synthetic schools share `erpId`; web login cannot disambiguate; check copy/UX |
| School create drops `adminEmail` | `schoolController.js` ~77 reportedly omits `adminEmail` when creating school + primary admin; `SchoolsManagement.jsx` silently skips admin creation if `adminName` sent without `adminPassword` | POST `/api/schools` with admin fields and synthetic email; inspect created admin email and `SCHOOL_CREATED` event/notification; UI test for partial fields |
| Bug filter invalid status | `paginationSchemas.js` `bugQuerySchema` accepts `'RESOLVED'` though `BugStatus` is `OPEN|IN_PROGRESS|CLOSED` | `GET /api/bugs?status=RESOLVED` as SUPER_ADMIN -> Prisma validation error/500 or leak; expected clean 400 |
| `FeeImportStatus` drift | Shared type has `'CONFIRMED'`; backend emits `'READY_FOR_CONFIRMATION' | 'PROCESSING' | 'COMPLETED'` | Compare shared types/wizard and backend service; drive wizard state with actual responses |
| `SuperAdminDashboard` plan name | Reads `school.plan?.name` (relation reportedly nonexistent, API returns subscription/plan elsewhere) -> always `'Standard'` | Seed school on paid plan; inspect rendered value and API shape |
| Stub reports | `GET /api/reports/attendance/comparative` returns 501; `chronic-absentees` stub or legacy `getChronicAbsentees` | Call both endpoints as ADMIN with synthetic data; check UI links/error states |
| Other UI bugs | See `frontend-and-mobile-audit.md` for `Settings.jsx` overwrite, `Fees.jsx` fan-out/error swallowing, report filter races, modal state, `Attendance.jsx` silent errors | Reproduce with Playwright/component tests |

Also check for regressions from PRs #37-#47: design tokens/Warm Campus sync, notification engine outbox/Resend/Inngest, `User.email`/`phoneNo` split migration, admin & self-service password reset, 2-step email change OTP/verification/revoke, API host hotfix, and `phase1`-`phase5`/`scope1PartialFixes` C1-C13 fixes (see `backend/tests/` files and `git log`).

## 9. Boundary and negative-case suite

Apply to every changed endpoint and include in regression tests:

- **Strings**: empty, whitespace-only, leading/trailing spaces, Unicode/emoji, very long strings (just over max length), null bytes, HTML/script tags in notice/assignment/remark fields (render safety).
- **Numbers**: `0`, `-1`, `0.001`, `0.01`, `100.999`, `21474836`, `21474836.47`, `21474836.48`, `2147483647`, `2147483648`, `NaN`, `Infinity`, `"100abc"`, `"4x"`, `"1e3"`.
- **Pagination**: `page=0`, `-1`, `999999`, `limit=0`, `limit=10000`, non-numeric, duplicate `page`/`limit`; list endpoints with fallback when `page`/`limit` absent (verify bounded default, not unbounded).
- **Dates**: leap day `2028-02-29`, month-end/year-end, IST `00:00-05:30` window (`2026-03-31T18:30:00Z`), invalid calendar dates (`2026-02-30`), reversed ranges.
- **Entity states**: archived/inactive parent/child, expired school, disabled feature, user account disabled/archived, past-year academic assignment, deleted section/subject/period.
- **Query semantics**: duplicate keys (`?role=ADMIN&role=TEACHER`), array syntax (`?role[]=ADMIN`, `?status[$ne]=x`), unknown params, overposting `schoolId`/`role`/`isPrimary` in bodies, extra fields. Under Express 5 routes using `validate({ query })` must read `req.validatedQuery`; confirm by sending values that only pass when coerced/validated (e.g., `limit=10` string -> number).
- **Idempotency/concurrency**: duplicate submits, replay of approval/cancel/confirm, bounded parallel bursts.

## 10. Maintenance

Update this reference when fee/UPI/import/attendance/calendar/timetable/assignment/notice/billing/plan/subscription routes, services, schemas, or migrations change; when currency/date contracts change; or when feature keys/limits change. If an item listed as a baseline risk is fixed, record the commit and regression test in the registry and adjust this file's wording so future audits do not re-report fixed behavior without checking.
