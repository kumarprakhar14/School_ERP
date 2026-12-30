# `packages/shared` (`@schoolchakra/shared`) — Agent Guide (`AGENTS.md`)

Read root `../../AGENTS.md` first. This file contains the full implementation map for `packages/shared/` so you can work here without scanning every file.

---

## 1. Package Configuration & Runtime Constraints

- **Package:** `@schoolchakra/shared` (`packages/shared/package.json`)
- **Consumption Mode:** Source-level TypeScript (`"main": "./src/index.ts"`, `"types": "./src/index.ts"`, `"exports": { ".": "./src/index.ts" }`). There is **no build step**; Metro (`mobile/metro.config.js`) and Vitest (`vitest.config.ts`) compile `./src/index.ts` directly.
- **TypeScript Config (`packages/shared/tsconfig.json`):**
  - `"target": "ES2022"`, `"lib": ["ES2022"]` (**DOM lib intentionally omitted**).
  - `"strict": true`, `"noUncheckedIndexedAccess": true`, `"noImplicitOverride": true`.
  - **CRITICAL:** Never import `node:*` modules in `src/` or `tests/` (root `node_modules/@types/node` is not installed in `packages/shared`), never reference `window`/`document`/`localStorage`, and never rely on `Intl` locale data in formatters (Hermes Android lacks consistent ICU).
- **Consumer Boundary:**
  - **`mobile/`** is the **only** runtime consumer (`51` files import `@schoolchakra/shared`).
  - **`frontend/`** does **not** depend on `@schoolchakra/shared` at runtime (keeps local JS mirrors in `frontend/src/lib/`, `frontend/src/store/`, and `frontend/src/styles/`). Parity between `packages/shared/src/theme/tokens.ts` and `frontend/src/styles/tokens.css` is tested in `mobile/tests/tokensAndTheme.test.ts`.
- **Commands:**
  - `npm --workspace=@schoolchakra/shared run typecheck` (`tsc --noEmit`)
  - `npm --workspace=@schoolchakra/shared test` (`vitest run`)

---

## 2. Barrel Exports (`packages/shared/src/index.ts`)

`src/index.ts` re-exports `*` from all 18 modules below:

### 2.1 Contracts & Types
- **`src/types/auth.ts`:**
  - `Role` (`'SUPER_ADMIN' | 'ADMIN' | 'TEACHER' | 'STUDENT' | 'ACCOUNTS'`)
  - `SchoolSettings`, `AuthUser`, `LoginPayload`, `LoginResponse`, `RefreshResponse`, `MeResponse`
  - `AuthForceLogoutCode` (`'ACCOUNT_DISABLED' | 'ACCOUNT_ARCHIVED' | 'SCHOOL_EXPIRED' | 'SCHOOL_ARCHIVED' | 'SCHOOL_INACTIVE'`)
  - `AuthErrorCode` (includes `'USER_NOT_FOUND' | 'TOKEN_EXPIRED' | 'TOKEN_REVOKED' | 'INVALID_TOKEN' | 'SCHOOL_EXPIRED_ADMIN'`)
