# SchoolChakra — Notification Event Audit Report

> **Status:** Code-grounded inventory only. No application code was modified.
> **Scope:** Entire monorepo (backend, frontend, mobile, shared packages)
> **Date:** 2026-12-27

---

## Executive Summary

This audit identifies every notification event currently triggering in the SchoolChakra application, identifies events that should trigger notifications but do not, classifies them into Service Gate and Feature Gate categories, documents audiences, existing and recommended channels, and flags gaps, duplicates, and noise risks.

**Key finding:** The application has a functional browser/in-app (Web Push) notification system with 6 existing trigger points across 2 categories (`notices`, `fees`, `assignments`). No email or WhatsApp channels exist anywhere in the codebase. Approximately 17+ reasonably-expected notification events are missing entirely.

---

## 1. Architecture Overview

### 1.1 Existing Notification Stack (Backend)

| Component | File | Responsibility |
|---|---|---|
| Notification Service | `backend/src/services/notificationService.js` | Central push notification service; Web Push delivery via `web-push`; preference checking; notification logging |
| Notification Controller | `backend/src/controllers/notificationController.js` | `GET /api/notifications` (paginated list), `PUT /api/notifications/read` (mark read) |
| Push Notification Controller | `backend/src/controllers/pushNotificationController.js` | `POST /api/push/subscribe`, `/status`, `/unsubscribe` |
| Push Routes | `backend/src/routes/pushNotification.routes.js` | Subscription management routes |
| Notification Routes | `backend/src/routes/notification.routes.js` | In-app notification list/read routes |
| Push Subscription Validator | `backend/src/validators/pushNotificationSchemas.js` | SSRF-safe endpoint validation (HTTPS only, no private IPs) |

**Delivery function signatures** (all Web Push only):
- `notifyUser(userId, payload, entity)` — single user, all devices
- `notifySchoolByRoles(schoolId, roles[], payload, entity)` — all users in school matching roles
- `notifySection(sectionId, payload, entity)` — all students in a section
- `notifySchool(schoolId, payload, entity)` — everyone in school (defined but **not called** by any controller)

**Default preference categories** (`notificationService.js` lines 33-37):
```js
const DEFAULT_PREFERENCES = { notices: true, assignments: true, fees: true };
```
Only **3 categories** exist. Any new event category has no preference support.

**Entity → URL resolution** (`notificationService.js` lines 48-56):
| entityType | Route |
|---|---|
| `notice` | `/` |
| `assignment` | `/assignments` |
| `invoice` | `/fees` |
| `payment` | `/fees` |
| default | `/notifications` |

### 1.2 Database Models (Prisma)

| Model | File | Purpose |
|---|---|---|
| `PushSubscription` | `backend/prisma/schema.prisma:512` | User push subscription endpoints (VAPID) |
| `NotificationLog` | `backend/prisma/schema.prisma:525` | Audit log of sent notifications (title, body, entity, target, sentCount) |
| `UserNotification` | `backend/prisma/schema.prisma:543` | Per-user in-app notification record (isRead, readAt) |
| `User.notificationPreferences` | `backend/prisma/schema.prisma:159` | `Json?` field storing per-category boolean preferences |

### 1.3 Frontend Notification Stack

| Component | File | Responsibility |
|---|---|---|
| Service Worker | `frontend/public/serviceWorker.js` | Handles `push` and `notificationclick` events; displays browser notifications; navigates on click |
| Push Utilities | `frontend/src/lib/pushNotification.js` | `subscribeToPush`, `unsubscribeFromPush`, `checkExistingSubscription`, `getPermissionState` |
| Push Hook | `frontend/src/hooks/usePushNotification.js` | React hook wrapping push utilities |
| Push Banner | `frontend/src/components/PushNotification.jsx` | Dismissible opt-in banner with 7d/30d dismiss backoff |
| Navbar Bell | `frontend/src/components/layout/Navbar.jsx` | Notification dropdown (last 5), unread badge, mark-all-read, enable prompt |
| Notifications Page | `frontend/src/pages/Notifications.jsx` | Full notification history with infinite scroll, time grouping |
| Route Resolver | `frontend/src/lib/resolveNotificationRoute.js` | Frontend entityType → route mapping |

### 1.4 Channels Currently Supported

