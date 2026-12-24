# SchoolChakra Mobile — Progress Tracker

---

## 1. Current Status

- **Current Phase:** Phase 6 — Release Readiness (Config, Flow Tests & Checklists Done; Staging E2E & EAS Internal Build Pending User Run)
- **Current Task:** Added `mobile/eas.json` (`development`, `preview`, `internal`, `production` build profiles + `internal` Play track submit config), pinned `android.versionCode: 1`, disabled unused `RECORD_AUDIO` permission via `expo-image-picker` options & `android.blockedPermissions`, hardened release env warning in `mobile/src/lib/env.ts`, added 4 critical journey flow tests (`packages/shared/tests/criticalJourneys.test.ts`) + 5 Android release config tests (`mobile/tests/releaseConfig.test.ts`), and documented `docs/mobile/PLAY_STORE_CHECKLIST.md` & `docs/mobile/STAGING_E2E_GUIDE.md`. Verified `tsc --noEmit` (`0` errors), `eslint .` (`0` errors/warnings), `58/58` tests (`49` shared + `9` mobile), `expo config --type introspect --json` (`versionCode: 1`, no `RECORD_AUDIO`), and Android `.hbc` Metro bundle (`3823` modules). Live staging E2E test pass, Play Store visual assets (`512x512` / `1024x500`), and EAS build/submit require user credentials outside sandbox.
- **Last Updated:** 2026-12-24
- **Working Branch:** `mobile-dev` (worktree `SchoolChakra-mobile/`, merged `origin/main` at `6091e58` via `aa63f6c`; core shared copies synced to `6091e58`)

---

## 2. Phase Checklist

### Phase 0: Inventory (Read-Only)
| Item | Status | Notes / Commit |
|---|---|---|
| Repo & worktree verification (`mobile-dev`) | DONE | Confirmed `SchoolChakra-mobile/` on `mobile-dev` (`4693f35`) |
| `docs/mobile/INVENTORY.md` | DONE | Routes, components, API surface, web-only deps, browser APIs documented |
| Verify NativeWind + Tailwind v4 compatibility | DONE | NativeWind v4 = TW v3; NativeWind v5 (`@rc`) = TW v4 (see Decision Log) |
| Verify latest stable Expo SDK & library compatibility | DONE | Expo SDK 58 (RN 0.88, React 19.3.0) verified |
| Propose workspace / package-manager setup | DONE | Additive npm workspaces (`packages/*`, `mobile`) proposed |
| `docs/mobile/PROGRESS.md` | DONE | Initialized with all mandatory sections |

### Phase 1: Foundations
| Item | Status | Notes / Commit |
|---|---|---|
| Monorepo workspaces (`package.json`) | DONE | Root `package.json` (`workspaces: ["packages/*", "mobile"]`) + `.gitignore`; `frontend/` & `backend/` untouched (`68369a6`) |
| `packages/shared/` TS skeleton & test runner | DONE | Strict TypeScript (no DOM lib) + Vitest (`16/16` unit tests passing, `68369a6`) |
| `mobile/` Expo SDK 58 + `expo-dev-client` + `expo-router` bootstrap | DONE | Pinned Expo `58.1.2`, React `19.3.0`, RN `0.88.2`, `expo-router` `58.0.35`, Metro Android `.hbc` (`3522` modules) + Web (`3160` modules) exports verified (`bbbd4af`) |
| Design tokens & `computeSchoolThemeVars` helper + unit tests | DONE | `mobile/src/theme/tokens.ts` + `ThemeProvider.tsx` + shared shade math (`4/4` mobile unit tests + `4/4` shared theme tests passing, `68369a6` / `ec4854b`) |
| Primitives layer (`Box`, `Text`, `Button`, `Input`, `Card`, `Modal`, `ConfirmDialog`, `Badge`, `Select`) | DONE | All 9 primitives + `Wordmark` implemented in `mobile/src/components/primitives/` using design tokens & theme shades (`ec4854b`) |
| App shell (Drawer, Navbar, ErrorBoundary, Protected/Public route gating, Splash) | DONE | `AppShell.tsx`, `ErrorBoundary.tsx`, `SplashScreenView.tsx`, `NavConfig.ts`, `_layout.tsx`, `(app)/_layout.tsx`, deep-link `pendingRedirect` capture (`bd30f95`) |
| Login screen (`/login`) with full auth lifecycle against staging | DONE (Local Contract Mock) | `mobile/app/login.tsx` (`bd30f95`) verified end-to-end on Expo Web Chrome (`390x844`) against local contract-faithful mock auth server (`0` console errors, Emerald `#10b981` + Crimson `#dc2626` theme switch screenshots). Real staging backend & Android emulator runs remain unverified pending staging `EXPO_PUBLIC_API_URL` + Android SDK/device. |

### Phase 2: Shared Core Extraction (by copy)
| Item | Status | Notes / Commit |
|---|---|---|
| `createApiClient` with single-flight refresh mutex | DONE | Implemented in Phase 1 (`68369a6`, `packages/shared/src/api/client.ts`) + Vitest suite |
| `createAuthStore` factory | DONE | Implemented in Phase 1 (`68369a6`, `packages/shared/src/store/authStore.ts`) + Vitest suite |
| `unwrapPaginated` & `resolveNotificationRoute` + tests | DONE | `resolveNotificationRoute` (`68369a6`), `unwrapPaginated` + `unwrapData` (`0aa6bbc`, `packages/shared/src/api/unwrapPaginated.ts`) + `6` unit tests |
| Domain API modules (auth, dashboard, notices, attendance, academics, timetable, assignments, fees, reports, users, schools, calendar, bugs, search, notifications, subscriptions/billing) | DONE | `createDomainApis(api)` (`0aa6bbc`) covering all domain endpoints + RN multipart helpers + `mobile/src/lib/api.ts` wiring |
| Pure business helpers (money/paise, attendance state/stats, timetable grid, notification grouping, fee import state machine) + unit tests | DONE | `attendance.ts`, `timetable.ts`, `notifications.ts`, `feeImport.ts`, `fees.ts` + `13` new unit tests (`38/38` shared tests total, `42/42` monorepo tests passing) |

