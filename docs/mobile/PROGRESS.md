# SchoolChakra Mobile — Progress Tracker

---

## 1. Current Status

- **Current Phase:** Phase 1 — Foundations (Completed; awaiting user review + staging credentials before Phase 2)
- **Current Task:** Completed workspace setup, `@schoolchakra/shared` skeleton & tests, Expo SDK 58 bootstrap, design tokens, `ThemeProvider`, UI primitives, App Shell, and `/login` flow with Chrome Expo Web UI + contract-mock verification.
- **Last Updated:** 2026-12-10
- **Working Branch:** `mobile-dev` (worktree `SchoolChakra-mobile/`, synced to commit `4693f35`)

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
| `createApiClient` with single-flight refresh mutex | TODO | — |
| `createAuthStore` factory | TODO | — |
| `unwrapPaginated` & `resolveNotificationRoute` + tests | TODO | — |
| Domain API modules (auth, dashboard, notices, attendance, academics, timetable, assignments, fees, reports, users, schools, calendar, bugs, search, notifications) | TODO | — |
| Pure business helpers (money/paise, attendance state/stats, timetable grid, notification grouping, fee import state machine) + unit tests | TODO | — |

### Phase 3: Core Daily Screens
| Item | Status | Notes / Commit |
|---|---|---|
| Dashboards (`AdminDashboard`, `AccountsDashboard`, `GeneralDashboard`, `FallbackDashboard` + SVG charts) | TODO | — |
| Attendance (`/attendance`) | TODO | — |
| Assignments (`/assignments`) | TODO | — |
| Academics (`/academics`) | TODO | — |
| Timetable (`/timetable`) | TODO | — |
| Notifications (`/notifications`) | TODO | — |
| Profile (`/profile`) | TODO | — |

### Phase 4: Finance & Admin
| Item | Status | Notes / Commit |
|---|---|---|
| Fees (`/fees`) | TODO | — |
| UPI Payment Modal (`upi://` deep link + QR + `<queries>` Android config) | TODO | — |
| Payment Verification (`PaymentVerification`) | TODO | — |
| Invoice & Payment Receipt PDFs (`expo-print` + `expo-sharing`) | TODO | — |
| Reports & Insights (`/reports`) | TODO | — |
| User Management (`/admin/users`, `/admin/users/:id`) | TODO | — |
| School Settings (`/admin/settings`) | TODO | — |
| Academic Calendar (`/admin/academic-calendar`) | TODO | — |
| Bulk Import & Fee Import Wizard (`/admin/import`) | TODO | — |

### Phase 5: Super Admin, Push, Polish
| Item | Status | Notes / Commit |
|---|---|---|
| Super Admin screens (12 screens under `/super-admin/*`) | TODO | — |
| Bug Report Modal (`ReportBugModal`) | TODO | — |
| User Guide (`/user-guide`) | TODO | — |
| Push Notifications (`expo-notifications`) | BLOCKED | Blocked on BCR-001 (Backend Expo Push Token support) |
| Offline / error states, performance pass, accessibility pass | TODO | — |

### Phase 6: Release Readiness
| Item | Status | Notes / Commit |
|---|---|---|
| EAS build profiles (`eas.json`) & app config/versioning | TODO | — |
| Play Store listing assets checklist | TODO | — |
| Staging end-to-end test pass & internal testing build | TODO | — |

---

## 3. Parity Table

| Screen | Web File | Mobile File | Status | Visual Diff Result | Known Deviations |
|---|---|---|---|---|---|
| Login | `frontend/src/pages/Login.jsx` | `mobile/app/login.tsx` | DONE (Expo Web verified; Android/staging unverified) | Chrome `390x844` parity verified (logo, Wordmark, dismissible banner, error box, gradient Sign in, User Guide CTA) | Native uses `expo-secure-store` + RN `KeyboardAvoidingView` + `pendingRedirect` deep-link capture; staging backend & Android device screenshot pending |
| Admin Dashboard | `frontend/src/pages/dashboard/AdminDashboard.jsx` | TBD | TODO | Not started | — |
| Accounts Dashboard | `frontend/src/pages/dashboard/AccountsDashboard.jsx` | TBD | TODO | Not started | — |
| General Dashboard | `frontend/src/pages/dashboard/GeneralDashboard.jsx` | TBD | TODO | Not started | — |
| Fallback Dashboard | `frontend/src/pages/dashboard/FallbackDashboard.jsx` | TBD | TODO | Not started | — |
| Attendance | `frontend/src/pages/Attendance.jsx` | TBD | TODO | Not started | — |
| Assignments | `frontend/src/pages/Assignments.jsx` | TBD | TODO | Not started | — |
| Academics | `frontend/src/pages/Academics.jsx` | TBD | TODO | Not started | — |
| Timetable | `frontend/src/pages/TimeTable.jsx` | TBD | TODO | Not started | — |
| Notifications | `frontend/src/pages/Notifications.jsx` | TBD | TODO | Not started | — |
| Profile | `frontend/src/pages/Profile.jsx` | TBD | TODO | Not started | — |
| Fees | `frontend/src/pages/Fees.jsx` | TBD | TODO | Not started | — |
| Invoice PDF | `frontend/src/pages/InvoicePage.jsx` | TBD | TODO | Not started | — |
| Payment Receipt PDF | `frontend/src/pages/PaymentReceiptPage.jsx` | TBD | TODO | Not started | — |
| Reports | `frontend/src/pages/reports/ReportsDashboard.jsx` | TBD | TODO | Not started | — |
| User Management | `frontend/src/pages/admin/UserManagement.jsx` | TBD | TODO | Not started | — |
| Admin User Profile | `frontend/src/pages/admin/AdminUserProfile.jsx` | TBD | TODO | Not started | — |
| School Settings | `frontend/src/pages/admin/Settings.jsx` | TBD | TODO | Not started | — |
| Academic Calendar | `frontend/src/pages/admin/AcademicCalendar.jsx` | TBD | TODO | Not started | — |
| Bulk Import & Fee Wizard | `frontend/src/pages/admin/BulkImport.jsx` | TBD | TODO | Not started | — |
| User Guide | `frontend/src/pages/UserGuide.jsx` | TBD | TODO | Not started | — |
| Super Admin Screens (12) | `frontend/src/pages/super-admin/*` | TBD | TODO | Not started | — |