| Channel | Implemented? | Notes |
|---|---|---|
| Browser / Web Push | **Yes** | Via `web-push` + service worker; in-app `UserNotification` records |
| In-app (polling list) | **Yes** | `GET /api/notifications` |
| Email | **No** | No email service, template, or provider anywhere in codebase |
| WhatsApp | **No** | No WhatsApp integration anywhere in codebase |
| SMS | **No** | No SMS integration anywhere in codebase |

---

## 2. Existing Notification Events (Currently Implemented)

### 2.1 New Notice Published

| Field | Value |
|---|---|
| **Event ID** | `NOTICE_CREATED` |
| **Description** | A notice is published by ADMIN or TEACHER |
| **Trigger** | `POST /api/notices` → `noticeController.createNotice` |
| **Category** | Feature Gate |
| **Notification Category** | `notices` |
| **Recipients** | All users matching `targetRoles` (defaults to STUDENT, TEACHER, ADMIN, ACCOUNTS if empty) |
| **Existing Implementation** | `notifySchoolByRoles(schoolId, roles, {category:'notices'}, {entityType:'notice', entityId})` |
| **Channels** | Browser push + in-app (`UserNotification`) |
| **Source** | `backend/src/controllers/noticeController.js:23-32` |
| **Preference-gated** | Yes (category `notices`) |

### 2.2 New Assignment Posted

| Field | Value |
|---|---|
| **Event ID** | `ASSIGNMENT_CREATED` |
| **Description** | A teacher/admin creates a new assignment for a section |
| **Trigger** | `POST /api/assignments` → `assignmentController.createAssignment` |
| **Category** | Feature Gate |
| **Notification Category** | `assignments` |
| **Recipients** | All students in the target section |
| **Existing Implementation** | `notifySection(sectionId, {category:'assignments'}, {entityType:'assignment', entityId})` |
| **Channels** | Browser push + in-app (`UserNotification`) |
| **Source** | `backend/src/controllers/assignmentController.js:33-41` |
| **Preference-gated** | Yes (category `assignments`) |

### 2.3 New Fee Invoice Generated

| Field | Value |
|---|---|
| **Event ID** | `FEE_INVOICE_CREATED` |
| **Description** | An ADMIN/ACCOUNTS user generates a fee invoice for a student |
| **Trigger** | `POST /api/fees/invoice` → `feeController.createInvoice` |
| **Category** | Feature Gate |
| **Notification Category** | `fees` |
| **Recipients** | The invoiced student |
| **Existing Implementation** | `notifyUser(studentId, {category:'fees'}, {entityType:'invoice', entityId})` |
| **Channels** | Browser push + in-app (`UserNotification`) |
| **Source** | `backend/src/controllers/feeController.js:60-68` |
| **Preference-gated** | Yes (category `fees`) |

### 2.4 Payment Recorded (Manual)

| Field | Value |
|---|---|
| **Event ID** | `FEE_PAYMENT_RECORDED` |
| **Description** | ADMIN/ACCOUNTS records a manual payment against an invoice |
| **Trigger** | `POST /api/fees/payment` → `feeController.recordPayment` |
| **Category** | Feature Gate |
| **Notification Category** | `fees` |
| **Recipients** | The student owning the invoice |
| **Existing Implementation** | `notifyUser(invoice.studentId, {category:'fees'}, {entityType:'payment', entityId})` |
| **Channels** | Browser push + in-app (`UserNotification`) |
| **Source** | `backend/src/controllers/feeController.js:122-130` |
| **Preference-gated** | Yes (category `fees`) |

### 2.5 UPI Payment Submitted (Pending Verification)

| Field | Value |
|---|---|
| **Event ID** | `FEE_UPI_PAYMENT_SUBMITTED` |
| **Description** | Student submits a UPI payment proof (UTR + screenshot) |
| **Trigger** | `POST /api/fees/upi/:invoiceId/submit` → `paymentController.submitPayment` |
| **Category** | Feature Gate |
| **Notification Category** | `fees` |
| **Recipients** | ADMIN and ACCOUNTS roles in the school |
| **Existing Implementation** | `notifySchoolByRoles(schoolId, ['ADMIN','ACCOUNTS'], {category:'fees'}, {entityType:'payment', entityId})` |
| **Channels** | Browser push + in-app (`UserNotification`) |
| **Source** | `backend/src/controllers/paymentController.js:130-139` |
| **Preference-gated** | Yes (category `fees`) |