### Phase 3: Core Daily Screens
| Item | Status | Notes / Commit |
|---|---|---|
| Dashboards (`AdminDashboard`, `AccountsDashboard`, `GeneralDashboard`, `FallbackDashboard` + SVG charts) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `18177b9`, `3484997` — Shared dashboard types/helpers (`6` unit tests) + role dashboards + `react-native-svg` `AttendanceTrendChart` & `CollectionTrendChart` + notice dispatch CRUD + pull-to-refresh. Staging/Android screenshots pending. |
| Attendance (`/attendance`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `795bca2` — Admin Class/Section & Teacher timetable-scoped sections (`getTeacherAttendanceSections`), IST `DatePickerField`, draft/lock/unlock/finalize actions, Academic Calendar holiday banner, Android `BackHandler` unsaved-changes guard. Staging/Android verification pending. |
| Assignments (`/assignments`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `795bca2` — List + pull-to-refresh, `expo-document-picker` upload + URL submit modal, teacher lazy-loaded submissions list, resource/submission external link viewer. Staging/Android verification pending. |
| Academics (`/academics`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `795bca2` — Student subject cards (`timetable` teacher map), Teacher assigned sections & Admin full class/section CRUD + lazy section student lists + delete confirm. Staging/Android verification pending. |
| Timetable (`/timetable`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `795bca2` — Day View cards + Week Grid horizontal matrix, Admin Class/Teacher view modes, Subject & Period CRUD, cell slot editor modal + 409 conflict formatter. Staging/Android verification pending. |
| Notifications (`/notifications`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `795bca2` — `18177b9` fixed `UserNotificationItem` shape to match `notificationController.js`; IST grouped history (`Today`/`Yesterday`/`This Week`/`Older`), Mark All Read, Load More pagination, deep-link tap routing. Staging/Android verification pending. |
| Profile (`/profile`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `795bca2` — Gradient header, `expo-image-picker` avatar upload (2MB guard) + full-screen zoom modal, Admin inline edit (`name`, `contactDetails`, `password`), role profile metadata, non-primary Admin Danger Zone account deletion. Staging/Android verification pending. |

### Phase 4: Finance & Admin
| Item | Status | Notes / Commit |
|---|---|---|
| Fees (`/fees`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `733d3f1`, `1c64fa6` — Fee Summary, Transaction History, Verification tabs, `350ms` debounced search, status/type filters, student combobox preview, invoice/payment CRUD, paise-exact balance calculation. Staging/Android verification pending. |
| UPI Payment Modal (`upi://` deep link + QR + `<queries>` Android config) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `a8dc925`, `1c64fa6` — `UpiPaymentModal` (`GET /fees/upi/:id/uri`, `react-native-qrcode-svg` QR, `upi://` `Linking.openURL`, optional `expo-image-picker` screenshot multipart submit) + `plugins/withUpiQueries.js` (`<queries><intent>` verified in introspected Android manifest). Staging/Android verification pending. |
| Payment Verification (`PaymentVerification`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `1c64fa6` — Pending UPI submissions queue (`GET /fees/upi/pending`), debounced search, screenshot zoom preview, approve/reject confirmation (`POST /fees/upi/:id/verify`). Staging/Android verification pending. |
| Invoice & Payment Receipt PDFs (`expo-print` + `expo-sharing`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `a8dc925`, `1c64fa6` — `invoices/[invoiceId].tsx`, `payments/[paymentId].tsx`, `src/lib/feeDocuments.ts` HTML templates matching web A4 layout (`PAID`/`PARTIALLY PAID`/`PENDING`/`PAYMENT SUCCESSFUL` watermarks, paise math, `expo-print` Print/PDF + `expo-sharing`). Staging/Android verification pending. |
| Reports & Insights (`/reports`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `85fd307` — `reports.tsx` + `ReportFilterBar`, `AttendanceReportTab`, `FeeReportTab` (`fromPaise: false` matching `ReportDTOs` already-INR responses, class/section & preset filters, paginated low-attendance & defaulters). Staging/Android verification pending. |
| User Management (`/admin/users`, `/admin/users/:id`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `733d3f1`, `85fd307` — Paginated directory (`includeArchived=true`), role filters, debounced search, Add User (Teacher sections, Student class/section), Make Primary Admin confirm, Enable/Disable/Archive/Restore lifecycle, inline profile & photo editing. Staging/Android verification pending. |
| School Settings (`/admin/settings`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `85fd307` — Live theme color swatches + hex input, UPI merchant config, 2MB logo picker upload, `fetchProfile()` sync to `ThemeProvider`. Staging/Android verification pending. |
| Academic Calendar (`/admin/academic-calendar`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `85fd307` — Month filter, IST `DatePickerField` overrides CRUD (`WORKING` / `HOLIDAY` / `VACATION`, required reason for holidays/vacations). Staging/Android verification pending. |
| Bulk Import & Fee Import Wizard (`/admin/import`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `733d3f1`, `85fd307` — Student/Teacher spreadsheet upload + template & 400 validation CSV sharing (`expo-file-system` + `expo-sharing`), plus 4-step `FeeImportWizard` (`feeImportWizardReducer` + searchable student resolution + reconciliation preview). Staging/Android verification pending. |

### Phase 5: Super Admin, Push, Polish
| Item | Status | Notes / Commit |
|---|---|---|
| Super Admin screens (12 screens under `/super-admin/*`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `011f983`, `b516e68`, `6c39fc4` — `_layout.tsx` `SUPER_ADMIN` role guard, `/` -> `/super-admin` redirect, all 12 routes + `SchoolSubscriptionTab` + `SchoolBillingTab` + shared typed platform contracts. Staging/Android verification pending. |
| Bug Report Modal (`ReportBugModal`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `011f983`, `7a18081` — `ReportBugModal.tsx` wired to AppShell drawer ("Report an Issue"), max 3 screenshots (`5MB` guard) via `expo-image-picker`, multipart `POST /bugs`. Staging/Android verification pending. |
| User Guide (`/user-guide`) | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `7a18081` — Bundled all 6 `.md` role guides, zero-dep `MarkdownView` (GFM tables, lists, blockquotes, dark mode), AsyncStorage `userGuideTheme`, and Table of Contents jump modal. Staging/Android visual check pending. |
| Push Notifications (`expo-notifications`) | BLOCKED | Blocked on `BCR-001` (Backend Expo Push Token support on `main`) |
| Offline / error states, performance pass, accessibility pass | IN PROGRESS (Code & Static Checks Done; Staging/Device Pending) | `7a18081` — Passive `OfflineBanner` + `useNetworkStatus` Axios/AppState `/health` check, default `accessibilityRole="header"` on `h1`–`h4` `Text` variants, drawer `accessibilityState`, and full verification bundle (`3823` modules). |

### Phase 6: Release Readiness
| Item | Status | Notes / Commit |
|---|---|---|
| EAS build profiles (`eas.json`) & app config/versioning | DONE | `5c6e9f5`, optimized in `expo-build-properties` (`enableMinifyInReleaseBuilds`, `enableShrinkResourcesInReleaseBuilds`, `useLegacyPackaging`, `buildArchs: ["armeabi-v7a","arm64-v8a"]`), `Montserrat_600SemiBold` deep import (`46 -> 29` assets), `.easignore`, and `eas.json` environment mappings; `58/58` tests passing. |
| Play Store listing assets checklist | DONE | `c1d0cc5` — `docs/mobile/PLAY_STORE_CHECKLIST.md` (notes `500x500` -> `512x512` / `1024x1024` icon upgrade, `1024x500` feature graphic, phone screenshots, Data Safety, EAS/Play signing workflow). |
| Critical journey flow tests & staging E2E guide | IN PROGRESS (Flow Tests Done; Live Staging Run Pending) | `68cade2`, `c1d0cc5` — 4 critical journey flow tests passing (`49/49` shared + `9/9` mobile = `58/58`) and `docs/mobile/STAGING_E2E_GUIDE.md`; live staging & Android dev-client run pending user execution. |
| Internal testing build (`eas build --profile internal`) | TODO (Requires User EAS/Play Credentials) | Trigger via `npm --workspace=@schoolchakra/mobile run eas:build:internal` & `eas:submit:internal` once EAS env vars (`EXPO_PUBLIC_API_URL`) and signing/Play credentials are attached outside sandbox. |

---

## 3. Parity Table

| Screen | Web File | Mobile File | Status | Visual Diff Result | Known Deviations |
|---|---|---|---|---|---|
| Login | `frontend/src/pages/Login.jsx` | `mobile/app/login.tsx` | DONE (Expo Web verified; Android/staging unverified) | Chrome `390x844` parity verified (logo, Wordmark, dismissible banner, error box, gradient Sign in, User Guide CTA) | Native uses `expo-secure-store` + RN `KeyboardAvoidingView` + `pendingRedirect` deep-link capture; staging backend & Android device screenshot pending |
| Admin Dashboard | `frontend/src/pages/dashboard/AdminDashboard.jsx` | `mobile/src/components/dashboard/AdminDashboard.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Onboarding checklist, 6 KPI cards, Operational Snapshot, Action Center, 7-day SVG `AttendanceTrendChart`, Financial Operations (raw paise via `formatINR`), Notice Composer & Board; scroll-to uses `ScrollView.scrollTo` offsets |
| Accounts Dashboard | `frontend/src/pages/dashboard/AccountsDashboard.jsx` | `mobile/src/components/dashboard/AccountsDashboard.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Renders `FallbackDashboard` on fetch failure instead of blank `null`; includes SVG `CollectionTrendChart` sparkline and card-based Pending Invoice Overview |
| General Dashboard | `frontend/src/pages/dashboard/GeneralDashboard.jsx` | `mobile/src/components/dashboard/GeneralDashboard.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | `LinearGradient` hero banner, Student `My Status`, Teacher Shortcuts + Notice Composer, Notice Board |
| Fallback Dashboard | `frontend/src/pages/dashboard/FallbackDashboard.jsx` | `mobile/src/components/dashboard/FallbackDashboard.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Native `Card` + retry state button |
| Attendance | `frontend/src/pages/Attendance.jsx` | `mobile/app/(app)/attendance.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Uses IST `toISTDateString()` + `DatePickerField` calendar modal (fixes web UTC date bug) and Android `BackHandler` unsaved-changes confirmation; Student view mirrors web placeholder |
| Assignments | `frontend/src/pages/Assignments.jsx` | `mobile/app/(app)/assignments.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Uses `expo-document-picker` for multipart file upload and `Linking.openURL` for attachments/submissions |
| Academics | `frontend/src/pages/Academics.jsx` | `mobile/app/(app)/academics.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Class/Section cards + modals + lazy student drawer; Student view groups unique subjects/teachers |
| Timetable | `frontend/src/pages/TimeTable.jsx` | `mobile/app/(app)/timetable.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Offers both mobile-friendly **Day View** cards and horizontal-scroll **Week Grid** matrix; uses modal editor instead of hover popover |
| Notifications | `frontend/src/pages/Notifications.jsx` | `mobile/app/(app)/notifications.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Pull-to-refresh + explicit Load More pagination + IST day groups + single/bulk read marking + deep-link navigation |
| Profile | `frontend/src/pages/Profile.jsx` | `mobile/app/(app)/profile.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Uses `expo-image-picker` (2MB check) + RN full-screen image preview `Modal` + draft field editing + Danger Zone account deletion |
| Fees | `frontend/src/pages/Fees.jsx` | `mobile/app/(app)/fees.tsx`, `mobile/src/components/fees/UpiPaymentModal.tsx`, `mobile/src/components/fees/PaymentVerification.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Card layout + modals instead of HTML tables; `UpiPaymentModal` pairs `Linking.openURL` (`upi://`) + `react-native-qrcode-svg` QR + `<queries>` Android manifest entry |
| Invoice PDF | `frontend/src/pages/InvoicePage.jsx` | `mobile/app/(app)/invoices/[invoiceId].tsx`, `mobile/src/lib/feeDocuments.ts` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Uses HTML template + `expo-print` / `expo-sharing` instead of `@react-pdf/renderer`, plus native preview card and Back navigation |
| Payment Receipt PDF | `frontend/src/pages/PaymentReceiptPage.jsx` | `mobile/app/(app)/payments/[paymentId].tsx`, `mobile/src/lib/feeDocuments.ts` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Uses HTML template + `expo-print` / `expo-sharing` instead of `@react-pdf/renderer`, plus native preview card and Back navigation |
| Reports | `frontend/src/pages/reports/ReportsDashboard.jsx` | `mobile/app/(app)/reports.tsx`, `mobile/src/components/reports/ReportFilterBar.tsx`, `AttendanceReportTab.tsx`, `FeeReportTab.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Preserves backend-INR units (`fromPaise: false`) for `/reports/*`; card lists replace HTML tables |
| User Management | `frontend/src/pages/admin/UserManagement.jsx` | `mobile/app/(app)/admin/users/index.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Card list + modals; renders explicit `ConfirmDialog` for primary admin handoff; `useDebouncedValue(350)` server search + pagination |
| Admin User Profile | `frontend/src/pages/admin/AdminUserProfile.jsx` | `mobile/app/(app)/admin/users/[id].tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Inline profile editor + `expo-image-picker` avatar upload + role-specific academic/student metadata cards + Enable/Disable/Archive/Restore actions |
| School Settings | `frontend/src/pages/admin/Settings.jsx` | `mobile/app/(app)/admin/settings.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Curated theme swatches + hex input, UPI settings, 2MB image picker upload, triggers `fetchProfile()` to refresh `ThemeProvider` shades immediately |
| Academic Calendar | `frontend/src/pages/admin/AcademicCalendar.jsx` | `mobile/app/(app)/admin/academic-calendar.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Uses IST `DatePickerField` modal + month filter + override CRUD cards |
| Bulk Import & Fee Wizard | `frontend/src/pages/admin/BulkImport.jsx` | `mobile/app/(app)/admin/import.tsx`, `mobile/src/components/admin/FeeImportWizard.tsx`, `mobile/src/lib/csvFiles.ts` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Uses `expo-document-picker` for spreadsheets and `expo-file-system` `File(Paths.cache)` + `expo-sharing` to share templates & 400 error CSV reports |
| Report Bug Modal | `frontend/src/components/modals/ReportBugModal.jsx` | `mobile/src/components/modals/ReportBugModal.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Uses multi-select `expo-image-picker` (max 3 screenshots, 5MB guard) instead of drag-and-drop |
| User Guide | `frontend/src/pages/UserGuide.jsx` | `mobile/app/user-guide.tsx`, `mobile/src/components/ui/MarkdownView.tsx`, `mobile/src/content/guides/index.ts` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Bundled offline markdown docs + pure-RN `MarkdownView` + TOC modal + `AsyncStorage` dark mode |
| Super Admin Dashboard | `frontend/src/pages/super-admin/SuperAdminDashboard.jsx` | `mobile/app/(app)/super-admin/index.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Uses IST `formatDateIST` / `toISTDateString`, tap-through to school detail, pull-to-refresh |
| Schools Directory | `frontend/src/pages/super-admin/SchoolsManagement.jsx` | `mobile/app/(app)/super-admin/schools/index.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Paginated card list, `DatePickerField` (`toISTDateString()` minDate, fixes web UTC date bug), swatch theme picker |
| School Detail | `frontend/src/pages/super-admin/SchoolDetail.jsx` (+ `school-profile/*`) | `mobile/app/(app)/super-admin/schools/[id].tsx`, `mobile/src/components/super-admin/SchoolSubscriptionTab.tsx`, `SchoolBillingTab.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | 3-tab layout + modal editors + `ConfirmDialog` replacements for `window.confirm`; IST date handling on `validUntil` |
| Subscription Plans | `frontend/src/pages/super-admin/SubscriptionPlans.jsx` | `mobile/app/(app)/super-admin/plans/index.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Card layout + direct "Manage Features & Limits" button to `/super-admin/plans/[planId]/features` |
| Plan Features | `frontend/src/pages/super-admin/PlanFeatures.jsx` | `mobile/app/(app)/super-admin/plans/[planId]/features.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Protects `isCore` features + uses `ConfirmDialog` for removal |
| Features Registry | `frontend/src/pages/super-admin/FeaturesRegistry.jsx` | `mobile/app/(app)/super-admin/features.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Category filter chips + modal key sanitization `[a-z0-9_.-]` |
| Subscription Catalog | `frontend/src/pages/super-admin/SubscriptionCatalog.jsx` | `mobile/app/(app)/super-admin/catalog.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Collapsible accordion cards showing pricing tiers and feature entitlements |
| Billing Management | `frontend/src/pages/super-admin/BillingManagement.jsx` | `mobile/app/(app)/super-admin/billing.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Searchable & paginated cards with IST `formatDateIST(..., 'datetime')` |
| Super Admin Managers | `frontend/src/pages/super-admin/SuperAdminManagement.jsx` | `mobile/app/(app)/super-admin/managers.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Syncs `authStore` `isPrimary` state + primary-transfer & self-delete `ConfirmDialog` prompts |
| Bug Reports | `frontend/src/pages/super-admin/BugReports.jsx` | `mobile/app/(app)/super-admin/bugs.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Filter chips, `Select` status updater, and full-screen screenshot zoom `Modal` |
| Global Feature Flags | `frontend/src/pages/super-admin/GlobalFeatureFlags.jsx` | `mobile/app/(app)/super-admin/global-flags.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | Emergency warning card, target feature selector, and `ConfirmDialog` archive confirmation |
| Super Admin Profile | `frontend/src/pages/super-admin/SuperAdminProfile.jsx` | `mobile/app/(app)/super-admin/profile.tsx` | IN PROGRESS (Code & Static Verified) | Staging/Android visual check pending | `expo-image-picker` avatar (2MB check) + zoom preview + editable fields + Danger Zone self-delete |

---

## 4. Copied from Web

*(Populated starting in Phase 1/2 as files are copied into `packages/shared/`. Do NOT move files out of `frontend/` during Stage A.)*

| Web Path | Shared Path | Copy Date | Web File Commit | Notes |
|---|---|---|---|---|
| `frontend/src/index.css` (L5–17) | `packages/shared/src/theme/computeSchoolThemeVars.ts` | 2026-12-10 | `4693f35` | Exact sRGB `color-mix` shade math (`50..950`) ported to pure TS |
| `frontend/src/lib/resolveNotificationRoute.js` | `packages/shared/src/routing/resolveNotificationRoute.ts` | 2026-12-24 | `6091e58` | Typed 1:1 port (synced PRs #28–#33: `invoice`/`payment` deep-link to `/invoices/:id` and `/payments/:id` with `/fees` fallback) |
| `frontend/src/lib/api.js` | `packages/shared/src/api/client.ts` | 2026-12-24 | `6091e58` | Factory with `TokenStorage` adapter + single-flight refresh mutex (synced PRs #28–#33: `SCHOOL_ARCHIVED`/`SCHOOL_INACTIVE` force-logout, `TOKEN_EXPIRED && !_retry`, skip `/auth/login`/`/auth/logout`/`_skipAuthRefresh`, explicit `Authorization` guard, missing access token guard) |
| `frontend/src/store/authStore.js` | `packages/shared/src/store/authStore.ts` | 2026-12-24 | `6091e58` | `zustand/vanilla` store factory + `pendingRedirect` deep-link capture (synced PRs #28–#33: `POST /auth/logout` revocation, `isLoggingOut`, clear tokens only on `401`/`403` in `fetchProfile`) |
| `frontend/src/components/layout/Navbar.jsx` (L10–26) | `packages/shared/src/formatters/date.ts` | 2026-12-10 | `4693f35` | Deterministic pure-JS `formatRelativeTime` (no `Intl.RelativeTimeFormat`) |
| `frontend/src/lib/unwrapPaginated.js` | `packages/shared/src/api/unwrapPaginated.ts` | 2026-12-11 | `4693f35` | Typed generic dual pagination + header unwrap (`unwrapPaginated`, `unwrapData`) |
| `frontend/src/services/api/academicCalendar.js`, `reports.js`, `subscription.js` (+ inline API calls audited across pages) | `packages/shared/src/api/domains/*`, `createDomainApis.ts` | 2026-12-11 | `4693f35` | Centralized typed domain API factory covering every backend route |
| `frontend/src/pages/Attendance.jsx` (L94–183, L250–290) | `packages/shared/src/helpers/attendance.ts` | 2026-12-11 | `4693f35` | IST weekday resolution, draft/lock init, teacher section eligibility, stats |
| `frontend/src/pages/TimeTable.jsx` (L42–43, L159–169, L242–250) | `packages/shared/src/helpers/timetable.ts` | 2026-12-11 | `4693f35` | Period chronological sort, matrix grid builder, 409 conflict formatter |
| `frontend/src/pages/Notifications.jsx` (L9–38) | `packages/shared/src/helpers/notifications.ts` | 2026-12-11 | `4693f35` | Deterministic IST midnight grouping (`Today`, `Yesterday`, `This Week`, `Older`) |
| `frontend/src/pages/admin/FeeImportWizard.jsx` (L7–132) | `packages/shared/src/helpers/feeImport.ts` | 2026-12-11 | `4693f35` | Pure 4-step wizard state reducer + resolution completeness checks |
| `frontend/src/pages/Fees.jsx` (paise balance rules) | `packages/shared/src/helpers/fees.ts` | 2026-12-11 | `4693f35` | Integer paise balance calculation counting `SUCCESS` payments |
| `frontend/src/pages/dashboard/utils.jsx` & `dashboard/index.jsx` | `packages/shared/src/helpers/dashboard.ts` | 2026-12-11 | `4693f35` | IST greeting/date/activity relative time, compact INR formatter, SVG chart geometry, collection segments, notice audience rules (`18177b9`) |
| `frontend/public/docs/*.md` | `mobile/src/content/guides/index.ts` | 2026-12-11 | `4693f35` | Bundled static User Guide markdown content for offline mobile rendering |

---

## 5. Backend Change Requests

| ID | Description | Target Files (`main`) | Proposed Diff / Contract | Status |
|---|---|---|---|---|
| **BCR-001** | **Expo Push Notification Support** *(Separate `DeviceToken` model + `ExpoPushTicket` receipt queue; see full specification below).* | `backend/prisma/schema.prisma`, `backend/src/validators/pushNotificationSchemas.js`, `backend/src/controllers/pushNotificationController.js`, `backend/src/routes/pushNotification.routes.js`, `backend/src/controllers/schoolController.js`, `backend/src/services/notificationService.js`, `backend/src/utils/cron.js`, `backend/src/config/env.js`, `backend/package.json` | Separate `DeviceToken` table (preserving `PushSubscription` untouched); authenticated register/unregister routes under `/api/push`; `Promise.allSettled` Web + Expo channel fan-out; chunked send + exponential backoff + two-step ticket/receipt `DeviceNotRegistered` cleanup + stale pruning cron. **Full spec in Section 5.1 below.** | `PROPOSED` |
| **BCR-002** | **Paginated / Searchable Student Selector Support (>100 students).** `userController.js` caps `limit` at `MAX_LIMIT = 100`. `Fees.jsx` queries `GET /api/users?role=STUDENT&limit=100` for its student combobox, and `FeeImportWizard.jsx` queries `GET /api/users?role=STUDENT` unpaginated. Once a school has >100 students, mobile `EntityCombobox` should search server-side (`?role=STUDENT&q=...&limit=20`). No backend break if server-side search is used, OR if unpaginated dropdown is desired, document behavior. | `backend/src/controllers/userController.js` (optional — only if >100 cap should be lifted, otherwise mobile uses server-side `q` search) | Verify whether `GET /api/users?role=STUDENT&q=<term>&limit=20` suffices for mobile `EntityCombobox` or if a lightweight `/api/users/directory` endpoint is wanted. | `PROPOSED` (needs decision) |
| **BCR-003** | **API Health / Compatibility & CORS / Versioning (Optional).** React Native does not send an `Origin` header (allowed by `cors.js` L43 `!requestOrigin`), so mobile requests work out of the box. However, adding a `X-Client-Version` / `X-Client-Platform` header allowlist in `cors.js` `allowedHeaders` (and optional `/api/v1` alias or minimum-supported-version check) is recommended before Play Store release for forced-upgrade support. | `backend/src/config/cors.js`, `backend/src/app.js` | Add `X-Client-Platform`, `X-Client-Version` to `allowedHeaders` in `cors.js`; optional `/api/config/min-version` endpoint. | `PROPOSED` |

### Web Bugs / Contract Warts Observed (Do Not Fix Here)
- **Contract wart — Dual pagination shapes:** List endpoints return a raw array without pagination params and `{ data, pagination }` with them (`bugs` also preserves `{ bugs, data, pagination }`). Mobile will standardize on `unwrapPaginated`.
- **Accounts Dashboard broken Quick Action (`frontend/src/pages/dashboard/AccountsDashboard.jsx`):** "Import Data" button navigates to `/admin/import`, which is blocked for `ACCOUNTS` on both frontend and backend (`Access Denied`).
- **Accounts Dashboard silent error (`AccountsDashboard.jsx`):** Returns `null` (blank screen) if `GET /api/dashboard/accounts` fails instead of rendering `FallbackDashboard`.
- **Student Attendance placeholder (`frontend/src/pages/Attendance.jsx`):** Renders `"Student Attendance View Coming Soon"` even though `GET /api/attendance` supports student self-scoping.
- **Admin "Make Primary" modal missing (`frontend/src/pages/admin/UserManagement.jsx`):** `showPrimaryConfirm` state is set but no `<ConfirmDialog>` is rendered in JSX.
- **Unimplemented report endpoints (`backend/src/controllers/reportsController.js`):** `/reports/attendance/chronic-absentees` returns placeholder and `/reports/attendance/comparative` returns `501`.
- **WEB BUG — `toISOString().split('T')[0]` UTC date shift (user hotfixing on `main`):** Five web files call `new Date().toISOString().split('T')[0]` (`frontend/src/pages/Attendance.jsx` L12, L285; `frontend/src/pages/admin/AcademicCalendar.jsx` L44, L310; `frontend/src/pages/Fees.jsx` L225; `frontend/src/pages/super-admin/SchoolDetail.jsx` L55, L185; `frontend/src/pages/super-admin/SchoolsManagement.jsx` L231). Between 00:00 and 05:29 IST this produces yesterday's UTC calendar date. *(Do not fix in `mobile-dev`; watch `main` hotfix merge.)*

---

## 6. Decision Log

| Date | Decision | Reason | Alternatives Considered |
|---|---|---|---|
| 2026-12-10 | **Contract Wart Logged:** Use `unwrapPaginated` across `packages/shared` for list endpoints. | Backend list endpoints return raw arrays without pagination query params and `{ data, pagination }` with them. | Refactoring backend now (disallowed under Stage A rules). |
| 2026-12-10 | **APPROVED — Styling:** `StyleSheet` + design tokens (no NativeWind). Tokens mirror web Tailwind scales; per-school theme via `ThemeProvider` computing `blue-50..950` from school color. | Zero RC/compiler risk (NativeWind v5 is still RC and v4 is Tailwind v3), deterministic Metro builds, full TypeScript token safety, and clean `ThemeProvider` + `computeSchoolThemeVars` integration across our Primitives layer. | NativeWind v5 (`@rc`, Tailwind v4); NativeWind v4 (stable, Tailwind v3). |
| 2026-12-10 | **APPROVED — Expo SDK & React Versions:** Expo SDK 58 / React `19.3.0` with **pinned exact versions** (alongside `expo-router`, `expo-dev-client`, `expo-secure-store`, `expo-notifications`, `react-native-svg`, `expo-print`, `expo-sharing`, `expo-image-picker`, `expo-document-picker`, `react-native-qrcode-svg`, `lucide-react-native`, `@react-native-community/datetimepicker`, `@react-native-async-storage/async-storage`). | Latest stable Expo SDK (Oct 2026) with React 19 parity; pinning exact versions prevents silent minor/patch drift between local dev and EAS builds. | Unpinned `~`/`^` ranges; older SDK 54–57. |
| 2026-12-10 | **Proposed Monorepo Workspace Setup:** Root `package.json` using **npm workspaces** scoped to `["packages/*", "mobile"]` during Stage A. | `frontend/` and `backend/` each have standalone `package.json` + `package-lock.json` and deploy independently. Scoping root npm workspaces to `["packages/*", "mobile"]` leaves `frontend/` and `backend/` 100% untouched (Stage A compliance), avoids React 19.2 vs 19.3 hoisting conflicts, and requires no new package manager install (Node 22 + npm 10.9.8 already present). In Stage B, `"frontend"` can join workspaces once web adopts `packages/shared`. | 1) Including `frontend` & `backend` in root workspaces now (violates Stage A untouched rule & risks lockfile/deploy churn); 2) `pnpm` workspaces (extra tool setup, and RN/Metro still typically needs hoisted `node_modules`). |
| 2026-12-10 | **APPROVED — Dates, Currency & Deep-Link Redirects:** Deterministic pure JS formatters in `packages/shared` (`formatINR`, `formatDateIST`, `toISTDateString`, relative time) with IST boundary unit tests — do **not** rely on device ICU. Also persist unauthenticated notification-tap deep links alongside 401 `redirectAfterLogin` state. | Android OEM ROMs on Hermes can ship stripped ICU data for `en-IN` / `RelativeTimeFormat` / `Asia/Kolkata`, and UTC `.toISOString()` shifts dates before 05:30 IST. Pure JS formatters guarantee identical output across all devices without polyfill bloat. | Relying on Hermes device `Intl` or bundling full FormatJS ICU + timezone tables. |
| 2026-12-10 | **Use `zustand/vanilla` (`createStore`) in `@schoolchakra/shared`:** Shared auth store exports a framework-agnostic vanilla store, wrapped by React/RN hooks via `useStore(...)`. | Keeps `@schoolchakra/shared` free of `react` / `react-dom` runtime dependencies so shared logic & tests run in pure Node/Vitest while staying 100% reactive in mobile/web. | Re-exporting React `create()` from `packages/shared` (fails in pure Node Vitest without React installed). |
| 2026-12-10 | **ESLint Node import resolver in `mobile/eslint.config.mjs`:** Strip `typescript` (`unrs-resolver` native `.node` DLL) from `eslint-config-expo`'s `import/resolver` while retaining `node` resolver + strict `tsc --noEmit`. | `unrs-resolver` failed to load its native Win32 binding on this host even when present in `node_modules`. `tsc --noEmit` already validates all TS path aliases (`@/*`, `@schoolchakra/shared`). | Reinstalling/rebuilding Rust native bindings on Windows; disabling ESLint completely (worse). |
| 2026-12-10 | **Narrow Metro `watchFolders` in `mobile/metro.config.js`:** Watch only `packages/shared` and root `node_modules`. | Watching the entire repo root forces Metro to traverse `frontend/node_modules` and `backend/node_modules`. | Watching entire repo root (causes slow Metro startup/exports). |
| 2026-12-11 | **Scope & Push Architecture Locked (`BCR-001`):** 1) Keep all 12 Super Admin screens in scope for Phase 5 (built last; release gate decision deferred to user). 2) `BCR-001` uses a separate `DeviceToken` model (plus `ExpoPushTicket` queue) rather than extending `PushSubscription`. | Preserves existing Web Push storage and cleanup paths cleanly while supporting Expo token ownership reassignment, multi-instance receipt verification, and stale-token pruning. | Extending `PushSubscription` with nullable Web Push keys (mixed concerns and awkward unique constraints). |
| 2026-12-11 | **Pure-JS `DatePickerField` modal (`mobile/src/components/ui/DatePickerField.tsx`):** Build a token-styled calendar grid modal backed by `@schoolchakra/shared` IST helpers instead of adding `@react-native-community/datetimepicker` in Phase 3. | Zero native binary/dev-client rebuild friction across Expo Go, Android, and Expo Web, while guaranteeing consistent `Asia/Kolkata` `YYYY-MM-DD` bounds. Native picker can still be added later if desired. | Installing `@react-native-community/datetimepicker` native module right now. |
| 2026-12-11 | **Invoice & Receipt PDFs via `expo-print` HTML templates (`mobile/src/lib/feeDocuments.ts`):** Generate A4 invoices and payment receipts from escaped HTML templates via `expo-print` + `expo-sharing`. | `@react-pdf/renderer` targets web/Node DOM APIs cleanly on web, whereas `expo-print` renders pixel-sharp native A4 PDFs and system print sheets across Android/iOS without maintaining parallel canvas renderers. | Attempting `@react-pdf/renderer` shims in React Native or server-side PDF rendering (disallowed under Stage A). |
| 2026-12-11 | **Android 11+ UPI `<queries>` config plugin (`mobile/plugins/withUpiQueries.js`) + `react-native-qrcode-svg`:** Add `<intent>` query for `upi://` scheme in `AndroidManifest.xml` during prebuild alongside scannable SVG QR fallback. | Android 11+ package visibility blocks `Linking.canOpenURL('upi://...')` / intent resolution without explicit `<queries>` declaration; QR fallback guarantees payment even without a local UPI app. | Relying on `Linking.openURL('upi://...')` alone (breaks `canOpenURL` and app chooser checks on Android 11+). |
| 2026-12-11 | **CSV template & error export via `expo-file-system` `File(Paths.cache)` + `expo-sharing` (`mobile/src/lib/csvFiles.ts`):** Write CSV text into Expo SDK 58 cache `File` and open native share sheet. | Replaces browser `Blob` + `<a download>` patterns (`BulkImport.jsx`) reliably on Android without storage permission prompts. | Legacy `FileSystem.writeAsStringAsync` API (deprecated in SDK 58's modern `File`/`Paths` API). |
| 2026-12-11 | **Bundled offline User Guide + pure-RN `MarkdownView` (`mobile/src/components/ui/MarkdownView.tsx`, `mobile/src/content/guides/index.ts`):** Parse and render all 6 `.md` guides natively using design tokens without third-party markdown libraries. | Works offline without fetching `/docs/*.md` over HTTP, supports dark/light persistence + TOC heading scroll offsets, and avoids React 19 peer dependency conflicts in third-party RN markdown packages. | Installing `react-native-markdown-display` (unmaintained for React 19) or `WebView` HTML rendering. |
| 2026-12-11 | **Passive `OfflineBanner` via Axios interceptors + `AppState` `/health` check (`mobile/src/lib/networkStatus.ts`):** Detect network/server unreachability and provide one-tap Retry in `AppShell`. | Works immediately across Expo Web and Android dev-client without adding another native module before Phase 6 prebuild/EAS setup. | Installing `@react-native-community/netinfo` (can still be layered in Phase 6 if OS-level cellular/Wi-Fi state is desired). |
| 2026-12-11 | **EAS `appVersionSource: "local"` + stripped `RECORD_AUDIO` permission (`mobile/eas.json`, `mobile/app.json`):** Pin `version: "1.0.0"` + `android.versionCode: 1` locally in `app.json` and disable microphone/camera permissions on `expo-image-picker` alongside `android.blockedPermissions`. | Lets EAS read initial versioning directly before `eas init` and prevents Google Play rejection for unused `RECORD_AUDIO` permissions on a school ERP app. | Leaving `expo-image-picker` default permissions (injects `RECORD_AUDIO`) or `"remote"` version source before `eas init`. |
| 2026-12-12 | **Android APK size & EAS archive optimization (`.easignore`, `mobile/app.json`, `mobile/app/_layout.tsx`, `mobile/eas.json`):** Enable R8 minification & resource shrinking, `useLegacyPackaging: true`, `buildArchs: ["armeabi-v7a", "arm64-v8a"]` (drop x86/x86_64), deep-import `Montserrat_600SemiBold` (`46 -> 29` bundle assets), exclude `frontend/`/`backend/`/`docs/` via `.easignore`, and map `"environment"` per EAS profile (`preview` for Firebase APK testing). | Eliminates emulator x86 native `.so` bloat, compresses `.so` libraries in direct APKs, removes 17 unused `.ttf` font files (~5.7 MB), and keeps EAS cloud uploads lean without breaking monorepo workspace resolution. | Leaving default 4-ABI unminified APK + barrel font import + uploading entire monorepo. |

---

### 5.1 BCR-001 Specification — Expo Push Notification Support (`PROPOSED`, Spec Only)

> **Scope rule:** Specification only. Nothing in this section is implemented in `mobile-dev` (`backend/` stays untouched under Stage A). Implement on `main` when ready to unblock Phase 5 Push Notifications.

#### 1. Prisma Schema (`backend/prisma/schema.prisma`)

Follows existing UUID primary keys (`@id @default(uuid())`), relation conventions, and explicit cascade cleanup:

```prisma
enum DeviceTokenProvider {
  EXPO
}

enum DevicePlatform {
  ANDROID
  IOS
}

enum ExpoTicketStatus {
  PENDING
  PROCESSING
  DONE
  FAILED
}

model DeviceToken {
  id         String              @id @default(uuid())
  userId     String
  user       User                @relation(fields: [userId], references: [id], onDelete: Cascade)
  schoolId   String?             // Nullable to match User.schoolId (SUPER_ADMIN has schoolId = null)
  school     School?             @relation(fields: [schoolId], references: [id], onDelete: Cascade)
  token      String              @unique
  provider   DeviceTokenProvider @default(EXPO)
  platform   DevicePlatform
  appVersion String?
  lastSeenAt DateTime            @default(now())
  createdAt  DateTime            @default(now())
  updatedAt  DateTime            @updatedAt

  @@index([userId])
  @@index([schoolId])
  @@index([lastSeenAt])
}

model ExpoPushTicket {
  id                String           @id @default(uuid())
  ticketId          String           @unique
  token             String           // Needed to prune DeviceToken when Expo receipt omits token
  notificationLogId String?
  status            ExpoTicketStatus @default(PENDING)
  attempts          Int              @default(0)
  checkAfter        DateTime         // Scheduled at now + 15 minutes per Expo guidance
  lockedAt          DateTime?        // Multi-instance worker lease timestamp
  createdAt         DateTime         @default(now())

  @@index([status, checkAfter])
  @@index([token])
}
```

**Back-relations & Cascade Cleanup:**
- Add `deviceTokens DeviceToken[]` on both `model User` (next to `pushSubscriptions`) and `model School`. Both use `onDelete: Cascade`.
- Update `deleteSchool` transaction in `backend/src/controllers/schoolController.js` (alongside `prisma.pushSubscription.deleteMany` at line 234) BEFORE `prisma.user.deleteMany` and `prisma.school.delete`:
  ```js
  prisma.deviceToken.deleteMany({ where: { OR: [{ schoolId: id }, { user: { schoolId: id } }] } }),
  ```

#### 2. Migration Plan

1. **Additive-only migration** on `main`: `npx prisma migrate dev --name add_device_tokens_and_expo_tickets` (creates `DeviceTokenProvider`, `DevicePlatform`, `ExpoTicketStatus`, `DeviceToken`, `ExpoPushTicket`, and foreign keys + indexes).
2. Zero modifications to `PushSubscription`, `NotificationLog`, `UserNotification`, or existing Web Push endpoints (`/api/push/subscribe`, `/api/push/unsubscribe`). Existing browser subscriptions remain 100% intact.
3. Production deployment runs standard `npx prisma migrate deploy` with zero downtime (pure table/enum additions).
4. Dependency addition in `backend/package.json`: install `expo-server-sdk` (and optional `EXPO_ACCESS_TOKEN` env var in `backend/src/config/env.js` if Expo Push Security is enabled).

#### 3. Endpoint Contracts

Mounted on `backend/src/routes/pushNotification.routes.js` (`/api/push`), which already applies `router.use(authMiddleware)` and `router.use(schoolValidityMiddleware)`:

| Method & Path | Middlewares | Request Body (Zod) | Auth & Scoping Rules | Response |
|---|---|---|---|---|
| `POST /api/push/device-tokens` | `authMiddleware`, `schoolValidityMiddleware`, `validate({ body: registerDeviceTokenSchema })` | `{ token: string, platform: 'android' \| 'ios' \| 'ANDROID' \| 'IOS', appVersion?: string, provider?: 'EXPO' }` | `userId` & `schoolId` derived strictly from `req.user` (`{ userId, schoolId }`); never trust body `userId`/`schoolId`. `Expo.isExpoPushToken(token)` validated. `platform` trimmed, uppercased, and mapped to `DevicePlatform`. | `200 OK` / `201 Created`: `{ message: 'Device token registered' }` |
| `POST /api/push/device-tokens/unregister` *(or `DELETE /api/push/device-tokens` with body)* | `authMiddleware`, `schoolValidityMiddleware`, `validate({ body: unregisterDeviceTokenSchema })` | `{ token: string }` | Deletes via `prisma.deviceToken.deleteMany({ where: { token, userId: req.user.userId } })` — ownership check guarantees a user can only unregister their own binding (POST avoids proxy/RN body stripping on DELETE). | `200 OK`: `{ message: 'Device token unregistered' }` |

**Zod Schemas (`backend/src/validators/pushNotificationSchemas.js`):**
```js
import { Expo } from 'expo-server-sdk';

const registerDeviceTokenSchema = z.object({
  token: z.string().trim().min(1, 'Push token is required').refine(
    (val) => Expo.isExpoPushToken(val),
    'Invalid Expo push token format'
  ),
  platform: z.string().trim().toUpperCase().pipe(z.enum(['ANDROID', 'IOS'])),
  provider: z.string().trim().toUpperCase().pipe(z.enum(['EXPO'])).default('EXPO').optional(),
  appVersion: z.string().trim().max(32).optional(),
});

const unregisterDeviceTokenSchema = z.object({
  token: z.string().trim().min(1, 'Push token is required'),
});
```

#### 4. Registration Lifecycle & Token Hygiene

- **Upsert & Same-Device Reassignment:** `registerDeviceToken(userId, schoolId, data)` executes `prisma.deviceToken.upsert({ where: { token }, update: { userId, schoolId, platform, provider: 'EXPO', appVersion: data.appVersion ?? null, lastSeenAt: new Date() }, create: { userId, schoolId, token, platform, provider: 'EXPO', appVersion: data.appVersion ?? null, lastSeenAt: new Date() } })`. If User B logs in on User A's physical device, ownership atomically reassigns to User B without `P2002` errors.
- **When Mobile Registers:**
  1. Immediately after login (`POST /api/auth/login`) once `Notifications.getExpoPushTokenAsync` resolves.
  2. During session hydration (`GET /api/auth/me`) and after every token refresh (`POST /api/auth/refresh` success or OS `Notifications.addPushTokenListener` rotation), keeping `lastSeenAt` and `appVersion` fresh.
- **When Mobile Unregisters:** Before clearing tokens on explicit user logout (best-effort; non-blocking if offline or token already expired).
- **Automatic Server-Side Pruning (covers expired sessions, disabled/archived accounts, uninstalls):**
  1. Immediate delete when Expo push ticket reports `details.error === 'DeviceNotRegistered'`.
  2. Delayed delete when Expo push receipt reports `details.error === 'DeviceNotRegistered'`.
  3. Scheduled stale-token prune in daily cron (`0 2 * * *` in `backend/src/utils/cron.js`): delete `DeviceToken` rows where `lastSeenAt < now() - 90 days` (plus optional cleanup for users where `isArchived = true` or `isActive = false` older than 30 days).

#### 5. Notification Service Integration (`backend/src/services/notificationService.js`)

1. **Upstream Eligibility & Inactive/Archived Guards:**
   - Currently `notifySchoolByRoles` (L138) and `notifySchool` (L197) filter `{ isActive: true, isArchived: false }`, whereas **`notifyUser` (L115) and `notifySection` (L163) do not check `isActive` / `isArchived`**. Fix both:
     - `notifyUser`: query `user` with `{ select: { isActive: true, isArchived: true, notificationPreferences: true } }`; return early if `!user || !user.isActive || user.isArchived`.
     - `notifySection`: add `isActive: true, isArchived: false` when filtering `studentProfiles`.
2. **Device Lookup by `userId` Only:**
   - Query `prisma.deviceToken.findMany({ where: { userId: { in: eligibleUserIds } } })` (or `{ where: { userId } }` in `notifyUser`) without filtering by `schoolId`. Multi-tenant & role targeting stays upstream in `eligibleUserIds`.
3. **NotificationLog Ordering (`notificationId` in payload):**
   - Generate `NotificationLog` **before** channel dispatch (pre-allocate UUID `id` or create `NotificationLog` + `UserNotification` rows first with `sentCount: 0`, then update `NotificationLog.sentCount` after delivery) so every push payload carries the real `notificationLog.id`.
4. **Parallel Channel Fan-Out (`Promise.allSettled`):**
   - Run Web Push and Expo delivery concurrently via `const [webRes, expoRes] = await Promise.allSettled([_sendToWebSubscriptions(...), _sendToExpoTokens(...)])`. One channel failing or slowing down never blocks the other; total `sentCount` sums fulfilled counts.
5. **Expo Payload Shape:**
   ```js
   {
     to: deviceToken.token,
     sound: 'default',
     title: payload.title,
     body: payload.body,
     data: {
       notificationId,
       entityType: entity.entityType ?? null,
       entityId: entity.entityId ?? null,
     },
   }
   ```

#### 6. Expo Chunking, Retry Backoff & Receipt Verification Job

- **Chunked Sending:** Filter valid tokens via `Expo.isExpoPushToken`, batch into chunks of **<= 100 messages** using `expo.chunkPushNotifications(messages)` (Expo documented request limit; respects 600 notifications/sec project ceiling).
- **Transient Retry Policy:** Retry per chunk on HTTP `429`, `5xx`, or network/socket timeout (`ECONNRESET`, `ETIMEDOUT`) with exponential backoff + jitter (max 3 attempts: `1s -> 2s -> 4s`). Do **not** retry `4xx` malformed payload errors.
- **Immediate Ticket Inspection:**
  - Align chunk entries 1:1 with returned `tickets`:
    - `ticket.status === 'ok'`: bulk-insert into `ExpoPushTicket` with `ticketId: ticket.id`, `token`, `notificationLogId`, `checkAfter = new Date(Date.now() + 15 * 60 * 1000)` (Expo recommends >= 15 min delay before polling receipts).
    - `ticket.status === 'error'`: if `ticket.details?.error === 'DeviceNotRegistered'`, add `token` to batch `deleteMany`. Log other errors (`MessageTooBig`, `MessageRateExceeded`, `InvalidCredentials`).
- **Receipt Cron Job (`backend/src/utils/cron.js`):**
  - Cron schedule: `"*/5 * * * *"` (every 5 minutes; started inside `cronJob.start()`).
  - **Multi-instance idempotency:** Atomically claim up to 1,000 due rows in PostgreSQL using `FOR UPDATE SKIP LOCKED` (also reclaims rows stuck in `PROCESSING` with `lockedAt < NOW() - INTERVAL '10 minutes'` from crashed instances):
    ```sql
    WITH claimed AS (
      SELECT id FROM "ExpoPushTicket"
      WHERE (status = 'PENDING' AND "checkAfter" <= NOW())
         OR (status = 'PROCESSING' AND "lockedAt" < NOW() - INTERVAL '10 minutes')
      ORDER BY "checkAfter" ASC
      LIMIT 1000
      FOR UPDATE SKIP LOCKED
    )
    UPDATE "ExpoPushTicket" t
    SET status = 'PROCESSING', "lockedAt" = NOW(), attempts = attempts + 1
    FROM claimed
    WHERE t.id = claimed.id
    RETURNING t.id, t."ticketId", t.token, t.attempts, t."createdAt";
    ```
  - Batch claimed `ticketId`s using `expo.chunkPushNotificationReceiptIds(...)` (max **1,000** receipt IDs per Expo request) and call `expo.getPushNotificationReceiptsAsync(chunk)`.
  - Receipt outcomes:
    - `receipt.status === 'ok'`: delete processed `ExpoPushTicket` row (or mark `DONE`).
    - `receipt.status === 'error'`: if `receipt.details?.error === 'DeviceNotRegistered'`, delete matching `DeviceToken` (`where: { token }`) and delete the `ExpoPushTicket`. For permanent config errors (`InvalidCredentials`, `MessageTooBig`, `MismatchSenderId`), log structured error and mark `FAILED` (do not delete token).
    - Ticket absent from response: if `createdAt < now() - 24h` (Expo's 24h receipt retention window) or `attempts >= 6`, delete/expire ticket; otherwise reset to `PENDING` with backoff `checkAfter = now() + 15m`.
    - Network/429 error on `getReceipts`: reset claimed rows to `PENDING` with backoff (`checkAfter = now() + 5m * attempts`) unless `attempts >= 6`.

#### 7. Manual Setup Checklist (EAS / FCM Credentials — Required Before Production Push Testing)

- [ ] **Firebase Project & Android App:** Create/open Firebase project, register Android app with exact `android.package` (`com.schoolchakra.app`, matching `mobile/app.json`), enable **Firebase Cloud Messaging API (V1)**.
- [ ] **FCM V1 Service Account Key in EAS:** Generate a Firebase Service Account JSON key (Project Settings -> Service Accounts) and upload it to Expo EAS (`eas credentials` -> `Android` -> `Push Notifications` -> upload FCM V1 key). *(Never commit JSON key or `google-services.json` to git.)*
- [ ] **`google-services.json` (if native Firebase messaging metadata needed):** Place locally untracked for `eas build` / EAS file secret and confirm `.gitignore` exclusion.
- [ ] **Expo Push Security (optional, recommended):** If Enhanced Push Security is turned on in Expo dashboard, create an `EXPO_ACCESS_TOKEN` and add it to backend `.env` / Render environment (`config.expoAccessToken`).
- [ ] **Verify E2E on Dev Client:** Run `expo-dev-client` build on physical Android device (push tokens require FCM/Play Services; emulators without Google Play fail), confirm `POST /api/push/device-tokens`, trigger test notice/assignment, verify delivery + tap deep link.

---

---

## 7. Open Questions / Blockers

1. ~~**Workspace setup approval:**~~ Resolved (`2026-12-10`): npm workspaces `["packages/*", "mobile"]`.
2. **Staging API URL & test credentials:** Pending user test pass of Phase 1 against staging/local backend (`EXPO_PUBLIC_API_URL` and test accounts for Phase 3–4 screen verification).
3. ~~**Super Admin scope on mobile:**~~ Resolved (`2026-12-11`): All 12 `/super-admin/*` screens stay in scope for Phase 5, built last; final release inclusion remains user's decision later.
4. ~~**BCR-001 (Push Notifications):**~~ Resolved (`2026-12-11`): Separate `DeviceToken` + `ExpoPushTicket` architecture selected; full specification added under Section 5.1 (`Status: PROPOSED`, awaiting ship to `main` before Phase 5 push wiring).

---

## 8. Next Steps

1. Configure EAS environment variables (`EXPO_PUBLIC_API_URL` for `preview`/`production`) + `npx eas init` outside sandbox, and export Play Store `512x512` (`1024x1024` adaptive) icon + `1024x500` feature graphic per `docs/mobile/PLAY_STORE_CHECKLIST.md`.
2. Execute `docs/mobile/STAGING_E2E_GUIDE.md` against the staging backend on an Android dev-client/preview build, capture mobile screenshots, and update Parity Table rows from `IN PROGRESS` to `DONE`.
3. Ship `BCR-001` on `main` (unblocking `expo-notifications`), upload Play signing/FCM credentials to EAS, and trigger `eas build --platform android --profile internal` + `eas submit` to Play Console internal testing.
