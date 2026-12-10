# SchoolChakra Mobile — Phase 0 Inventory (Read-Only Audit)

> **Date:** 2026-12-10  
> **Branch:** `mobile-dev` (base commit `4693f35` — PR #27)  
> **Scope:** Complete read-only inventory of `frontend/` and `backend/` prior to Phase 1. Anything not directly verified in source files is marked `UNVERIFIED`.

---

## 1. Routes & Screens (`frontend/src/App.jsx`)

### 1.1 Public & Fallback Routes

| Route | Component | Web File | Role Access | Notes |
|---|---|---|---|---|
| `/login` | `PublicRoute` -> `Login` | `frontend/src/pages/Login.jsx` | Public (redirects authenticated users to `from` / `?redirect=` / `sessionStorage.redirectAfterLogin` / `/`) | Calls `fetchProfile()` on mount if `!isInitialized`. |
| `/user-guide` | `UserGuide` | `frontend/src/pages/UserGuide.jsx` | Public | Standalone viewer fetching `/docs/{module}.md` (`home`, `super-admin`, `admin`, `teacher`, `student`, `accounts`). |
| `*` | `NotFound` | `frontend/src/pages/NotFound.jsx` | Any | 404 screen with link back to `/`. |

### 1.2 Authenticated School-Level & Shared Routes (inside `ProtectedRoute` + `Layout`)

| Route | Component | Web File | Frontend Route Guard | Backend / Effective Access | Notes |
|---|---|---|---|---|---|
| `/` | `DashboardRouter` -> `Dashboard` | `frontend/src/pages/dashboard/index.jsx` | Authenticated (`SUPER_ADMIN` redirects to `/super-admin`) | `ADMIN` -> `AdminDashboard`; `ACCOUNTS` -> `AccountsDashboard`; `TEACHER`/`STUDENT` -> `GeneralDashboard`; `FallbackDashboard` if `/dashboard/stats` fails | `AccountsDashboard` handles its own fetch and returns `null` on failure. |
| `/admin/users` | `UserManagement` | `frontend/src/pages/admin/UserManagement.jsx` | `allowedRoles={['ADMIN']}` | `ADMIN` (`user.routes.js`) | List, filter, search, create, disable/enable, archive/restore, make primary admin. |
| `/admin/users/:id` | `AdminUserProfile` | `frontend/src/pages/admin/AdminUserProfile.jsx` | `allowedRoles={['ADMIN']}` | `ADMIN` (`user.routes.js`) | View/edit user, upload `profilePic`, disable/enable/archive/restore/delete. |
| `/admin/import` | `BulkImport` (+ `FeeImportWizard`) | `frontend/src/pages/admin/BulkImport.jsx` | `allowedRoles={['ADMIN']}` | `ADMIN` (`import.routes.js`) | CSV/XLSX import for Students, Teachers, and guided Fee Import Wizard. Note: `AccountsDashboard` has a Quick Action linking here which shows Access Denied for `ACCOUNTS`. |
| `/admin/academic-calendar` | `AcademicCalendar` | `frontend/src/pages/admin/AcademicCalendar.jsx` | `allowedRoles={['ADMIN']}` | Read: any auth; Write: `ADMIN` (`academicCalendar.routes.js`) | Manage WORKING / HOLIDAY / VACATION overrides. |
| `/admin/settings` | `Settings` | `frontend/src/pages/admin/Settings.jsx` | `allowedRoles={['ADMIN']}` | `ADMIN` (`school.routes.js`) | Theme color, description, logo upload (`logo`), merchantName, upiId. |
| `/students` | Inline placeholder | `frontend/src/App.jsx` (L133) | Any authenticated | N/A | Placeholder `"Students Module Coming Soon..."`. |
| `/academics` | `Academics` | `frontend/src/pages/Academics.jsx` | Any authenticated (Sidebar: `ADMIN`, `TEACHER`, `STUDENT`) | Read: any auth; Mutations: `ADMIN` (`class.routes.js`) | `ADMIN`: CRUD classes/sections & view rosters; `TEACHER`: assigned classes/rosters; `STUDENT`: subjects/teachers derived from `/timetable`. |
| `/attendance` | `Attendance` | `frontend/src/pages/Attendance.jsx` | Any authenticated (Sidebar: `TEACHER`; Action Center: `ADMIN`) | Read: any auth; Write: `ADMIN`, `TEACHER` (`attendance.routes.js`) | `ADMIN`/`TEACHER`: mark, Save Temp (`POST`), Lock (`PUT /lock`), Unlock (`PUT /unlock`), Final Save (`PUT /save`). `STUDENT` renders `"Student Attendance View Coming Soon"` placeholder. |
| `/timetable` | `TimeTable` | `frontend/src/pages/TimeTable.jsx` | Any authenticated (Sidebar: `ADMIN`, `TEACHER`, `STUDENT`) | Read: any auth; Write: `ADMIN` (`timetable.routes.js`) | `ADMIN`: subjects, periods, weekly grid editor; `TEACHER`: personal schedule; `STUDENT`: section schedule. |
| `/assignments` | `Assignments` | `frontend/src/pages/Assignments.jsx` | Any authenticated (Sidebar: `TEACHER`, `STUDENT`) | Create/Submissions: `TEACHER`, `ADMIN`; Submit: `STUDENT` (`assignment.routes.js`) | File upload (`file`) for assignment creation and student submission. |
| `/fees` | `Fees` | `frontend/src/pages/Fees.jsx` | Any authenticated (Sidebar: `ADMIN`, `ACCOUNTS`, `STUDENT`) | Read: self-scoped for `STUDENT`; Writes/UPI Verify: `ADMIN`, `ACCOUNTS`; UPI Pay: `STUDENT`/`ADMIN`/`ACCOUNTS` (`fee.routes.js`) | Tabs: Fee Summary, Transaction History, UPI Verification (`ADMIN`/`ACCOUNTS`), plus Invoice/Payment modals & `UpiPaymentModal`. |
| `/invoices/:invoiceId` | `InvoicePage` | `frontend/src/pages/InvoicePage.jsx` | Any authenticated | `ADMIN`, `ACCOUNTS`, `STUDENT` (own) (`fee.routes.js`) | Renders `@react-pdf/renderer` `InvoiceDocument` with QR code + download. |
| `/payments/:paymentId` | `PaymentReceiptPage` | `frontend/src/pages/PaymentReceiptPage.jsx` | Any authenticated | `ADMIN`, `ACCOUNTS`, `STUDENT` (own) (`fee.routes.js`) | Renders `@react-pdf/renderer` `PaymentReceiptDocument` with QR code + download. |
| `/reports` | `ReportsDashboard` | `frontend/src/pages/reports/ReportsDashboard.jsx` | Client check blocks `TEACHER`, `STUDENT`, `SUPER_ADMIN` (Sidebar: `ADMIN`, `ACCOUNTS`) | Attendance: `ADMIN`, `SUPER_ADMIN`; Fees: `ADMIN`, `ACCOUNTS`, `SUPER_ADMIN` (`reports.routes.js`) | `ADMIN`: Attendance Insights + Fee Insights; `ACCOUNTS`: Fee Insights only. |
| `/profile` | `Profile` | `frontend/src/pages/Profile.jsx` | Any authenticated (Navbar Profile menu) | `PUT/DELETE /users/:userId` is `ADMIN`, `SUPER_ADMIN` only | Editable + Delete Account for `ADMIN`; read-only for `TEACHER`, `STUDENT`, `ACCOUNTS`. |
| `/notifications` | `Notifications` | `frontend/src/pages/Notifications.jsx` | Any authenticated (Navbar Bell / Profile menu) | Scoped to `req.user.userId` (`notification.routes.js`) | Paginated history, grouped by date, mark-as-read, entity deep links. |

### 1.3 Super Admin Routes (`allowedRoles={['SUPER_ADMIN']}`)

| Route | Component | Web File | Notes |
|---|---|---|---|
| `/super-admin` | `SuperAdminDashboard` | `frontend/src/pages/super-admin/SuperAdminDashboard.jsx` | Overview & schools list/creation modal. |
| `/super-admin/schools` | `SchoolsManagement` | `frontend/src/pages/super-admin/SchoolsManagement.jsx` | Paginated schools table (including archived) + create school modal. |
| `/super-admin/schools/:id` | `SchoolDetail` | `frontend/src/pages/super-admin/SchoolDetail.jsx` | School edit, lifecycle actions, admins CRUD, `SchoolSubscriptionTab`, `SchoolBillingTab`. |
| `/super-admin/plans` | `SubscriptionPlans` | `frontend/src/pages/super-admin/SubscriptionPlans.jsx` | Plans & pricing tiers CRUD. |
| `/super-admin/features` | `FeaturesRegistry` | `frontend/src/pages/super-admin/FeaturesRegistry.jsx` | Platform features registry CRUD. |
| `/super-admin/plans/:planId/features` | `PlanFeatures` | `frontend/src/pages/super-admin/PlanFeatures.jsx` | Feature-to-plan mapping & limits. |
| `/super-admin/catalog` | `SubscriptionCatalog` | `frontend/src/pages/super-admin/SubscriptionCatalog.jsx` | Read-only catalog view of plans. |
| `/super-admin/billing` | `BillingManagement` | `frontend/src/pages/super-admin/BillingManagement.jsx` | Platform-wide billing orders table. |
| `/super-admin/managers` | `SuperAdminManagement` | `frontend/src/pages/super-admin/SuperAdminManagement.jsx` | Manage `SUPER_ADMIN` accounts & primary status. |
| `/super-admin/bugs` | `BugReports` | `frontend/src/pages/super-admin/BugReports.jsx` | Bug report inbox & status transitions (`OPEN` -> `IN_PROGRESS` -> `CLOSED`). |
| `/super-admin/global-flags` | `GlobalFeatureFlags` | `frontend/src/pages/super-admin/GlobalFeatureFlags.jsx` | Global feature flag overrides. |
| `/super-admin/profile` | `SuperAdminProfile` | `frontend/src/pages/super-admin/SuperAdminProfile.jsx` | Super Admin profile edit / avatar upload / delete. |

---

## 2. Components Inventory

### 2.1 Shared Components (`frontend/src/components/`)

| Component | File | Props | Used In |
|---|---|---|---|
| `Layout` | `components/layout/Layout.jsx` | *(none — uses `<Outlet />`)* | `App.jsx` |
| `ProtectedRoute` | `components/layout/ProtectedRoute.jsx` | `allowedRoles?: string[]` | `App.jsx` |
| `Navbar` | `components/layout/Navbar.jsx` | `toggleSidebar: () => void` | `Layout.jsx` |
| `Sidebar` | `components/layout/Sidebar.jsx` | `isOpen: boolean`, `setIsOpen: (open: boolean) => void` | `Layout.jsx` |
| `ReportBugModal` | `components/modals/ReportBugModal.jsx` | `isOpen: boolean`, `onClose: () => void` | `Sidebar.jsx` |
| `ConfirmDialog` | `components/ui/ConfirmDialog.jsx` | `isOpen`, `title`, `message`, `onConfirm`, `onCancel`, `confirmText = 'Confirm'`, `cancelText = 'Cancel'`, `isDestructive = true` | `Navbar`, `Dashboard`, `Academics`, `Fees`, `Profile`, `TimeTable`, `AcademicCalendar`, `AdminUserProfile`, `UserManagement`, `SchoolBillingTab`, `SchoolDetail`, `SuperAdminManagement`, `SuperAdminProfile` |
| `ResponsiveTable` | `components/ui/ResponsiveTable.jsx` | `data`, `columns`, `renderMobileCard`, `keyExtractor`, `emptyMessage = 'No records found.'`, `emptyIcon`, `onRowClick`, `hasMore = false`, `onLoadMore` | `PaymentVerification`, `Fees`, `AcademicCalendar`, `UserManagement`, `AccountsDashboard`, `FeeReportTab`, `BillingManagement`, `FeaturesRegistry`, `GlobalFeatureFlags`, `PlanFeatures`, `SchoolDetail`, `SchoolsManagement`, `SuperAdminManagement`, `SchoolBillingTab`, `SchoolSubscriptionTab` |
| `EntityCombobox` | `components/ui/EntityCombobox.jsx` | `options = []`, `value`, `onChange`, `getDisplayValue`, `filterFn`, `renderItem`, `placeholder`, `searchPlaceholder`, `disabled = false` | `Fees.jsx` |
| `ErrorBoundary` | `components/ui/ErrorBoundary.jsx` | `children` | `Layout.jsx` |
| `PushNotification` | `components/PushNotification.jsx` | *(none — uses `usePushNotification`)* | `AdminDashboard.jsx`, `AccountsDashboard.jsx`, `GeneralDashboard.jsx` |
| `UpiPaymentModal` | `components/UpiPaymentModal.jsx` | `invoiceId: string`, `onClose: () => void`, `onSuccess: () => void` | `Fees.jsx` |
| `PaymentVerification` | `components/PaymentVerification.jsx` | *(none)* | `Fees.jsx` |
| `Wordmark` | `components/Wordmark.jsx` | `className = ''`, `style = {}` | `Login.jsx` |
| `InvoiceDocument` | `components/fees/InvoiceDocument.jsx` | `data: InvoiceDTO`, `qrUrl: string` | `InvoicePage.jsx` |
| `PaymentReceiptDocument` | `components/fees/PaymentReceiptDocument.jsx` | `data: PaymentDTO`, `qrUrl: string` | `PaymentReceiptPage.jsx` |

### 2.2 Page-Scoped Subcomponents

| Component | File | Props | Used In |
|---|---|---|---|
| `AdminDashboard` | `pages/dashboard/AdminDashboard.jsx` | `stats`, `calendarStatus`, `notices`, `user`, `navigate`, `title`, `setTitle`, `content`, `setContent`, `targetRoles`, `setTargetRoles`, `posting`, `handlePostNotice`, `isDispatchExpanded`, `setIsDispatchExpanded`, `editingNoticeId`, `resetNoticeForm`, `handleDeleteNotice`, `startEditingNotice` | `pages/dashboard/index.jsx` |
| `AttendanceTrendChart` *(internal)* | `pages/dashboard/AdminDashboard.jsx` | `data: Array<{ date, rate }>` | `AdminDashboard.jsx` |
| `GeneralDashboard` | `pages/dashboard/GeneralDashboard.jsx` | `stats`, `calendarStatus`, `notices`, `user`, `navigate`, `loading`, `title`, `setTitle`, `content`, `setContent`, `targetRoles`, `setTargetRoles`, `posting`, `handlePostNotice`, `editingNoticeId`, `resetNoticeForm`, `handleDeleteNotice`, `startEditingNotice` | `pages/dashboard/index.jsx` |
| `AccountsDashboard` | `pages/dashboard/AccountsDashboard.jsx` | *(none)* | `pages/dashboard/index.jsx` |
| `CollectionTrendChart` *(internal)* | `pages/dashboard/AccountsDashboard.jsx` | `data: Array<{ name, amount }>` | `AccountsDashboard.jsx` |
| `FallbackDashboard` | `pages/dashboard/FallbackDashboard.jsx` | `onRetry?: () => Promise<void>` | `pages/dashboard/index.jsx` |
| `ReportFilterBar` | `pages/reports/components/ReportFilterBar.jsx` | `onFilterChange: (filters) => void`, `isLoading: boolean` | `ReportsDashboard.jsx` |
| `AttendanceReportTab` | `pages/reports/components/AttendanceReportTab.jsx` | `filters`, `setLoading`, `onError` | `ReportsDashboard.jsx` |
| `FeeReportTab` | `pages/reports/components/FeeReportTab.jsx` | `filters`, `setLoading`, `onError` | `ReportsDashboard.jsx` |
| `FeeImportWizard` | `pages/admin/FeeImportWizard.jsx` | *(none)* | `BulkImport.jsx` |
| `SchoolBillingTab` | `pages/super-admin/school-profile/SchoolBillingTab.jsx` | `schoolId: string` | `SchoolDetail.jsx` |
| `SchoolSubscriptionTab` | `pages/super-admin/school-profile/SchoolSubscriptionTab.jsx` | `schoolId: string` | `SchoolDetail.jsx` |

---

## 3. Backend API Surface Inventory

Base prefix: `/api` (mounted in `backend/src/app.js` -> `backend/src/routes/index.routes.js`).  
Global middlewares: `authMiddleware` checks JWT + user active/archived status (`401`: `USER_NOT_FOUND`, `ACCOUNT_ARCHIVED`, `ACCOUNT_DISABLED`, `TOKEN_EXPIRED`, `INVALID_TOKEN`). `schoolValidityMiddleware` checks `school.validUntil` (`403 SCHOOL_EXPIRED_ADMIN` for `ADMIN`; `401 SCHOOL_EXPIRED` for other non-super-admin roles; bypassed for `SUPER_ADMIN`).

> **Contract Note on Pagination:** Many list endpoints return a raw array (or `{ bugs }`) when `page`/`limit`/`q` are omitted, and `{ data, pagination: { page, limit, total, totalPages } }` (+ `X-Total-*` compat headers) when pagination/filter params are provided. `MAX_LIMIT = 100`.

### 3.1 Health & Auth

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/health` | Public | None | `{ status: 'OK', message }` | None |
| `POST` | `/api/auth/login` | Public (rate limit 10/15m/IP) | `{ erpId, password }` (`schoolId` optional in FE store, unused by Zod/BE) | `{ message, token, refreshToken, user }` | None |
| `POST` | `/api/auth/refresh` | Public | `{ token?, refreshToken }` | `{ token, refreshToken }` | None |
| `GET` | `/api/auth/me` | Any auth | None | `{ user }` | None |

### 3.2 Schools & Settings (`/api/schools`)

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/schools/settings` | `ADMIN` + validity | None | SchoolSettings object (`UNVERIFIED` exact wrapper — check `schoolController.getSchoolSettings`) | None |
| `PUT` | `/api/schools/settings` | `ADMIN` + validity | Multipart `logo` + `{ themeColor?, description?, logoUrl?, merchantName?, upiId? }` | Updated settings (`UNVERIFIED` exact wrapper) | None |
| `GET` | `/api/schools` | `SUPER_ADMIN` | `?includeArchived=true&page=&limit=&q=` | Raw array or `{ data, pagination }` | Conditional |
| `GET` | `/api/schools/:id` | `SUPER_ADMIN` | Path `id` | School object + settings + `_count` | None |
| `POST` | `/api/schools` | `SUPER_ADMIN` | `{ name, code, validUntil, themeColor?, description?, adminName?, adminEmail?, adminPassword? }` | Created school (`UNVERIFIED` wrapper) | None |
| `PUT` | `/api/schools/:id` | `SUPER_ADMIN` | `{ name?, validUntil?, themeColor?, description? }` | Updated school | None |
| `DELETE` | `/api/schools/:id` | `SUPER_ADMIN` | Path `id` | Success message | None |
| `PATCH` | `/api/schools/:id/disable` | `SUPER_ADMIN` | Path `id` | Updated school | None |
| `PATCH` | `/api/schools/:id/enable` | `SUPER_ADMIN` | Path `id` | Updated school | None |
| `PATCH` | `/api/schools/:id/archive` | `SUPER_ADMIN` | Path `id` | Updated school | None |
| `PATCH` | `/api/schools/:id/restore` | `SUPER_ADMIN` | Path `id` | Updated school | None |

### 3.3 Users (`/api/users`)

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/users` | `ADMIN`, `ACCOUNTS`, `TEACHER`, `SUPER_ADMIN` + validity | `?role=&schoolId=&includeArchived=&page=&limit=&q=&search=` | Raw array or `{ data, pagination }` | Conditional (`MAX_LIMIT = 100`) |
| `GET` | `/api/users/:userId` | `ADMIN`, `SUPER_ADMIN` + validity | Path `userId` | User detail object (`UNVERIFIED` wrapper) | None |
| `POST` | `/api/users` | `ADMIN`, `SUPER_ADMIN` + validity | `{ name, role, password?, schoolId?, profileData? }` | `{ message, user }` | None |
| `PUT` | `/api/users/:userId` | `ADMIN`, `SUPER_ADMIN` + validity | Multipart `profilePic` + `{ name?, erpId?, password?, role?, contactDetails?, isPrimary?, profileData? }` | Updated user (`UNVERIFIED` wrapper) | None |
| `PATCH` | `/api/users/:userId/disable` | `ADMIN`, `SUPER_ADMIN` + validity | Path `userId` | Status message | None |
| `PATCH` | `/api/users/:userId/enable` | `ADMIN`, `SUPER_ADMIN` + validity | Path `userId` | Status message | None |
| `PATCH` | `/api/users/:userId/archive` | `ADMIN`, `SUPER_ADMIN` + validity | Path `userId` | Status message | None |
| `PATCH` | `/api/users/:userId/restore` | `ADMIN`, `SUPER_ADMIN` + validity | Path `userId` | Status message | None |
| `DELETE` | `/api/users/:userId` | `ADMIN`, `SUPER_ADMIN` + validity | Path `userId` | Success message | None |

### 3.4 Academics — Classes & Sections (`/api/classes`)

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/classes` | Any auth + validity | None | Array of classes with `sections` | None (bounded) |
| `GET` | `/api/classes/sections/:sectionId/students` | Any auth + validity | `?page=&limit=&q=` | Raw array or `{ data, pagination }` | Conditional |
| `GET` | `/api/classes/:classId/students` | Any auth + validity | `?page=&limit=&q=` | Raw array or `{ data, pagination }` | Conditional |
| `POST` | `/api/classes` | `ADMIN` + validity | `{ name }` | Created class | None |
| `POST` | `/api/classes/:classId/sections` | `ADMIN` + validity | `{ name }` | Created section | None |
| `PUT` | `/api/classes/:classId` | `ADMIN` + validity | `{ name }` | Updated class | None |
| `PUT` | `/api/classes/sections/:sectionId` | `ADMIN` + validity | `{ name }` | Updated section | None |
| `DELETE` | `/api/classes/sections/:sectionId` | `ADMIN` + validity | Path `sectionId` | Success message | None |

### 3.5 Attendance (`/api/attendance`)

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/attendance` | Any auth + validity | `?sectionId=&date=&page=&limit=&q=` | Raw array or `{ data, pagination }` | Conditional |
| `POST` | `/api/attendance` | `ADMIN`, `TEACHER` + validity | `{ sectionId, date, records: [{ studentId, status: 'PRESENT'\|'ABSENT'\|'LEAVE' }] }` | Saved draft attendance | None |
| `PUT` | `/api/attendance/lock` | `ADMIN`, `TEACHER` + validity | `{ sectionId, date }` | Locked attendance | None |
| `PUT` | `/api/attendance/unlock` | `ADMIN`, `TEACHER` + validity | `{ sectionId, date }` | Unlocked attendance | None |
| `PUT` | `/api/attendance/save` | `ADMIN`, `TEACHER` + validity | `{ sectionId, date }` | Finalized attendance | None |

### 3.6 Notices (`/api/notices`)

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/notices` | Any auth + validity | `?page=&limit=&q=` | Raw array or `{ data, pagination }` | Conditional |
| `POST` | `/api/notices` | `ADMIN`, `TEACHER` + validity | `{ title, content, targetRoles?: UserRole[] }` | Created notice | None |
| `PUT` | `/api/notices/:id` | `ADMIN`, `TEACHER` + validity | `{ title?, content?, targetRoles? }` | Updated notice | None |
| `DELETE` | `/api/notices/:id` | `ADMIN`, `TEACHER` + validity | Path `id` | Success message | None |

### 3.7 Assignments (`/api/assignments`)

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/assignments` | Any auth + validity | `?page=&limit=&q=` | Raw array or `{ data, pagination }` | Conditional |
| `GET` | `/api/assignments/:assignmentId/submissions` | `TEACHER`, `ADMIN` + validity | `?page=&limit=&q=` | Raw array or `{ data, pagination }` | Conditional |
| `POST` | `/api/assignments` | `TEACHER`, `ADMIN` + validity | Multipart `file` + `{ title, description, dueDate, sectionId }` | Created assignment | None |
| `POST` | `/api/assignments/:assignmentId/submit` | `STUDENT` + validity | Multipart `file` (+ optional URL/notes — `UNVERIFIED` exact body fields) | Created submission | None |

### 3.8 Fees, Invoices, Payments & UPI (`/api/fees`)

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/fees/summary` | Any auth + validity (self-scoped for `STUDENT`) | `?page=&limit=&q=&search=&status=&classId=&sectionId=&sortBy=&order=` | Raw array or `{ data, pagination }` | Conditional |
| `GET` | `/api/fees/history` | Any auth + validity (self-scoped for `STUDENT`) | `?page=&limit=&q=&search=&studentId=&status=&paymentMode=&fromDate=&toDate=&sortBy=&order=` | Raw array or `{ data, pagination }` | Conditional |
| `GET` | `/api/fees/invoices/:id` | `ADMIN`, `ACCOUNTS`, `STUDENT` (own) + validity | Path `id` | `{ success: true, message, data: { ...invoice, school } }` | None |
| `GET` | `/api/fees/payments/:id` | `ADMIN`, `ACCOUNTS`, `STUDENT` (own) + validity | Path `id` | `{ success: true, message, data: { ...payment, school, receiptNumber } }` | None |
| `POST` | `/api/fees/invoice` | `ADMIN`, `ACCOUNTS` + validity | `{ studentId, amount (INR float/string -> backend *100 paise), month, year, dueDate?, remarks? }` | `201` Invoice object (paise) | None |
| `PUT` | `/api/fees/invoice/:id` | `ADMIN`, `ACCOUNTS` + validity | Invoice update fields (`UNVERIFIED` exact schema) | Updated invoice | None |
| `DELETE` | `/api/fees/invoice/:id` | `ADMIN`, `ACCOUNTS` + validity | Path `id` | Success message | None |
| `POST` | `/api/fees/payment` | `ADMIN`, `ACCOUNTS` + validity | `{ invoiceId, amount (INR -> backend *100 paise), paymentMode?, referenceNo?, remarks? }` | `201` Payment object (paise) | None |
| `PUT` | `/api/fees/payment/:id` | `ADMIN`, `ACCOUNTS` + validity | Payment update fields (`UNVERIFIED` exact schema) | Updated payment | None |
| `DELETE` | `/api/fees/payment/:id` | `ADMIN`, `ACCOUNTS` + validity | Path `id` | Success message | None |
| `GET` | `/api/fees/upi/pending` | `ADMIN`, `ACCOUNTS` + validity | `?page=&limit=` | Raw array or `{ data, pagination }` | Conditional |
| `GET` | `/api/fees/upi/:invoiceId/uri` | `STUDENT` (own), `ADMIN`, `ACCOUNTS` + validity | Path `invoiceId` | `{ uri, amount (paise), upiId, merchantName, invoiceNumber }` | None |
| `POST` | `/api/fees/upi/:invoiceId/submit` | `STUDENT` (own), `ADMIN`, `ACCOUNTS` + validity | Multipart `screenshot` + `{ utr }` | `{ message, payment }` | None |
| `POST` | `/api/fees/upi/:paymentId/verify` | `ADMIN`, `ACCOUNTS` + validity | `{ action: 'approve' \| 'reject' }` | `{ message, payment }` | None |

### 3.9 Timetable (`/api/timetable`)

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/timetable/subjects` | Any auth + validity | None | Array of subjects | None |
| `GET` | `/api/timetable/periods` | Any auth + validity | None | Array of periods | None |
| `GET` | `/api/timetable` | Any auth + validity | Optional `?classId=&sectionId=&teacherId=` (`UNVERIFIED` full filter list) | Array of timetable entries | None |
| `POST` | `/api/timetable/subjects` | `ADMIN` + validity | `{ name, code? }` | Created subject | None |
| `DELETE` | `/api/timetable/subjects/:id` | `ADMIN` + validity | Path `id` | Success message | None |
| `POST` | `/api/timetable/periods` | `ADMIN` + validity | `{ name, startTime, endTime }` | Created period | None |
| `PUT` | `/api/timetable/periods/:id` | `ADMIN` + validity | `{ name?, startTime?, endTime? }` | Updated period | None |
| `DELETE` | `/api/timetable/periods/:id` | `ADMIN` + validity | Path `id` | Success message | None |
| `POST` | `/api/timetable` | `ADMIN` + validity | `{ classId, sectionId?, subjectId, teacherId, periodId, dayOfWeek }` | Created entry | None |
| `DELETE` | `/api/timetable/:id` | `ADMIN` + validity | Path `id` | Success message | None |

### 3.10 Bulk Import & Fee Import Wizard (`/api/import`)

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/import/template/:type` | `ADMIN`, `SUPER_ADMIN` + validity | `type`: `students \| teachers \| fees` | CSV file blob | None |
| `POST` | `/api/import/students` | `ADMIN`, `SUPER_ADMIN` + validity | Multipart `file` (.xlsx/.xls/.csv) | `200` `{ message, count }` or `400` CSV error string | None |
| `POST` | `/api/import/teachers` | `ADMIN`, `SUPER_ADMIN` + validity | Multipart `file` | `200` `{ message, count }` or `400` CSV error string | None |
| `POST` | `/api/import/fees/upload` | `ADMIN`, `SUPER_ADMIN` + validity | Multipart `file` | `{ message, jobId, ... }` | None |
| `POST` | `/api/import/fees/:jobId/validate` | `ADMIN`, `SUPER_ADMIN` + validity | Path `jobId` | `{ message, status }` | None |
| `POST` | `/api/import/fees/:jobId/match` | `ADMIN`, `SUPER_ADMIN` + validity | Path `jobId` | `{ message, status, matchedRows, ambiguousRows, unmatchedRows }` | None |
| `POST` | `/api/import/fees/:jobId/reconcile-matching` | `ADMIN`, `SUPER_ADMIN` + validity | Path `jobId` | `{ message, status, ... }` | None |
| `GET` | `/api/import/fees/:jobId/ambiguous-rows` | `ADMIN`, `SUPER_ADMIN` + validity | Path `jobId` | Array of ambiguous row objects (`UNVERIFIED` exact item schema) | None |
| `POST` | `/api/import/fees/:jobId/resolve` | `ADMIN`, `SUPER_ADMIN` + validity | `{ resolutions: [{ rowNumber, resolvedStudentId }] }` | `{ status, ... }` | None |
| `POST` | `/api/import/fees/:jobId/preview` | `ADMIN`, `SUPER_ADMIN` + validity | Path `jobId` | Preview summary object (`UNVERIFIED` full shape) | None |
| `POST` | `/api/import/fees/:jobId/confirm` | `ADMIN`, `SUPER_ADMIN` + validity | Path `jobId` | `{ message, ... }` | None |

### 3.11 Dashboard, Academic Calendar, Reports, Search, Notifications, Push, Bugs

| Method | Path | Auth / Roles | Request / Params | Response Shape | Pagination |
|---|---|---|---|---|---|
| `GET` | `/api/dashboard/stats` | Any auth + validity | None | `ADMIN`/`SUPER_ADMIN`: admin stats (paise for `feesCollected`/`pendingFees`); `STUDENT`: `{ attendanceStatus, pendingAssignments }`; others: `{}` | None |
| `GET` | `/api/dashboard/accounts` | `ACCOUNTS` + validity | None | `{ kpis, collectionHealth, priorities, pendingInvoices, collectionSnapshot, recentActivity, notices, ... }` (amounts in paise) | None |
| `GET` | `/api/academic-calendar/today` | Any auth | None | `{ success: true, data: statusObj }` | None |
| `GET` | `/api/academic-calendar/status` | Any auth | `?date=YYYY-MM-DD` | `{ success: true, data: statusObj }` | None |
| `GET` | `/api/academic-calendar` | Any auth | Optional filter query params | `{ success: true, data: [...] }` (`UNVERIFIED` wrapper check) | None |
| `POST` | `/api/academic-calendar` | `SUPER_ADMIN`, `ADMIN` | `{ startDate, endDate, status: 'WORKING'\|'HOLIDAY'\|'VACATION', reason? }` | `{ success: true, data: override }` | None |
| `PUT` | `/api/academic-calendar/:id` | `SUPER_ADMIN`, `ADMIN` | `{ startDate?, endDate?, status?, reason? }` | `{ success: true, data: override }` | None |
| `DELETE` | `/api/academic-calendar/:id` | `SUPER_ADMIN`, `ADMIN` | Path `id` | `{ success: true, message }` | None |
| `GET` | `/api/reports/attendance/summary` | `ADMIN`, `SUPER_ADMIN` + validity | Report filters (`preset`, `startDate`, `endDate`, `classId`, `sectionId`) | `{ metadata, data }` (DTOs) | None |
| `GET` | `/api/reports/attendance/ranking` | `ADMIN`, `SUPER_ADMIN` + validity | Report filters + optional `page`, `limit` | `{ metadata, data, pagination? }` | Conditional |
| `GET` | `/api/reports/attendance/low-attendance` | `ADMIN`, `SUPER_ADMIN` + validity | Report filters + `threshold`, `page`, `limit`, `q` | `{ metadata, data, pagination? }` | Conditional |
| `GET` | `/api/reports/attendance/chronic-absentees` | `ADMIN`, `SUPER_ADMIN` + validity | Report filters | Placeholder response (`UNVERIFIED` exact payload) | None |
| `GET` | `/api/reports/attendance/comparative` | `ADMIN`, `SUPER_ADMIN` + validity | Report filters | `501 { message: 'Not Implemented Yet' }` | None |
| `GET` | `/api/reports/fees/collection-summary` | `ADMIN`, `ACCOUNTS`, `SUPER_ADMIN` + validity | Report filters | `{ metadata, data }` (ReportDTOs divide paise by 100 — verify per field before rendering) | None |
| `GET` | `/api/reports/fees/payment-methods` | `ADMIN`, `ACCOUNTS`, `SUPER_ADMIN` + validity | Report filters | `{ metadata, data }` | None |
| `GET` | `/api/reports/fees/defaulters` | `ADMIN`, `ACCOUNTS`, `SUPER_ADMIN` + validity | Report filters + `page`, `limit`, `q`, `sortBy`, `order` | `{ metadata, data, pagination? }` | Conditional |
| `GET` | `/api/search` | Any auth | `?q=<min 3 chars>` | `{ [category]: [{ id, type, title, subtitle }] }` or `{}` | None |
| `GET` | `/api/notifications` | Any auth | `?page=&limit=` | `{ notifications: [...], pagination: { total, page, limit, totalPages }, unreadCount }` | Always paginated |
| `PUT` | `/api/notifications/read` | Any auth | `{ ids?: string[] }` (empty marks all read) | `{ message, count }` | None |
| `POST` | `/api/push/subscribe` | Any auth + validity | `{ endpoint, keys: { p256dh, auth } }` (Web Push VAPID only!) | `201 { message }` | None |
| `POST` | `/api/push/unsubscribe` | Any auth + validity | `{ endpoint }` | `{ message }` | None |
| `POST` | `/api/bugs` | Any auth + validity | Multipart `screenshots` (max 3) + `{ title, description }` | `201 { message, bug }` | None |
| `GET` | `/api/bugs` | `SUPER_ADMIN` + validity | `?page=&limit=&q=&status=` | `{ bugs }` or `{ bugs, data, pagination }` | Conditional |
| `PATCH` | `/api/bugs/:id/status` | `SUPER_ADMIN` + validity | `{ status: 'OPEN'\|'IN_PROGRESS'\|'CLOSED' }` | `{ message, bug }` | None |

### 3.12 Super Admin Platform Routes (Plans, Features, Subscriptions, Billing, Diagnostics)

All require `SUPER_ADMIN` (except `billing/orders/school/:schoolId`, `POST /billing/orders`, `POST /billing/orders/:id/cancel` which also allow `ADMIN`):
- `/api/plans` (`GET`, `POST`, `PUT /:id`, `DELETE /:id`, `POST /:id/pricing`, `PUT /:id/pricing/:pricingId`, `DELETE /:id/pricing/:pricingId`) — `UNVERIFIED` full field schemas
- `/api/features` (`GET`, `POST`, `PUT /:id`, `DELETE /:id`) — `UNVERIFIED` full field schemas
- `/api/plan-features` (`GET /:planId`, `POST`, `PUT /:id`, `DELETE /:id`) — `UNVERIFIED` full field schemas
- `/api/diagnostics/features/:schoolId` (`GET`) — `UNVERIFIED` response shape
- `/api/subscriptions/schools/:schoolId` (`GET`, `POST /assign`, `/suspend`, `/reactivate`, `/cancel`, `/extend`) — `UNVERIFIED` payload schemas
- `/api/subscriptions/overrides/:schoolId` (`GET`, `POST`) & `PUT /api/subscriptions/overrides/:id/archive` — `UNVERIFIED` payload schemas
- `/api/subscriptions/global-flags` (`GET`, `POST`, `PUT /:id/archive`) — `UNVERIFIED` payload schemas
- `/api/billing/orders` (`GET`, `GET /school/:schoolId`, `POST`, `POST /:id/cancel`, `POST /:id/simulate`) — Conditional pagination on list endpoints (`UNVERIFIED` full field schemas)

---

## 4. Web-Only Dependencies & Proposed Native Replacements

| Web Package (`frontend/package.json`) | Usage in Web | Works in RN / Shared? | Proposed Native / Shared Replacement |
|---|---|---|---|
| `react` (`^19.2.6`), `react-dom` (`^19.2.6`) | Web React DOM & `createPortal` | `react` yes (Expo SDK 58 uses React 19.3.0); `react-dom` NO | React Native `<Modal>` instead of `createPortal(..., document.body)` |
| `react-router-dom` (`^7.15.1`) | Routing, `<Link>`, `<Navigate>`, `useNavigate` | NO (DOM router) | `expo-router` (file-based routing, typed `<Link>`, `router.push/replace`) |
| `tailwindcss` (`^4.3.0`), `@tailwindcss/vite`, `@tailwindcss/typography` | Styling, `color-mix` dynamic theme, Markdown prose | NO (Vite/DOM CSS) | NativeWind (v5 RC for Tailwind v4 `@theme`/`color-mix`, OR v4 stable, OR Typed Design Tokens + `StyleSheet` — see Decision Log) + custom Markdown styles |
| `axios` (`^1.16.1`) | HTTP client + interceptors | YES (in `packages/shared` & RN; FormData file objects differ slightly on RN `{ uri, name, type }`) | Keep `axios` in `packages/shared` via `createApiClient` factory |
| `zustand` (`^5.0.13`) | Auth state store | YES (works in `packages/shared` & RN) | Keep `zustand` via `createAuthStore` adapter factory |
| `lucide-react` (`^1.16.0`) | Icons | NO (renders DOM `<svg>`) | `lucide-react-native` + `react-native-svg` |
| `sonner` (`^2.0.7`) | Toast notifications | NO | `sonner-native` or custom Toast provider primitive + `Alert.alert` for blocking 401 forced logout |
| `@react-pdf/renderer` (`^4.5.1`) | Invoice & Payment Receipt PDF generation/preview | NO (DOM/Canvas/Browser PDF) | Build HTML template in `packages/shared` / mobile -> `expo-print` (`printToFileAsync`) + `expo-sharing` (`shareAsync`) |
| `qrcode` (`^1.5.4`) | UPI QR & Invoice/Receipt verification QR data URLs | Data URL canvas API is DOM-dependent | `react-native-qrcode-svg` (uses `react-native-svg`) for screen QR; SVG string or `qrcode` SVG output for `expo-print` HTML |
| `react-infinite-scroll-component` (`^7.2.1`) | Infinite scroll lists in `ResponsiveTable` | NO (DOM scroll listeners) | React Native `FlatList` (`onEndReached`, `onRefresh` pull-to-refresh) |
| `react-markdown` (`^10.1.0`), `remark-gfm` (`^4.0.1`) | `UserGuide.jsx` markdown rendering | `react-markdown` outputs HTML tags (`div`, `h2`, etc.) | `react-native-markdown-display` (or `@ronradtke/react-native-markdown-display`) + bundled `.md` assets |
| `vite`, `postcss`, `autoprefixer` | Web bundler & CSS pipeline | NO | Expo Metro bundler |

---

## 5. Browser-Only APIs, Storage & Global Objects Usage

| Category | Web Location(s) | Exact Usage | Native Replacement |
|---|---|---|---|
| `localStorage` | `src/lib/api.js` (L14, 53–54, 66–67, 91–92, 100–101, 110–111, 122–123, 132–133) | Stores/reads/clears JWT `token` and `refreshToken` | `expo-secure-store` (injected via `storage` adapter into `createApiClient`) |
| `localStorage` | `src/store/authStore.js` (L6–7, 21–22, 33–34, 40, 52–53) | Stores/reads/clears JWT `token` and `refreshToken` | `expo-secure-store` (injected via `storage` adapter into `createAuthStore`) |
| `localStorage` | `src/components/PushNotification.jsx` (L30, 51, 63, 71) | `notificationBannerDismissState` JSON (`{ count, lastDismissedAt }`) | `@react-native-async-storage/async-storage` (or `expo-secure-store` / preference store) |
| `localStorage` | `src/pages/UserGuide.jsx` (L22, 27, 29) | `userGuideTheme` (`'dark' \| 'light'`) | AsyncStorage |
| `sessionStorage` | `src/lib/api.js` (L57, 70, 114, 126, 136), `src/pages/Login.jsx` (L20, 28) | `redirectAfterLogin` path across 401 redirect | In-memory / Zustand pending-route state (or Expo Router redirect param). **Mobile requirement:** must also capture and replay **notification-tap deep links** (`resolveNotificationRoute`) when an unauthenticated user taps a push notification, logs in, and then lands on the target screen. |
| `document.documentElement.style` | `src/store/authStore.js` (L13, 35) | Sets/removes CSS var `--app-theme-color` | ThemeContext + `computeSchoolThemeVars(themeColor)` passed to `VariableContextProvider` / theme provider |
| `createPortal(..., document.body)` | `ReportBugModal.jsx`, `ConfirmDialog.jsx`, `AcademicCalendar.jsx`, `AdminUserProfile.jsx`, `Fees.jsx`, `Profile.jsx`, `TimeTable.jsx`, `SchoolDetail.jsx`, `SchoolsManagement.jsx`, `SuperAdminDashboard.jsx`, `SuperAdminManagement.jsx`, `SuperAdminProfile.jsx` | Renders modals into `document.body` | React Native `<Modal>` / bottom sheet / overlay portal |
| `document.addEventListener` | `Navbar.jsx` (L83 `mousedown`), `TimeTable.jsx` (L53 `mousedown`, L64 `keydown`) | Click-outside & Escape close for dropdowns/modals | Backdrop `Pressable` + `Modal` `onRequestClose` (Android back button) |
| `document.createElement('a')` + `window.URL.createObjectURL` + `new Blob` | `BulkImport.jsx` (L29–35, 92–99), `FeeImportWizard.jsx` (L137–143) | Downloads CSV templates and CSV error reports | `expo-file-system` (`writeAsStringAsync`) + `expo-sharing` (`shareAsync`) |
| `URL.createObjectURL(file)` | `Profile.jsx` (L66), `AdminUserProfile.jsx` (L228), `Settings.jsx` (L71), `SuperAdminProfile.jsx` (L202) | Local image preview URI before/during upload | `expo-image-picker` returns local `uri` directly |
| `element.scrollIntoView(...)` | `AdminDashboard.jsx` (L215, 445, 753), `dashboard/index.jsx` (L119) | Smooth-scrolls to `#notices-sec` or `#post-notice` | `ScrollView` ref `.scrollTo({ y, animated: true })` via measured layout `onLayout` |
| `window.location.href` / `.pathname` / `.reload()` | `api.js` (401 redirects), `ErrorBoundary.jsx` (L25), `InvoicePage.jsx` (L18), `PaymentReceiptPage.jsx` (L18) | Navigation on 401, crash reset, QR code URL generation | `onForceLogout` callback -> `router.replace('/login')`; ErrorBoundary resets state; QR encodes canonical web verification URL from env config |
| `window.alert(...)` | `src/lib/api.js` (L51) | Synchronous blocking alert for `ACCOUNT_DISABLED`, `ACCOUNT_ARCHIVED`, `SCHOOL_EXPIRED` | `Alert.alert(...)` inside `onForceLogout` adapter before navigation |
| `window.addEventListener('beforeunload')` | `src/pages/Attendance.jsx` (L43–44) | Warns teacher before leaving with unsaved/unlocked attendance | Expo Router / React Navigation `usePreventRemove` or `beforeRemove` listener + Android `BackHandler` |
| `window.open(...)` / `<a href>` | `PushNotification.jsx` (L101), `PaymentVerification.jsx` (L118, 167 `screenshotUrl`), `Assignments.jsx` (L163, 213 `fileUrl`), `UpiPaymentModal.jsx` (L109 `upi://`), `UserGuide.jsx` (L189 `#heading`) | External URLs, Cloudinary screenshot/assignment links, UPI deep link, TOC anchor jump | `Linking.openSettings()` (push help), in-app image modal or `Linking.openURL` / `expo-web-browser` (attachments), `Linking.openURL(uri)` (UPI), `ScrollView.scrollTo` (TOC) |
| `navigator.userAgent` / `ontouchstart` | `src/components/UpiPaymentModal.jsx` (L41–46) | Detects mobile device to show `"Pay Now with UPI App"` `upi://` button | Always true on mobile -> `Linking.openURL(uri)` (+ Android `<queries>` manifest intent filter for UPI apps) + fallback QR |
| `navigator.serviceWorker` / `PushManager` / `Notification` | `src/lib/pushNotification.js`, `src/components/layout/Navbar.jsx` (L86, 308), `public/serviceWorker.js` | Web Push VAPID registration & click routing | `expo-notifications` (`getExpoPushTokenAsync`) + notification response listener (`resolveNotificationRoute`); **requires Backend Change Request BCR-001** |
| `fetch('/docs/...')` | `src/pages/UserGuide.jsx` (L36) | Loads static markdown from `frontend/public/docs/` | Bundle `.md` files in `mobile/assets/docs/` (or import as strings) |
| `<input type="file">` | `ReportBugModal.jsx`, `UpiPaymentModal.jsx`, `Assignments.jsx`, `Profile.jsx`, `AdminUserProfile.jsx`, `Settings.jsx`, `BulkImport.jsx`, `FeeImportWizard.jsx`, `SuperAdminProfile.jsx` | Image & CSV/PDF/DOC file picking | `expo-image-picker` (photos/screenshots) & `expo-document-picker` (assignments, CSV/XLSX imports) |
| Native `<select>` / `<input type="date">` | `ReportFilterBar.jsx`, `Attendance.jsx`, `Fees.jsx`, `UserManagement.jsx`, `AcademicCalendar.jsx`, `Assignments.jsx`, `TimeTable.jsx` | Native browser pickers | Custom modal/bottom-sheet Select primitive + `@react-native-community/datetimepicker` |

### 5.1 Zero-Occurrence Web APIs Verified by Grep
Grep across `frontend/src/` confirmed **0 occurrences** of:
- `navigator.clipboard`
- `window.print`
- `window.matchMedia`
- `window.addEventListener('resize', ...)`
- `mailto:` or `tel:` links
- `FileReader`

### 5.2 `FormData` & `Blob` Multipart Usage Audit
Every `FormData` construction in `frontend/src/` (9 files; on React Native, file parts must be passed as `{ uri, name, type }` rather than browser `File`/`Blob` objects):
- `components/modals/ReportBugModal.jsx`: `title`, `description`, `screenshots` (repeated up to 3)
- `components/UpiPaymentModal.jsx`: `utr`, `screenshot`
- `pages/Assignments.jsx`: create (`title`, `description`, `dueDate`, `sectionId`, `file`) and submit (`file`, `fileUrl`)
- `pages/Profile.jsx`: `profilePic`
- `pages/admin/AdminUserProfile.jsx`: `name`, `erpId`, `role`, `profileData` (JSON string), `contactDetails`, `profilePic`
- `pages/admin/Settings.jsx`: `themeColor`, `description`, `merchantName`, `upiId`, `logo` or `logoUrl`
- `pages/admin/BulkImport.jsx`: `file` (+ `new Blob` for template & error CSV download)
- `pages/admin/FeeImportWizard.jsx`: `file` (+ `new Blob` for template CSV download)
- `pages/super-admin/SuperAdminProfile.jsx`: `name`, `erpId`, `password`, `contactDetails`, `profilePic`

### 5.3 `Intl`, Currency (`en-IN`), Date Formatting & Hermes Notes
Web occurrences:
- `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`: `pages/reports/components/FeeReportTab.jsx` (L60)
- `Number.prototype.toLocaleString('en-IN')`: `FeeImportWizard.jsx` (L279, 284, 289), `AccountsDashboard.jsx` (L28, 73), `AdminDashboard.jsx` (L317, 334, 567, 571)
- `Intl.RelativeTimeFormat('en', { numeric: 'auto' })`: `Navbar.jsx` (L15)
- `Date.toLocaleDateString` / `toLocaleTimeString` / `toLocaleString` (locales `'en-IN'`, `'en-GB'`, `'en-US'`, or default): `InvoiceDocument.jsx`, `PaymentReceiptDocument.jsx`, `Navbar.jsx`, `PaymentVerification.jsx`, `AcademicCalendar.jsx`, `AccountsDashboard.jsx`, `AdminDashboard.jsx`, `GeneralDashboard.jsx`, `dashboard/utils.jsx`, `Assignments.jsx`, `Fees.jsx`, `Notifications.jsx`, `super-admin/*`
- **UTC vs IST Date Boundary Bug/Risk:** `Attendance.jsx` (L12, 285), `AcademicCalendar.jsx` (L44, 310), `Fees.jsx` (L225), `SchoolDetail.jsx` (L55, 185), and `SchoolsManagement.jsx` (L231) use `new Date().toISOString().split('T')[0]`. Between 00:00 and 05:29 IST, UTC is still the previous calendar day! Mobile shared date helpers should explicitly format dates in `Asia/Kolkata` (IST, UTC+05:30).
- **Hermes Behavior (Android / React Native 0.88 / Expo SDK 58):** Modern Hermes ships with Android ICU support for `Intl.NumberFormat('en-IN')`, `Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata' })`, and `Intl.RelativeTimeFormat`. However, stripped/older OEM Android ROMs can have incomplete `en-IN` or `RelativeTimeFormat` ICU data. To guarantee 100% deterministic INR (`₹1,23,456.00`) and IST output across all Android devices, `packages/shared` should either implement pure JS formatters (or install `@formatjs/intl-numberformat`, `@formatjs/intl-relativetimeformat`, `@formatjs/intl-datetimeformat` + `add-all-tz` polyfills in `mobile`) and cover both with unit tests.

### 5.4 CSS-Only Features Audit (`frontend/src/`)
- `backdrop-blur` (40 hits across 29 files): Replace with solid/translucent elevated surface backgrounds (Android `BlurView` is expensive and inconsistent across API levels).
- CSS `grid` / `grid-cols-*` (57 hits across 28 files): Replace with Flexbox (`flexDirection: 'row'`, `flexWrap: 'wrap'`, percentage/flex column widths) or responsive column helpers in Primitives.
- `sticky` (9 hits across 5 files): Replace with `SectionList` (`stickySectionHeadersEnabled`) or fixed header bars above `FlatList`/`ScrollView`.
- `print:` / `@media print` (8 hits across 2 files: `Layout.jsx`, `index.css`): Not applicable to RN; PDF export uses `expo-print` HTML templates.
- `transition-*` / `animate-*` (449 hits across 54 files): Replace interactive press feedback with `Pressable` opacity/scale and loaders with `ActivityIndicator` or Reanimated where meaningful.
- `group-hover:` (40 hits across 12 files, e.g., Notice Edit/Delete buttons in `AdminDashboard.jsx`/`GeneralDashboard.jsx`): Touch devices have no hover — render action icon buttons visibly or in a card action menu.
- `resize-none` (3 hits across 3 files): N/A on React Native `<TextInput multiline>`.