### 2.6 Payment Approved / Rejected

| Field | Value |
|---|---|
| **Event ID** | `FEE_PAYMENT_VERIFIED` |
| **Description** | ADMIN/ACCOUNTS approves or rejects a pending UPI payment |
| **Trigger** | `POST /api/fees/upi/:paymentId/verify` → `paymentController.verifyPayment` |
| **Category** | Feature Gate |
| **Notification Category** | `fees` |
| **Recipients** | The student who submitted the payment |
| **Existing Implementation** | `notifyUser(payment.invoice.studentId, {category:'fees'}, {entityType:'payment', entityId})` |
| **Channels** | Browser push + in-app (`UserNotification`) |
| **Source** | `backend/src/controllers/paymentController.js:267-271` |
| **Preference-gated** | Yes (category `fees`) |

---

## 3. Missing Notification Events — Service Gate

These are account, onboarding, authentication, and security-related events. None currently trigger notifications.

| # | Event ID | Description | Trigger / Workflow | Recipients | Recommended Channels | Gap |
|---|---|---|---|---|---|---|
| SG-1 | `USER_CREATED` | A new user (student/teacher/admin/account) is created in a school | `POST /api/users` → `userController.createUser` | The new user (welcome), ADMIN (notification of new account) | Browser push + Email | **Missing entirely** |
| SG-2 | `USER_ENABLED` | A disabled user account is re-enabled | `PATCH /api/users/:id/enable` → `userController.enableUser` | The affected user | Browser push + Email | **Missing entirely** |
| SG-3 | `USER_DISABLED` | A user account is disabled | `PATCH /api/users/:id/disable` → `userController.disableUser` | The affected user | Browser push + Email | **Missing entirely** |
| SG-4 | `USER_ARCHIVED` | A user account is archived | `PATCH /api/users/:id/archive` → `userController.archiveUser` | The affected user | Browser push + Email | **Missing entirely** |
| SG-5 | `USER_RESTORED` | An archived user is restored | `PATCH /api/users/:id/restore` → `userController.restoreUser` | The affected user | Browser push + Email | **Missing entirely** |
| SG-6 | `USER_DELETED` | A user account is deleted | `DELETE /api/users/:id` → `userController.deleteUser` | ADMIN/SUPER_ADMIN (audit) | Email | **Missing entirely** |
| SG-7 | `ROLE_CHANGED` | A user's role is changed (e.g., TEACHER → ADMIN) | `PUT /api/users/:id` → `userController.updateUser` (role change path) | The affected user | Browser push + Email | **Missing entirely** |
| SG-8 | `PRIMARY_TRANSFERRED` | Primary admin/super-admin status is transferred | `PUT /api/users/:id` (isPrimary transfer) | Old primary, new primary | Browser push + Email | **Missing entirely** |
| SG-9 | `PASSWORD_CHANGED` | A user changes their password | `PUT /api/users/:id` (password field) — security event | The affected user | Browser push + Email | **Missing entirely** (no dedicated password-change endpoint exists; password is changed via updateUser) |
| SG-10 | `LOGIN_NEW_DEVICE` | Login from a new device/browser | `POST /api/auth/login` → `authController.login` | The logging-in user | Browser push + Email | **Missing entirely** (no device/session tracking exists) |
| SG-11 | `SCHOOL_CREATED` | A new tenant school is onboarded | `POST /api/schools` → `schoolController.createSchool` (SUPER_ADMIN) | SUPER_ADMIN, school ADMIN | Browser push + Email | **Missing entirely** |
| SG-12 | `SCHOOL_DISABLED` | School status set to INACTIVE | `PATCH /api/schools/:id/disable` → `schoolController.disableSchool` | School ADMINs | Browser push + Email | **Missing entirely** |
| SG-13 | `SCHOOL_ENABLED` | School status restored to ACTIVE | `PATCH /api/schools/:id/enable` → `schoolController.enableSchool` | School ADMINs | Browser push + Email | **Missing entirely** |
| SG-14 | `SCHOOL_ARCHIVED` | School is archived | `PATCH /api/schools/:id/archive` → `schoolController.archiveSchool` | School ADMINs | Browser push + Email | **Missing entirely** |
| SG-15 | `SCHOOL_RESTORED` | Archived school is restored | `PATCH /api/schools/:id/restore` → `schoolController.restoreSchool` | School ADMINs | Browser push + Email | **Missing entirely** |
| SG-16 | `SUBSCRIPTION_ACTIVATED` | Billing subscription payment succeeds | `paymentProcessing.service._handleSuccessfulPayment` → creates `SchoolSubscription` | School ADMIN, ACCOUNTS | Browser push + Email | **Missing entirely** (no notification in `paymentProcessing.service.js`) |
| SG-17 | `SUBSCRIPTION_FAILED` | Billing subscription payment fails | `paymentProcessing.service._handleFailedPayment` | School ADMIN, ACCOUNTS | Browser push + Email | **Missing entirely** |
| SG-18 | `SUBSCRIPTION_EXPIRED` | School subscription expires (`validUntil` passed) | Checked in `authMiddleware` / `schoolValidityMiddleware` (runtime, no event) | School ADMINs | Browser push + Email | **Missing entirely** (no cron or hook fires on expiry) |
| SG-19 | `BUG_REPORTED` | A user submits a bug report | `POST /api/bugs` → `bugController.submitBug` | SUPER_ADMIN | Browser push + Email | **Missing entirely** |
| SG-20 | `BUG_STATUS_CHANGED` | Bug report status is updated (e.g., RESOLVED) | `PATCH /api/bugs/:id/status` → `bugController.updateBugStatus` (SUPER_ADMIN) | The bug reporter | Browser push + Email | **Missing entirely** |

