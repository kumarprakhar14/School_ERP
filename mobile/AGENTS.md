# `mobile/` (`@schoolchakra/mobile`) — Agent Guide (`AGENTS.md`)

Read root `../AGENTS.md` and `../packages/shared/AGENTS.md` first. This guide documents the entire Android/Expo codebase so you can work in `mobile/` without scanning every screen or component.

---

## 1. Platform, Build Config & Monorepo Integration

- **Stack:** Expo SDK `58.1.2`, Expo Router `58.0.35`, React Native `0.88.2`, React `19.3.0`, Zustand `5.1.0`, Axios `1.22.0`, `@schoolchakra/shared` (`*`).
- **Workspace Commands (from root or `mobile/`):**
  - `npm --workspace=@schoolchakra/mobile run start` / `android` / `web`
  - `npm --workspace=@schoolchakra/mobile run typecheck` (`tsc --noEmit`)
  - `npm --workspace=@schoolchakra/mobile run lint` (`expo lint`)
  - `npm --workspace=@schoolchakra/mobile test` (`vitest run`)
- **Metro & TypeScript (`metro.config.js`, `tsconfig.json`, `vitest.config.mts`):**
  - `watchFolders`: `[../packages/shared, ../node_modules]` (explicitly avoids watching `frontend/` or `backend/`).
  - Path aliases: `"@/*": ["./src/*"]` and `"@schoolchakra/shared": ["../packages/shared/src/index.ts"]`.
  - TypeScript strict mode (`strict: true`, `noUncheckedIndexedAccess: true`).
- **Android Build & Native Config (`app.json`, `eas.json`, `plugins/withUpiQueries.js`):**
  - Package `com.schoolchakra.app` (`versionCode: 3`), URI scheme `schoolchakra`, `softwareKeyboardLayoutMode: "resize"`, blocks `android.permission.RECORD_AUDIO`.
  - `expo-image-picker` configured for photos only (`cameraPermission: false`, `microphonePermission: false`).
  - `expo-build-properties`: `enableMinifyInReleaseBuilds: true`, `enableShrinkResourcesInReleaseBuilds: true`, `useLegacyPackaging: true`, `buildArchs: ["armeabi-v7a", "arm64-v8a"]`.
  - **`plugins/withUpiQueries.js`:** Expo config plugin adding `<queries><intent><action android:name="android.intent.action.VIEW"/><data android:scheme="upi"/></intent></queries>` to `AndroidManifest.xml` for Android 11+ UPI app discovery (`Linking.canOpenURL`/`openURL`).
  - **`eas.json`:** Android profiles `development` (dev-client APK), `preview` (internal APK), `internal` (Play Store AAB), `production` (Play Store AAB).

---

## 2. Design Tokens & Dynamic School Theming (`src/theme/`)

- **`src/theme/tokens.ts`:** Re-exports `colors`, `warmColors`, `semanticColors`, `themeColorPresets`, `pdfTokens`, `spacing`, `semanticSpacing`, `radii`, `typography`, and `layout` directly from `@schoolchakra/shared` (`packages/shared/src/theme/tokens.ts`), and adds `screenLayout` (`scrollContent` / `contentPadding` matching web `Layout.jsx` `px-4 py-5` + `pb-8` + `space-y-6`), RN `overlays`, `fontFaces`, and `shadows` (`none`, `sm`, `md`, `surface`, `elevated`, `popover`, `card`, `modal`, `inputFocus`, `authCard`, `authCta`).
- **`src/theme/ThemeProvider.tsx`:** Uses `computeSchoolThemeVars` (`@schoolchakra/shared`) to derive `blue[50..950]` and `schoolTheme` (`primary`, `isDarkPrimary`, `contrastText`) dynamically from the signed-in school's `themeColor` (synced in `app/_layout.tsx`).
- **Strict Rule:** Always read colors, spacing, radii, typography, and shadows via `useTheme()` (`theme.colors`, `theme.blue`, `theme.spacing`, `theme.radii`, `theme.typography`, `theme.shadows`) or primitive components (`Box`, `Text`, `Button`, `Card`, etc.). Never invent raw hex colors or arbitrary spacing.

---

## 3. Core Libs, Storage, Network & Native Integrations (`src/lib/`)

- **`src/lib/env.ts` (`getApiBaseUrl`):** Reads `EXPO_PUBLIC_API_URL`; falls back to `http://10.0.2.2:5000/api` on Android (`http://localhost:5000/api` on iOS/web).
- **`src/lib/tokenStorage.ts`:** Uses `expo-secure-store` on native (`schoolchakra_token`, `schoolchakra_refresh_token`) and `localStorage` on web. Does **not** use `AsyncStorage` (`AsyncStorage` is used only in `app/user-guide.tsx` for `userGuideTheme`).
- **`src/lib/auth.ts` & `src/lib/api.ts`:**
  - Wires `createApiClient` + `createAuthStore` + `createDomainApis` (`apis`) from `@schoolchakra/shared`.
  - Tracks `currentRoutePath` for return-path `pendingRedirect`.
  - `onForceLogout`: resets session, shows blocking `Alert.alert('Session Ended', ...)` on native (or `alert`/toast on web), redirects to `/login`.
  - `onForbidden`: triggers `toast.tsx` (`SCHOOL_EXPIRED_ADMIN`).