- **`src/types/domain.ts`:**
  - Pagination & Uploads: `PaginationParams`, `PaginationMeta`, `ApiMessageResponse`, `ApiSuccessEnvelope<T>`, `NativeFilePart` (`{ uri, name, type }`), `UploadFileInput`
  - Academics & Attendance: `DayOfWeek`, `SectionSummary`, `ClassSummary`, `SubjectItem`, `PeriodItem`, `TimeTableEntryItem`, `AttendanceStatus` (`'PRESENT' | 'ABSENT' | 'LEAVE'`), `AttendanceRecordItem`, `SaveAttendancePayload`, `AttendanceSectionDatePayload`
  - Notices & Assignments: `NoticeItem`, `CreateNoticePayload`, `UpdateNoticePayload`, `AssignmentSubmissionItem`, `AssignmentItem`, `CreateAssignmentPayload`
  - Fees & UPI: `FeeStatus`, `PaymentStatus`, `FeeInvoiceItem` (**paise**), `FeeSummaryStatus`, `FeeSummaryItem`, `FeeHistoryItem`, `FeePaymentItem`, `CreateInvoicePayload` (`amount` in **INR**), `RecordPaymentPayload` (`amount` in **INR**), `UpiUriResponse`
  - Dashboard, Calendar & Reports: `CalendarDayStatus` (`'WORKING' | 'HOLIDAY' | 'VACATION'`), `AcademicCalendarStatusResponse`, `AcademicCalendarOverrideItem`, `DashboardActivityItem`, `AttendanceTrendPoint`, `AcademicSnapshotItem`, `AdminDashboardStats`, `StudentDashboardStats`, `DashboardStatsResponse`, `AccountsPendingInvoiceSummary`, `AccountsDashboardResponse`, `ReportFilterParams`, `ReportEnvelope<T>`
  - Platform, Users & SaaS: `SchoolItem`, `CreateSchoolPayload`, `UpdateSchoolPayload`, `UpdateSchoolSettingsPayload`, `CreateUserPayload`, `UpdateUserPayload`, `UserNotificationItem`, `NotificationsListResponse`, `SearchResultItem`, `BugStatus` (`'OPEN' | 'IN_PROGRESS' | 'CLOSED'`), `BugReportItem`, `FeeImportStatus`, `FeeImportAmbiguousRow`, `FeeImportPreviewSummary`, `FeatureItem`, `PlanFeatureMappingItem`, `SubscriptionPlanItem`, `SchoolSubscriptionItem`, `FeatureOverrideItem`, `GlobalFeatureFlagItem`, `FeatureEvaluationEntry`, `FeatureDiagnosticsResponse`, `BillingOrderItem`

### 2.2 API Client, Multipart, Pagination & Domain Factories
- **`src/api/client.ts` (`createApiClient`):**
  - Accepts `{ baseURL, storage: TokenStorage, callbacks?: ApiClientCallbacks, timeoutMs = 15000 }`.
  - `TokenStorage` supports sync or async methods (`getToken`, `setToken`, `getRefreshToken`, `setRefreshToken`, `clearTokens`).
  - Request interceptor attaches `Authorization: Bearer <token>` if not explicitly provided.
  - Response interceptor on `401`:
    1. Skips if `originalRequest._skipAuthRefresh` is true, or URL matches `/auth/login` or `/auth/logout`.
    2. `FORCE_LOGOUT_CODES` -> clears tokens, deduplicates via `forceLogoutInFlight`, calls `callbacks.onForceLogout`.
    3. `/auth/refresh` failure -> clears tokens, calls `callbacks.onUnauthorized`.
    4. `TOKEN_EXPIRED` (first attempt) -> single-flight `isRefreshing` + `failedQueue` mutex calling raw `axios.post('${baseURL}/auth/refresh')` (bypasses interceptors), persists rotated tokens, invokes `callbacks.onTokensUpdated`, retries queued requests.
    5. Other `401`s -> clears tokens, calls `callbacks.onUnauthorized`.
  - On `403` with `code === 'SCHOOL_EXPIRED_ADMIN'` -> calls `callbacks.onForbidden`.
- **`src/api/multipart.ts`:**
  - `MULTIPART_HEADERS`, `createFormData()` (resolves `globalThis.FormData` without DOM typings), `appendFilePart(formData, fieldName, file)` (handles RN `{ uri, name, type }` and web `Blob`/`File`), `appendScalarFields(formData, fields)` (`JSON.stringify`s objects, skips `null`/`undefined`).
- **`src/api/unwrapPaginated.ts` (`unwrapPaginated`, `unwrapData`):**
  - Normalizes `{ data, pagination }`, `{ metadata, data, pagination }`, `{ bugs, pagination? }`, `{ notifications, pagination? }`, `{ data: [...] }`, and raw `[...]` + `X-Total-*` headers into `{ data, pagination, metadata?, raw }`.