---

## 4. Missing Notification Events — Feature Gate

These are operational and transactional events (fees, attendance, academics, assignments, reports).

| # | Event ID | Description | Trigger / Workflow | Recipients | Recommended Channels | Gap |
|---|---|---|---|---|---|---|
| FG-1 | `ASSIGNMENT_SUBMITTED` | A student submits an assignment | `POST /api/assignments/:id/submit` → `assignmentController.submitAssignment` | TEACHER/ADMIN of the section | Browser push + In-app | **Missing entirely** |
| FG-2 | `ATTENDANCE_MARKED` | Attendance records are created/updated for a section | `POST /api/attendance` → `attendanceController.markAttendance` | Parents (not a role in system), STUDENT (self), ADMIN | Browser push + In-app | **Missing entirely** |
| FG-3 | `ATTENDANCE_LOCKED` | Attendance for a day is locked (immutable) | `PUT /api/attendance/lock` → `attendanceController.lockAttendance` | TEACHER, ADMIN | Browser push + In-app | **Missing entirely** |
| FG-4 | `ATTENDANCE_UNLOCKED` | Attendance lock is removed | `PUT /api/attendance/unlock` → `attendanceController.unlockAttendance` | TEACHER, ADMIN | Browser push + In-app | **Missing entirely** |
| FG-5 | `ATTENDANCE_SAVED` | Attendance is finalized/saved | `PUT /api/attendance/save` → `attendanceController.saveAttendance` | TEACHER, ADMIN | Browser push + In-app | **Missing entirely** |
| FG-6 | `ATTENDANCE_AUTO_SAVED` | Cron auto-saves locked attendance >48h old | `backend/src/utils/cron.js` `attendanceAutoSaveJob` (midnight) | TEACHER, ADMIN | Browser push + In-app | **Missing entirely** (cron runs silently) |
| FG-7 | `NOTICE_UPDATED` | A notice's title/content/targetRoles is modified | `PUT /api/notices/:id` → `noticeController.updateNotice` | Original target roles | Browser push + In-app | **Missing entirely** |
| FG-8 | `NOTICE_DELETED` | A notice is deleted/removed | `DELETE /api/notices/:id` → `noticeController.deleteNotice` | Original target roles | Browser push + In-app | **Missing entirely** |
| FG-9 | `FEE_INVOICE_UPDATED` | Invoice amount/month/due date is modified | `PUT /api/fees/invoice/:id` → `feeController.updateInvoice` | The student, ADMIN, ACCOUNTS | Browser push + Email | **Missing entirely** |
| FG-10 | `FEE_INVOICE_DELETED` | Invoice and payments are deleted | `DELETE /api/fees/invoice/:id` → `feeController.deleteInvoice` | The student | Browser push + Email | **Missing entirely** |
| FG-11 | `FEE_PAYMENT_UPDATED` | A payment record is modified | `PUT /api/fees/payment/:id` → `feeController.updatePayment` | The student | Browser push + Email | **Missing entirely** |
| FG-12 | `FEE_PAYMENT_DELETED` | A payment record is deleted | `DELETE /api/fees/payment/:id` → `feeController.deletePayment` (note: omits `lockInvoiceForUpdate`) | The student | Browser push + Email | **Missing entirely** |
| FG-13 | `FEE_IMPORT_COMPLETED` | Bulk fee import confirmation creates many invoices/payments | `POST /api/import/fees/:id/confirm` → `feeImportService.confirmFees` | ADMIN (who ran import), ACCOUNTS | Browser push + Email | **Missing entirely** (creates invoices with zero notifications — `confirmFees` does not call `notifyUser`) |
| FG-14 | `STUDENT_IMPORT_COMPLETED` | Bulk student import creates many user accounts | `POST /api/import/students` → `importService.importStudents` | ADMIN | Browser push | **Missing entirely** |
| FG-15 | `TEACHER_IMPORT_COMPLETED` | Bulk teacher import creates many user accounts | `POST /api/import/teachers` → `importService.importTeachers` | ADMIN | Browser push | **Missing entirely** |
| FG-16 | `CLASS_CREATED` | A new class is created | `POST /api/classes` → `classController.createClass` | ADMIN, TEACHER, ACCOUNTS | Browser push | **Missing entirely** |
| FG-17 | `SECTION_CREATED` | A new section is created under a class | `POST /api/classes/:classId/sections` → `classController.createSection` | ADMIN, TEACHER, ACCOUNTS | Browser push | **Missing entirely** |
| FG-18 | `SECTION_DELETED` | A section is deleted | `DELETE /api/classes/sections/:id` → `classController.deleteSection` | ADMIN | Browser push | **Missing entirely** |
| FG-19 | `TIMETABLE_ENTRY_CREATED` | A timetable slot is created | `POST /api/timetable` → `timeTableController.createTimeTableEntry` | TEACHER, STUDENT (section), ADMIN | Browser push + In-app | **Missing entirely** |
| FG-20 | `TIMETABLE_ENTRY_UPDATED` | A timetable slot is modified | `PUT /api/timetable/:id` → `timeTableController.updateTimeTableEntry` | TEACHER, STUDENT (section), ADMIN | Browser push + In-app | **Missing entirely** |
| FG-21 | `TIMETABLE_ENTRY_DELETED` | A timetable slot is removed | `DELETE /api/timetable/:id` → `timeTableController.deleteTimeTableEntry` | TEACHER, STUDENT (section), ADMIN | Browser push + In-app | **Missing entirely** |
| FG-22 | `ACADEMIC_CALENDAR_OVERRIDE_CREATED` | A holiday/working-day override is added | `POST /api/academic-calendar` → `academicCalendarController.createOverride` | All school users | Browser push + In-app | **Missing entirely** |
| FG-23 | `ACADEMIC_CALENDAR_OVERRIDE_UPDATED` | An override is modified | `PUT /api/academic-calendar/:id` → `academicCalendarController.updateOverride` | All school users | Browser push + In-app | **Missing entirely** |
| FG-24 | `ACADEMIC_CALENDAR_OVERRIDE_DELETED` | An override is removed | `DELETE /api/academic-calendar/:id` → `academicCalendarController.deleteOverride` | All school users | Browser push + In-app | **Missing entirely** |
| FG-25 | `REPORT_GENERATED` | Attendance or fee report is generated | `GET /api/reports/*` → `reportsController` | ADMIN, ACCOUNTS | In-app (report ready), Email | **Missing entirely** |
| FG-26 | `LOW_ATTENDANCE_ALERT` | Student attendance falls below threshold | `GET /api/reports/attendance/low-attendance` → `AttendanceReportService.getLowAttendance` | ADMIN, TEACHER, parents | Browser push + Email | **Missing entirely** (report exists but no alert) |
| FG-27 | `FEE_DEFaulTER_ALERT` | Students with overdue/unpaid fees identified | `GET /api/reports/fees/defaulters` → `FeeReportService.getDefaulters` | ADMIN, ACCOUNTS, STUDENT | Browser push + Email | **Missing entirely** (report exists but no alert) |
| FG-28 | `SUBJECT_CREATED` | A new subject is added | `POST /api/timetable/subjects` → `timeTableController.createSubject` | TEACHER, ADMIN | Browser push | **Missing entirely** |
| FG-29 | `SUBJECT_ARCHIVED` | A subject is soft-deleted | `DELETE /api/timetable/subjects/:id` → `timeTableController.deleteSubject` | TEACHER, ADMIN | Browser push | **Missing entirely** |