- **`src/lib/networkStatus.ts` + `src/components/ui/OfflineBanner.tsx`:**
  - Installs Axios response interceptor (`isOffline = true` when `!err.response` and not `ERR_CANCELED`; `isOffline = false` on any server response).
  - Probes `GET /health` (`timeout: 5000`) on web `online`/`offline` events and RN `AppState` `'active'` transitions. **No offline domain-data caching exists.**
- **`src/lib/feeDocuments.ts`:** `buildInvoiceHtml` & `buildPaymentReceiptHtml` (HTML-escaped via `esc()`, `calculateInvoiceBalance`, `formatDateIST`, `formatINR(..., { fromPaise: true, decimals: 2 })`) consumed with `expo-print` (`Print.printAsync`, `Print.printToFileAsync`) + `expo-sharing`.
- **`src/lib/csvFiles.ts` (`shareCsvText`):** Writes CSV to `new File(Paths.cache, filename)` (`expo-file-system`) and shares via `expo-sharing` (falling back to RN `Share.share`).
- **`src/lib/toast.tsx`:** Safe-area-aware animated toast provider + imperative `triggerToast(msg, type)` bridge.
- **`src/content/guides/index.ts`:** Bundled markdown user guides rendered via `MarkdownView.tsx`.

---

## 4. Components (`src/components/` — 41 files)

- **Shell (`components/shell/`):**
  - `AppShell.tsx`: Animated `-280 -> 0` slide drawer (grouped navigation + compact `User Guide` / `Report an Issue` footer on Warm Campus `rail`), Android `BackHandler` modal/drawer dismissal, debounced `/search` (`>= 3` chars, `AbortController`), mount `/notifications?limit=5` + mark-read, `ReportBugModal`, logout `ConfirmDialog`, `<OfflineBanner />`, preserving centered modal popups for Search, Notifications, and Account Menu.
  - `NavConfig.ts`: `ROLE_NAV_GROUPS` (matching web `roleNavGroups`) and derived `ROLE_NAV_ITEMS` for all 5 roles.
  - `ErrorBoundary.tsx`, `SplashScreenView.tsx`.
- **Primitives (`components/primitives/`):** `Box`, `Text` (`Plus Jakarta Sans` headings, `Inter` body, `JetBrains Mono` monospace, `tabularNums`), `Button` (`primary`, `gradient`, `secondary`, `soft`, `outline`, `ghost`, `danger`, `danger-soft`), `Input` (password toggle + `warning` state), `Card` (`default`, `subtle`, `muted`, `elevated`), `Badge` (with optional status `dot`), `Modal`, `ConfirmDialog`, `Select` (searchable modal picker).
- **UI & Modals:** `PageHeader.tsx`, `SegmentedTabs.tsx`, `Skeleton.tsx` (`Skeleton`, `DashboardSkeleton`, `TableSkeleton`, `CardGridSkeleton`), `EmptyState.tsx` (variant-aware, mirrors web: `default`/`first-use`/`cleared`/`error`/`no-results` + `onRetry`/`secondaryAction`/`bare`; error variant sets `accessibilityRole="alert"` — never show empty copy after a failed fetch), `FoldToggle.tsx`, `DatePickerField.tsx` (pure-RN Monday-first IST calendar; `minDate`/`maxDate`/`clearable`/`statusForDate` day tinting; shared `buildMonthGrid`), `MonthPickerField.tsx` (month-picker mirrors web `MonthPicker.jsx`: trigger + modal year stepper and 3×4 month grid; value `'YYYY-MM'`; replaces year-locked month `Select` option lists), `MarkdownView.tsx`, `OfflineBanner.tsx`, `modals/ReportBugModal.tsx` (3 images, 5MB client check), `modals/EmailUpdateModal.tsx` (2-step self-service email OTP modal with IST timestamps and countdown), `modals/ForgotPasswordModal.tsx` (login forgot-password modal with `EMAIL_NOT_SET` warning), `Wordmark.tsx`.