- **`src/api/createDomainApis.ts` (`createDomainApis(api)` -> `DomainApis`):**
  - **`src/api/domains/authAndUsers.ts`:** `auth` (`login`, `refresh`, `getMe`, `forgotPassword`, `validateResetToken`, `resetPassword`, `validateEmailVerificationToken`, `confirmEmailVerification`, `validateEmailChangeRevokeToken`, `confirmEmailChangeRevoke`), `users` (`list`, `getById`, `create`, `update`, `disable`, `enable`, `archive`, `restore`, `remove`, `startEmailChange`, `verifyOldEmailOtp`, `verifyNewEmailOtp`, `resendEmailChangeOtp`, `sendEmailVerification`, `triggerPasswordReset`, `triggerSelfPasswordReset`), `schools` (`getSettings`, `updateSettings`, `list`, `getById`, `create`, `update`, `remove`, `disable`, `enable`, `archive`, `restore`).
  - **`src/api/domains/academics.ts`:** `classes`, `attendance` (`list`, `saveDraft`, `lock`, `unlock`, `finalizeSave`), `assignments`, `timetable`.
  - **`src/api/domains/financeAndOps.ts`:** `fees` (`getSummary`, `getHistory`, `getInvoiceById`, `getPaymentById`, `createInvoice`, `updateInvoice`, `deleteInvoice`, `recordPayment`, `updatePayment`, `deletePayment`, `getPendingUpi`, `getUpiUri`, `submitUpi`, `verifyUpi`), `academicCalendar`, `reports`, `imports` (templates + student/teacher + 7-stage fee import).
  - **`src/api/domains/communicationAndPlatform.ts`:** `dashboard`, `notices`, `notifications`, `search`, `bugs`, `push` (note: `registerDeviceToken`/`unregisterDeviceToken` are BCR-001 proposed endpoints not yet mounted on backend), `plans`, `features`, `planFeatures`, `diagnostics`, `subscriptions`, `billing`.

### 2.3 Store, Theme & Design Tokens
- **`src/store/authStore.ts` (`createAuthStore`, `extractErrorMessage`):**
  - Vanilla Zustand store (`zustand/vanilla` `createStore<AuthState>`) so React/RN apps wrap it with `useStore`.
  - Key invariant in `fetchProfile()`: re-reads `storage.getToken()` and `storage.getRefreshToken()` **after** `GET /auth/me` resolves so tokens rotated mid-flight by `createApiClient` are never overwritten with stale values.
  - `logout()` sends `POST /auth/logout` with `{ _skipAuthRefresh: true }` fire-and-forget, clears storage, resets theme color via `onThemeColorChange?.(null)`, and sets `isLoggingOut: true`.
- **`src/theme/computeSchoolThemeVars.ts`:**
  - `DEFAULT_SCHOOL_THEME_COLOR = '#3b82f6'`, `parseHexColor`, `rgbToHex`, `normalizeHexColor`, `mixSrgbHex`, `isDarkColor` (WCAG luminance `< 0.45`), `computeSchoolThemeVars`.
  - Computes `--color-blue-50..950` shades in linear sRGB matching CSS `color-mix(in srgb, ...)` in `frontend/src/styles/tokens.css`.
- **`src/theme/tokens.ts`:**
  - Canonical design tokens: `palette`, `brandColors`, `authColors`, `semanticColors`, `colors`, `spacing` (`0`–`24`), `semanticSpacing`, `radii`, `webRadii`, `typography`, `cssShadows`, `layout`, `zIndex` (`navbar` 60, `popover` 90, `modal` 100, `dropdown` 110, `confirm` 200 — mirrored as `--z-*` in `frontend/src/styles/tokens.css`; RN ignores CSS z-index and stacks by view order), `designTokens`.
  - Directly consumed by `mobile/src/theme/tokens.ts` and kept in sync with `frontend/src/styles/tokens.css` & `frontend/src/styles/pdfTokens.js`.