---

## 5. Duplicate / Redundant / Noisy Notifications

| Concern | Details | Risk |
|---|---|---|
| **Fee invoice + payment both notify student** | `createInvoice` (FG-2.3) and `recordPayment` (FG-2.4) both send `category: 'fees'` push to the student. In a bulk import scenario (confirmFees creates many invoices), each invoice would trigger a separate push. | High noise if `confirmFees` were to notify per-invoice. Currently `confirmFees` does not notify at all (gap FG-13), so no active duplication — but adding per-invoice notifications to confirmFees without batching would be noisy. |
| **No notice update/delete notification** | Notices can be updated or deleted after publication, but subscribers receive no update. Users may act on stale information. | Information integrity gap, not noise. |
| **`deletePayment` omits `lockInvoiceForUpdate`** | Noted in backend AGENTS.md as a concurrency gap. Not a notification issue per se, but related to fee event consistency. | Data integrity |
| **`notifySchool` defined but never called** | The `notifySchool` function exists in `notificationService.js` but no controller invokes it. | Dead code / missed opportunity for school-wide announcements |

---

## 6. Channel Recommendations (Per Event)

Guidance: Not every event needs every channel. Criteria used:
- **Browser push**: Real-time, in-session users; low cost; appropriate for operational events
- **Email**: Critical/security events, asynchronous awareness, audit trail, off-hours delivery
- **WhatsApp**: Urgent, high-open-rate, parent-facing (not a system role but relevant for fee/attendance); not implemented, would require provider integration