**Empty/error-state convention (parity with web):** every list/fetch surface distinguishes four moments — first-use (onboarding CTA copy), all-consumed (`cleared` tone), fetch error (`error` variant + `onRetry`; catch sets a `*Error` state and toasts the server message), and no-results for search/filter (query-aware copy + a "Clear search & filters" action). Keep effect bodies free of synchronous `setState` (the `react-hooks/set-state-in-effect` rule errors): fetch inline inside the effect's async IIFE with an `active` guard, and reserve `loadX` callbacks for event handlers/pull-to-refresh. Detail screens that cannot render without data (e.g. `super-admin/schools/[id].tsx`) may keep the toast + `router.replace` redirect pattern instead of an inline error state.
- **Domain Widgets:**
  - `admin/FeeImportWizard.tsx` (4-step `feeImportWizardReducer` + `DocumentPicker` + `shareCsvText`; *gotcha: Step 2 `apis.users.list({ role: 'STUDENT' })` omits high `limit`*).
  - `fees/UpiPaymentModal.tsx` (`react-native-qrcode-svg`, `Linking.canOpenURL`/`openURL`, `ImagePicker`), `fees/PaymentVerification.tsx`.
  - `dashboard/`: `Charts.tsx` (`react-native-svg` interactive charts), `AdminDashboard.tsx`, `AccountsDashboard.tsx`, `GeneralDashboard.tsx`, `NoticeCards.tsx`, `FallbackDashboard.tsx`.
  - `reports/`: `ReportFilterBar.tsx`, `AttendanceReportTab.tsx`, `FeeReportTab.tsx` (passes `{ fromPaise: false, decimals: 2 }` to `formatINR`).
  - `super-admin/`: `SchoolBillingTab.tsx`, `SchoolSubscriptionTab.tsx`.

---

## 5. Expo Router Screen Tree (`mobile/app/` — 34 files)

- **Root & Public:**
  - `app/_layout.tsx`: Holds native splash screen until `isInitialized` and Google Fonts (`Montserrat_600SemiBold`, `Plus Jakarta Sans`, `Inter`, `JetBrains Mono`) load, calls `fetchProfile()`, syncs `ThemeProvider` color, captures `Linking.useURL()` into `pendingRedirect`.
  - `app/login.tsx`, `app/reset-password.tsx`, `app/verify-email.tsx`, `app/revoke-email-change.tsx` (public link-validation screens), `app/user-guide.tsx` (`AsyncStorage` `userGuideTheme` + ToC modal).
- **Protected Shell (`app/(app)/_layout.tsx`):** Redirects `!user` to `/login`; wraps `<Slot />` in `<AppShell>` + `<ErrorBoundary key={pathname}>`.
- **Core & Document Screens:**
  - `index.tsx` (redirects `SUPER_ADMIN` to `/super-admin`, renders `AccountsDashboard` / `AdminDashboard` / `GeneralDashboard` / `FallbackDashboard`), `academics.tsx`, `assignments.tsx` (`expo-document-picker` + `Linking.openURL`), `attendance.tsx` (`STUDENT` shows `"Student Attendance View Coming Soon"`; Android `BackHandler` unsaved-changes confirm; calendar holiday banner), `fees.tsx` (*gotcha: `outstandingInvoices` and invoice delete checks filter the loaded `feeHistory` page in memory; fetches `limit: 100` students*), `notifications.tsx`, `profile.tsx`, `reports.tsx` (inline `"Access Denied"` for non-`ADMIN`/`ACCOUNTS`), `timetable.tsx`, `[...rest].tsx`, `invoices/[invoiceId].tsx`, `payments/[paymentId].tsx` (`expo-print` + `expo-sharing`).
- **Admin (`app/(app)/admin/*`):** `academic-calendar.tsx` (List ⇄ Calendar `SegmentedTabs` toggle mirroring web: the Calendar view fetches the full unfiltered override set, renders a Monday-first month grid via shared `buildMonthGrid` with status-tinted days, reason labels, today ring, month nav + "This month", and tap-a-day → pre-filled add/edit modal; month filter uses `MonthPickerField` for any-year navigation), `import.tsx`, `settings.tsx`, `users/index.tsx`, `users/[id].tsx`.
  - *Gotcha:* There is **no** `admin/_layout.tsx` route guard; UI relies on `NavConfig.ts` drawer filtering and backend `403` enforcement.
- **Super Admin (`app/(app)/super-admin/*`):** `_layout.tsx` (enforces `user.role === 'SUPER_ADMIN'`), `index.tsx`, `billing.tsx`, `bugs.tsx`, `catalog.tsx`, `features.tsx`, `global-flags.tsx`, `managers.tsx`, `profile.tsx`, `plans/index.tsx`, `plans/[planId]/features.tsx`, `schools/index.tsx`, `schools/[id].tsx`.

---

## 6. Mobile Editing Rules & Gotchas

1. Put pure business logic, API endpoints, types, formatters, and raw tokens in `packages/shared/`, never duplicated in `mobile/`.
2. Remember React Native has no DOM/CSS cascade: never reference `window`/`document` outside `Platform.OS === 'web'` branches.
3. Run `npm --workspace=@schoolchakra/mobile run typecheck`, `lint`, and `test` (`tests/releaseConfig.test.ts`, `tests/tokensAndTheme.test.ts`) after edits.