---

## 4. Copied from Web

*(Populated starting in Phase 1/2 as files are copied into `packages/shared/`. Do NOT move files out of `frontend/` during Stage A.)*

| Web Path | Shared Path | Copy Date | Web File Commit | Notes |
|---|---|---|---|---|
| `frontend/src/index.css` (L5–17) | `packages/shared/src/theme/computeSchoolThemeVars.ts` | 2026-12-10 | `4693f35` | Exact sRGB `color-mix` shade math (`50..950`) ported to pure TS |
| `frontend/src/lib/resolveNotificationRoute.js` | `packages/shared/src/routing/resolveNotificationRoute.ts` | 2026-12-10 | `4693f35` | Typed 1:1 port |
| `frontend/src/lib/api.js` | `packages/shared/src/api/client.ts` | 2026-12-10 | `4693f35` | Factory with `TokenStorage` adapter + single-flight refresh mutex |
| `frontend/src/store/authStore.js` | `packages/shared/src/store/authStore.ts` | 2026-12-10 | `4693f35` | `zustand/vanilla` store factory + `pendingRedirect` deep-link capture |
| `frontend/src/components/layout/Navbar.jsx` (L10–26) | `packages/shared/src/formatters/date.ts` | 2026-12-10 | `4693f35` | Deterministic pure-JS `formatRelativeTime` (no `Intl.RelativeTimeFormat`) |

---

## 5. Backend Change Requests

| ID | Description | Target Files (`main`) | Proposed Diff / Contract | Status |
|---|---|---|---|---|
| **BCR-001** | **Expo Push Notification Token Support.** Currently `pushNotificationSchemas.js`, `pushNotificationController.js`, `notificationService.js`, and Prisma `PushSubscription` only support Web Push VAPID (`{ endpoint, keys: { p256dh, auth } }`). Mobile needs `expo-notifications` (`ExponentPushToken[...]`) registration and delivery via Expo Push API (`https://exp.host/--/api/v2/push/send` or `expo-server-sdk`), including `{ entityType, entityId }` in `data` payload for mobile deep linking. | `backend/prisma/schema.prisma`, `backend/src/validators/pushNotificationSchemas.js`, `backend/src/controllers/pushNotificationController.js`, `backend/src/services/notificationService.js` | Add `type` (`WEB` \| `EXPO`) + nullable `keys` or separate `ExpoPushToken` table (keyed by `token` unique, `userId`, `schoolId`, `platform`). Accept `POST /api/push/subscribe-expo` `{ token, platform: 'android' \| 'ios' }` and `POST /api/push/unsubscribe-expo` `{ token }`. Update `notificationService.js` `_sendToSubscriptions` / notify methods to fan out to Expo tokens too, cleaning `DeviceNotRegistered` receipts. | `PROPOSED` |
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

---

## 7. Open Questions / Blockers

1. **Workspace setup approval:** Confirm root npm workspaces scoped to `["packages/*", "mobile"]` in Stage A (leaving `frontend/` and `backend/` standalone).
2. **Staging API URL & test credentials:** What staging/dev backend base URL (`EXPO_PUBLIC_API_URL`) and test accounts (Admin, Teacher, Student, Accounts, Super Admin) should we use in Phase 1?
3. **Super Admin scope on mobile:** Confirm whether all 12 Super Admin screens are still required in Phase 5 (`AGENTS.md` §2 & §6 say yes, while `docs/help-guides/README.md` noted Super Admin was excluded from help videos).
4. **BCR-001 (Push Notifications):** Confirm whether we should keep `BCR-001` as a proposed backend PR for you to ship before Phase 5, and whether you prefer extending `PushSubscription` or a separate `ExpoPushToken` table.

---

## 8. Next Steps

1. Receive user review of Phase 1 implementation/screenshots plus answers to Open Questions §7 (staging `EXPO_PUBLIC_API_URL` + test accounts, Super Admin scope, BCR-001 table preference).
2. Smoke-test `/login` + school theme switching against the real staging backend URL (and an Android emulator / `expo-dev-client` device once available).
3. Begin **Phase 2: Shared Core Extraction (by copy)** — `unwrapPaginated`, remaining domain API modules, and pure business helpers (`money`, `attendance`, `timetable`, `notifications`, `feeImport`) with unit tests.