| Event | Browser Push | In-App | Email | WhatsApp | Rationale |
|---|---|---|---|---|---|
| `USER_CREATED` | ✅ | ✅ | ✅ | — | Welcome + account confirmation |
| `USER_ENABLED/DISABLED/ARCHIVED/RESTORED` | ✅ | ✅ | ✅ | — | Account status change is security-relevant |
| `ROLE_CHANGED` | ✅ | ✅ | ✅ | — | Privilege change |
| `PRIMARY_TRANSFERRED` | ✅ | ✅ | ✅ | — | Administrative authority change |
| `PASSWORD_CHANGED` | ✅ | ✅ | ✅ | — | Security alert |
| `LOGIN_NEW_DEVICE` | ✅ | ✅ | ✅ | — | Security alert |
| `SCHOOL_CREATED/DISABLED/ENABLED/ARCHIVED/RESTORED` | ✅ | ✅ | ✅ | — | Tenant lifecycle; ADMIN needs to know |
| `SUBSCRIPTION_ACTIVATED/FAILED/EXPIRED` | ✅ | ✅ | ✅ | — | Billing continuity; payment failure is urgent |
| `BUG_REPORTED` | ✅ | ✅ | ✅ | — | SUPER_ADMIN triage |
| `BUG_STATUS_CHANGED` | ✅ | ✅ | ✅ | — | Reporter closure |
| `NOTICE_CREATED/UPDATED/DELETED` | ✅ | ✅ | — | — | Operational, real-time |
| `ASSIGNMENT_CREATED/SUBMITTED` | ✅ | ✅ | — | — | Operational |
| `ATTENDANCE_MARKED/LOCKED/SAVED` | ✅ | ✅ | — | ✅ (optional, absent alerts) | Parents typically want attendance via WhatsApp/SMS; not a system role today |
| `FEE_INVOICE_CREATED/UPDATED/DELETED` | ✅ | ✅ | ✅ | ✅ (optional, due reminders) | Financial; email good for records |
| `FEE_PAYMENT_RECORDED/SUBMITTED/VERIFIED/UPDATED/DELETED` | ✅ | ✅ | ✅ | — | Financial transaction |
| `FEE_IMPORT_COMPLETED` | ✅ | ✅ | ✅ | — | Batch administrative |
| `STUDENT/TEACHER_IMPORT_COMPLETED` | ✅ | ✅ | — | — | Administrative batch |
| `CLASS/SECTION_CREATED/DELETED` | ✅ | ✅ | — | — | Academic structure |
| `TIMETABLE_ENTRY_*` | ✅ | ✅ | — | — | Schedule change |
| `ACADEMIC_CALENDAR_OVERRIDE_*` | ✅ | ✅ | ✅ | — | Holiday changes affect everyone |
| `REPORT_GENERATED` | — | ✅ | ✅ | — | Report ready for download |
| `LOW_ATTENDANCE_ALERT` | ✅ | ✅ | ✅ | ✅ | Intervention-worthy |
| `FEE_DEFaulTER_ALERT` | ✅ | ✅ | ✅ | ✅ | Payment collection |