### 2.4 Routing, Formatters & Business Helpers
- **`src/routing/resolveNotificationRoute.ts`:** `resolveNotificationRoute(entityType?, entityId?, _userRole?)` (`notice -> /`, `assignment -> /assignments`, `invoice -> /invoices/:id|/fees`, `payment -> /payments/:id|/fees`, fallback `/notifications`).
- **`src/formatters/money.ts`:** `paiseToINR`, `inrToPaise`, `formatINR`, `formatPaiseINR` (pure-JS Indian `xx,xx,xxx` grouping, negative sign before `₹`).
- **`src/formatters/date.ts`:** `toISTDateParts`, `toISTDateString`, `formatDateIST`, `formatRelativeTime` (deterministic `UTC+05:30` arithmetic; bare `YYYY-MM-DD` strings treated as IST midnight), `shiftYMD` (pure-UTC whole-day shift of a bare `YYYY-MM-DD`; passthrough on invalid input), `buildMonthGrid` + `MonthGridCell` (Monday-first calendar grid with neighbour-month padding — consumed by mobile `DatePickerField` and the Academic Calendar month view; mirrors `frontend/src/lib/dateUtils.js`, which web keeps local because frontend never imports shared).
- **`src/helpers/attendance.ts`:** `getISTDayOfWeek`, `computeAttendanceStats`, `buildInitialAttendanceRecords`, `getTeacherAttendanceSections`, `toAttendanceSubmitPayload`.
- **`src/helpers/dashboard.ts`:** `getGreeting`, `getCurrentDateText`, `formatActivityTime`, `formatINRCompact`, `buildAttendanceChartGeometry`, `buildCollectionSnapshotSegments`, `resolveDashboardNoticeAudiencePayload` (normalizes all 3 roles `['TEACHER','STUDENT','ACCOUNTS']` to `[]`), `isNoticeEdited`.
- **`src/helpers/feeImport.ts`:** `INITIAL_FEE_IMPORT_STATE`, `canSubmitFeeResolutions`, `buildFeeResolutionPayload`, `feeImportWizardReducer`.
- **`src/helpers/fees.ts`:** `calculateInvoiceBalance` (sums only `status === 'SUCCESS'` payments when `payments[]` exists).
- **`src/helpers/notifications.ts`:** `NOTIFICATION_GROUP_ORDER`, `groupNotificationsByISTDate` (`Today | Yesterday | This Week | Older`).
- **`src/helpers/timetable.ts`:** `SCHOOL_DAYS`, `DAY_SHORT_LABELS`, `parseHHMMToMinutes`, `sortPeriodsByStartTime`, `buildTimetableGrid`, `formatTimetableConflictMessage`.

---

## 3. Existing Tests (`packages/shared/tests/` — 11 suites)

`attendanceHelpers.test.ts`, `authClient.test.ts`, `criticalJourneys.test.ts`, `dashboard.test.ts`, `domainApis.test.ts`, `feeImportAndFees.test.ts`, `formatters.test.ts`, `notificationHelpers.test.ts`, `theme.test.ts`, `timetableHelpers.test.ts`, `unwrapPaginated.test.ts`.

---

## 4. Invariants for Agents Editing `packages/shared/`

1. Keep `packages/shared/` **100% pure TypeScript + Axios + Zustand** (`ES2022` only, no DOM, no Node built-ins, no React/RN imports).
2. Preserve dual paise/INR contracts: invoice/payment responses & `calculateInvoiceBalance` use **paise**, while `CreateInvoicePayload`/`RecordPaymentPayload` inputs and `reports.*` responses use **INR**.
3. Keep `tokens.ts` in lockstep with `frontend/src/styles/tokens.css` and `frontend/src/styles/pdfTokens.js`.
4. Add or update Vitest coverage in `packages/shared/tests/` whenever adding helpers, endpoints, or tokens.