---

## 7. Notification Preferences Gap

The `notificationService.js` `DEFAULT_PREFERENCES` only defines 3 categories: `notices`, `assignments`, `fees`. Any new event added to the system would need:

1. A new category key added to `DEFAULT_PREFERENCES`
2. Frontend UI to let users toggle the new category
3. Backend preference-checking in the relevant `notify*` call

Currently, preference checking works via `_checkPreferenceSync` (when preferences object is available) and `_checkPreference` (async DB fetch). `null` preferences = all enabled (default).

**Recommended new categories:** `account`, `security`, `billing`, `attendance`, `academics`, `reports`, `system`

---

## 8. Multi-Tenancy, RBAC & Recipient Eligibility

All existing notification triggers correctly scope by `schoolId`:
- `notifySchoolByRoles` filters `prisma.user` by `schoolId` + `role` + `isActive: true` + `isArchived: false`
- `notifySection` filters `studentProfile` by `sectionId` and joins `user` with active/non-archived filters
- `notifyUser` targets a specific `userId`

**Recipient eligibility considerations:**
- **STUDENT** role has no "parent" counterpart in the system. Parent-facing notifications (attendance, fee reminders) would need to target STUDENT users or require a parent role to be added.
- **ACCOUNTS** role is notified for fee events (submitPayment) but not for invoice creation or payment updates.
- **SUPER_ADMIN** is not notified of any school-level events (bug reports, subscription events).
- No distinction between primary vs. non-primary admin for notification routing.

---

## 9. Existing Implementation — What Must Be Preserved

Per instructions, the existing browser notification implementation must **not** be modified or replaced. The following files constitute the existing implementation and should remain untouched:

| File | What it does |
|---|---|
| `backend/src/services/notificationService.js` | Core push service, preference checking, logging, entity URL resolution |
| `backend/src/controllers/notificationController.js` | In-app notification list + mark-read |
| `backend/src/controllers/pushNotificationController.js` | Subscribe/status/unsubscribe |
| `backend/src/routes/pushNotification.routes.js` | Push subscription routes |
| `backend/src/routes/notification.routes.js` | In-app notification routes |
| `backend/src/validators/pushNotificationSchemas.js` | SSRF-safe endpoint validation |
| `backend/prisma/schema.prisma` (PushSubscription, NotificationLog, UserNotification, User.notificationPreferences) | Data model |
| `frontend/public/serviceWorker.js` | Push + notificationclick handling |
| `frontend/src/lib/pushNotification.js` | Subscribe/unsubscribe/check status |
| `frontend/src/hooks/usePushNotification.js` | React hook |
| `frontend/src/components/PushNotification.jsx` | Opt-in banner |
| `frontend/src/components/layout/Navbar.jsx` | Bell dropdown + enable prompt |
| `frontend/src/pages/Notifications.jsx` | Notification history |
| `frontend/src/lib/resolveNotificationRoute.js` | Frontend route mapping |

---

## 10. Source File Reference Index

### Backend — Notification Core
- `backend/src/services/notificationService.js` — `notifyUser`, `notifySchoolByRoles`, `notifySection`, `notifySchool`, `_logNotification`, `DEFAULT_PREFERENCES`, `resolveEntityUrl`
- `backend/src/controllers/notificationController.js` — `getNotifications`, `markAsRead`
- `backend/src/controllers/pushNotificationController.js` — `subscribe`, `unsubscribe`, `getSubscriptionStatus`
- `backend/src/routes/notification.routes.js` — `GET /`, `PUT /read`
- `backend/src/routes/pushNotification.routes.js` — `POST /subscribe`, `/status`, `/unsubscribe`
- `backend/src/validators/pushNotificationSchemas.js` — `subscribeSchema`, `unsubscribeSchema`, `isSafePushEndpointUrl`

### Backend — Controllers That Trigger Notifications (Existing)
- `backend/src/controllers/noticeController.js:23-32` — `NOTICE_CREATED`
- `backend/src/controllers/assignmentController.js:33-41` — `ASSIGNMENT_CREATED`
- `backend/src/controllers/feeController.js:60-68` — `FEE_INVOICE_CREATED`
- `backend/src/controllers/feeController.js:122-130` — `FEE_PAYMENT_RECORDED`
- `backend/src/controllers/paymentController.js:130-139` — `FEE_UPI_PAYMENT_SUBMITTED`
- `backend/src/controllers/paymentController.js:267-271` — `FEE_PAYMENT_VERIFIED`

### Backend — Controllers/Services With Missing Notifications
- `backend/src/controllers/userController.js` — `createUser`, `updateUser`, `disableUser`, `enableUser`, `archiveUser`, `restoreUser`, `deleteUser`
- `backend/src/controllers/schoolController.js` — `createSchool`, `disableSchool`, `enableSchool`, `archiveSchool`, `restoreSchool`, `deleteSchool`
- `backend/src/controllers/bugController.js` — `submitBug`, `updateBugStatus`
- `backend/src/controllers/attendanceController.js` — `markAttendance`, `lockAttendance`, `unlockAttendance`, `saveAttendance`
- `backend/src/controllers/feeController.js` — `updateInvoice`, `deleteInvoice`, `updatePayment`, `deletePayment`
- `backend/src/controllers/paymentController.js` — `generateUpiUri` (no notification)
- `backend/src/controllers/importController.js` — `uploadStudents`, `uploadTeachers`, `confirmFees`
- `backend/src/controllers/classController.js` — `createClass`, `createSection`, `deleteSection`
- `backend/src/controllers/timeTableController.js` — `createTimeTableEntry`, `updateTimeTableEntry`, `deleteTimeTableEntry`
- `backend/src/controllers/academicCalendarController.js` — `createOverride`, `updateOverride`, `deleteOverride`
- `backend/src/services/feeImportService.js` — `confirmFees` (creates invoices/payments with zero notifications)
- `backend/src/services/importService.js` — `importStudents`, `importTeachers`
- `backend/src/services/billing/paymentProcessing.service.js` — `_handleSuccessfulPayment`, `_handleFailedPayment`
- `backend/src/utils/cron.js` — `attendanceAutoSaveJob`

### Frontend — Notification UI
- `frontend/src/lib/pushNotification.js`
- `frontend/src/hooks/usePushNotification.js`
- `frontend/src/components/PushNotification.jsx`
- `frontend/src/components/layout/Navbar.jsx`
- `frontend/src/pages/Notifications.jsx`
- `frontend/src/lib/resolveNotificationRoute.js`
- `frontend/public/serviceWorker.js`

---

## 11. Recommended Next Steps (For Engine Design)

1. **Extend `DEFAULT_PREFERENCES`** in `notificationService.js` with new categories: `account`, `security`, `billing`, `attendance`, `academics`, `reports`, `system`.
2. **Add email and WhatsApp channel adapters** — neither exists today; a channel abstraction layer is needed before implementing new event notifications.
3. **Batch fee import notifications** — if `confirmFees` is instrumented to notify, batch into a single summary notification rather than one per invoice.
4. **Add notice update/delete notifications** — inform original target roles when a notice changes or is removed.
5. **Add payment update/delete notifications** — inform students when their payment records change.
6. **Add attendance notifications** — `markAttendance`, `lock`, `save`, and the cron auto-save should notify relevant stakeholders.
7. **Add school lifecycle and subscription notifications** — `schoolController` lifecycle methods and `paymentProcessing.service` payment success/failure should notify school ADMIN/ACCOUNTS.
8. **Add user account event notifications** — `userController` create/update/disable/archive/restore should notify affected users and admins.
9. **Ensure all new notifications respect `notificationPreferences`** — route through the existing `_checkPreference` / `_checkPreferenceSync` helpers.
10. **Preserve existing implementation** — do not modify or replace the existing Web Push service, service worker, or frontend notification UI.

---

