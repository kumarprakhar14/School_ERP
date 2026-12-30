# Frontend, Mobile, and Shared-Contract Audit

Use this reference for the React/Vite web PWA (`frontend/`), the Expo Android app (`mobile/`), and `@schoolchakra/shared` (`packages/shared/`). Baseline observations are from commit `0beff4e` (2026-12-28); confirm against current source and reproduce before reporting. Baseline line numbers drift — locate by symbol/string.

## Contents

1. [Surface map and baseline counts](#1-surface-map-and-baseline-counts)
2. [Web PWA: headers, service worker, and transport](#2-web-pwa-headers-service-worker-and-transport)
3. [Web XSS, link, and URL safety](#3-web-xss-link-and-url-safety)
4. [Web auth, storage, redirect, and prerender](#4-web-auth-storage-redirect-and-prerender)
5. [Web state and UI correctness](#5-web-state-and-ui-correctness)
6. [Web external assets and supply chain](#6-web-external-assets-and-supply-chain)
7. [Android build and manifest hardening](#7-android-build-and-manifest-hardening)
8. [Mobile transport, deep links, and external URLs](#8-mobile-transport-deep-links-and-external-urls)
9. [Mobile storage, offline, and client guards](#9-mobile-storage-offline-and-client-guards)
10. [Shared library contracts](#10-shared-library-contracts)
11. [Design-token parity](#11-design-token-parity)
12. [Playwright and mobile verification recipes](#12-playwright-and-mobile-verification-recipes)
13. [Maintenance](#13-maintenance)

## 1. Surface map and baseline counts

| Area | Baseline inventory (`0beff4e`) | Key entry files |
|---|---|---|
| Web pages/components | 45 pages, 28 components | `frontend/src/pages/`, `frontend/src/components/`, `frontend/src/App.jsx` |
| Web prerender | Static SSR for 6 public routes | `frontend/scripts/prerender.mjs`, `frontend/src/main.jsx`, `frontend/package.json` build script |
| Web hosting files | `_headers` (X-Robots only), `robots.txt`, `sitemap.xml`, manifest, `serviceWorker.js`; no `_redirects` or `404.html` | `frontend/public/` |
| Web tests | **0 test files, no test runner installed** | `frontend/package.json` |
| Mobile route files / screens / components | 37 route files = 34 screens + 3 layouts (`_layout.tsx` root, `(app)`, `super-admin`); 40 component files | `mobile/app/`, `mobile/src/components/` (recount with `scripts/static-inventory.mjs`; `docs/mobile/INVENTORY.md` counts may use a different definition) |
| Mobile tests | 2 files / 10 `it()`/`test()` cases (config + token assertions only) | `mobile/tests/releaseConfig.test.ts`, `tokensAndTheme.test.ts` |
| Shared source | 23 `.ts` source files under `packages/shared/src/` | `api/`, `store/`, `theme/`, `types/`, `formatters/`, `helpers/`, `routing/` |
| Shared tests | 11 files / 58 `it()`, mocked Axios | `packages/shared/tests/` |
| Design tokens | Canonical `packages/shared/src/theme/tokens.ts`; web mirror `frontend/src/styles/tokens.css` + `frontend/src/styles/pdfTokens.js`; mobile via `mobile/src/theme/ThemeProvider.tsx` | `computeSchoolThemeVars.ts` in shared |
| Legacy mirrors in web | `frontend/src/lib/api.js`, `frontend/src/store/authStore.js`, `frontend/src/lib/unwrapPaginated.js`, `frontend/src/lib/resolveNotificationRoute.js`, `frontend/src/styles/tokens.css`, `pdfTokens.js` | Drift against shared/backend is a recurring bug source |

Web is a standalone package (`frontend/package.json`, independent lockfile, deployed to Cloudflare Pages); `@schoolchakra/shared` is consumed only by `mobile/`. Never assume a shared change reaches web.

## 2. Web PWA: headers, service worker, and transport

### 2.1 `frontend/public/_headers`

At baseline `_headers` sets only `X-Robots-Tag: noindex, nofollow, noarchive` globally with exceptions for `/login`, `/user-guide*`, manifest/logo assets. **Security headers are absent.** Also check served headers on the live/staging deployment (Cloudflare Pages may add its own, but do not assume).

Verify presence and values of:

- `Content-Security-Policy` — must cover `default-src 'self'`, `script-src`, `style-src`, `img-src` (Cloudinary + data/blob if PDF/QR), `connect-src` (API base URL, `https://*.ingest.sentry.io` if any — check actual code for outbound fetches), `font-src` (Google Fonts if still used, self-hosted preferred), `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`. Test for breakage in Playwright (PDF generation, QR, prerendered login/user-guide, service worker).
- `Strict-Transport-Security` (at least `max-age=31536000; includeSubDomains`; preload optional) — Cloudflare Pages custom domain only.
- `X-Frame-Options: DENY` or CSP `frame-ancestors 'none'` (both preferred for legacy).
- `X-Content-Type-Options: nosniff`.
- `Referrer-Policy` — important because reset/verify/revoke tokens live in query strings. Use `no-referrer` or strict `strict-origin-when-cross-origin`/`same-origin`; strictly avoid leaking query strings cross-origin (most browsers strip path/query under `strict-origin-when-cross-origin`, but `no-referrer` on token pages is safer). Report combined risk with auth token endpoints.
- `Permissions-Policy` — `camera=(), microphone=(), geolocation=()` (or least required; web may use none).
- `Cross-Origin-Opener-Policy` / `Cross-Origin-Resource-Policy` / `X-XSS-Protection: 0` as hardening.
- Ensure `X-Robots-Tag` still protects private routes and `*.pages.dev` preview; verify `/login` indexing is intentional alongside security headers on that path.

Test on a local build served with a static server that emulates `_headers`, or after deploy on authorized staging; never deploy to production without approval. Use `curl -I` only against authorized URLs. Record header names/values (not secrets).

### 2.2 Service worker (`frontend/public/serviceWorker.js`)

- Inspect `notificationclick` handler (~lines 28-40): baseline navigates `clients.openWindow(targetUrl)`/`client.navigate(targetUrl)` after a substring check (`.includes(self.location.origin)`) without strict same-origin validation. Craft synthetic push payload `{ data: { url: 'https://evil.example/' + origin } }` via unit test/eval in Node or browser DevTools (local only) to prove bypass; expected `new URL(targetUrl, self.location.origin).origin === self.location.origin` (and reject `javascript:`/`data:`/protocol-relative).
- Check fetch handler: ensure it does not cache authenticated API JSON or cross-origin responses; verify cache name/versioning and cleanup on activate. Look for offline shell caching of hashed assets only.
- Check push payload handling: verify no `eval`, DOM injection, or unvalidated URL routing through `resolveNotificationRoute`.
- Verify registration scope/path (`frontend/src/lib/pushNotification.js` and wherever registered) and VAPID public key handling.

### 2.3 API transport and auth store

- `frontend/src/lib/api.js` base URL: at baseline `import.meta.env.MODE === 'production' ? import.meta.env.VITE_API_BASE_URL : 'http://localhost:5000/api'` (no fallback when the prod env var is missing); confirm the build fails or warns instead of emitting an empty `baseURL`, and no secrets in `VITE_*` (they are public).
- **Docs/history conflict (verify deployed artifact):** `frontend/AGENTS.md` documents production base `https://api.kumarprakhar.online/api`, while git commits `403aca1` ("production base url set to api.schoolchakra.com") and `39f84a4` (API_KEY typo fix) point at `api.schoolchakra.com`. Actual value is supplied by `VITE_API_BASE_URL` at build time — `frontend/.env` is tracked in git (never read/print its contents in an audit report; list the filename as a secret-exposure candidate only) and Cloudflare build env may override it. Verify via the deployed bundle or an authorized env-owner confirmation, not docs.
- `Authorization` bearer handling, `withCredentials` (should be false for token auth), refresh queue (`isRefreshing`/`failedQueue`) behavior on concurrent 401s, logout not cancelling in-flight refresh (see `auth-rbac-and-privacy.md` §3).
- `FORCE_LOGOUT_CODES` concurrent 401s spawning multiple blocking `window.alert()` dialogs — test with two simultaneous expired-token requests; expected single logout/redirect.
- `frontend/src/lib/sanitizeRedirect.js`: test external URLs (`https://evil.example`, `//evil.example`, `\\evil.example`, `/%2f%2fevil`, `javascript:alert(1)`), redirect to `/login` loop protection, encoded/whitespace variants. Use as reference expected behavior for mobile.
- Global `localStorage`/`sessionStorage` access must be wrapped in try/catch (privacy mode/quota). Test by denying storage in Playwright context.

## 3. Web XSS, link, and URL safety

| Check | Baseline observation | Verification |
|---|---|---|
| Raw href injection | `frontend/src/components/PaymentVerification.jsx` (~116, ~165) uses raw `href={p.screenshotUrl}` (admin view) while `Assignments.jsx` uses `getSafeHref` | Inject synthetic payment with `screenshotUrl` set to `javascript:alert(1)` in local DB (or component test) -> click link; expected blocked. Recommend shared `getSafeHref` (http/https only) |
| `window.open` tabnabbing | `frontend/src/components/PushNotification.jsx` (~84) `window.open(..., '_blank')` missing `'noopener,noreferrer'` | Inspect; click through/navigate notification target; new tab gets `window.opener` if missing. Report Low/Medium |
| Remote `<img src>` schemes | Logos/avatars/screenshots rendered from API values across `Navbar`, `Sidebar`, `Settings`, `Profile`, `AdminUserProfile`, `SuperAdminProfile`, `BugReports`, PDF documents, `UpiPaymentModal` | Test synthetic `data:`, `javascript:`, arbitrary remote URL in image/file fields; ensure only https (or allowlisted Cloudinary) accepted; server-side validation preferred |
| Markdown rendering | `react-markdown` in `UserGuide.jsx`; confirm `rehype-raw` absent and default `urlTransform` active; `parseToc` skips fenced code blocks | Guide docs come from bundled/public docs; test crafted markdown only if any remote/user content reaches it (e.g. notices? check) |
| JSON-LD/SEO | `frontend/src/seo/routeMeta.js` escapes `<` to `\u003c` | Inspect; else `</script>` breakout in prerendered HTML |
| Notice/assignment content | Rendered as text vs HTML (`dangerouslySetInnerHTML` search) | Grep for `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `document.write`; verify none process API data unsafely |
| PDF rendering | `@react-pdf/renderer` with image `src` from school logo | Validate URL scheme server-side and client-side |
| Open redirect | `sanitizeRedirect` use everywhere `navigate`/`location` takes query param (`redirect`, `next`, `returnTo`, login) | Test query values; check Login, ProtectedRoute, email link handlers |

## 4. Web auth, storage, redirect, and prerender

- **Token storage**: `localStorage` `token`/`refreshToken` readable by any XSS. Not automatically a finding by itself (Bearer SPA tradeoff) but combined with missing CSP, raw `href`, remote images, or third-party scripts it is a concrete risk chain. Check logout clears all keys; verify `sessionStorage.redirectAfterLogin` (pathname+search) is cleared after use and not trusted blindly.
- **SSR prerender hydration** (`frontend/scripts/prerender.mjs`, `frontend/src/main.jsx`): `hydrateRoot` only when `data-prerendered="true"` AND no token. Test logged-out hydration of the 6 public routes (including `/login`, `/user-guide*`) for console hydration mismatches; test logged-in load on same URLs (should client-render cleanly). Verify `typeof window !== 'undefined'` guards in browser-only code paths used during prerender. Build must pass including prerender.
- **Public docs**: `frontend/public/docs/super-admin.md` exists outside `GUIDE_IDS` — decide whether unreferenced or missing from guide; check no private content in public docs.
- **Role guards**: `ProtectedRoute.jsx` checks `user` and `allowedRoles` only — no feature flags. Confirm every admin/super-admin/accounts route has correct `allowedRoles`; confirm API enforces the same (client guard is UX only). Test direct URL entry as wrong role and as STAFF with disabled features.
- **Notification routing**: `frontend/src/lib/resolveNotificationRoute.js` reportedly ignores `userRole` and routes `bug` to `/notifications` instead of `/super-admin/bugs`; check parity with shared resolver used by mobile. `Navbar.jsx` reportedly has a duplicate `routeMapper`, fetches notifications only on mount, and unread count goes stale after marking read on `/notifications` page — functional QA.
- **API error handling**: `Fees.jsx`, `Settings.jsx`, reports race conditions — see §5.

## 5. Web state and UI correctness

Baseline candidate bug list; reproduce with Playwright or component tests and verify current HEAD:

1. **`Settings.jsx` blank overwrite on failed fetch**: initial GET fails (mock 500/offline); UI renders blank defaults; clicking Save sends blank strings -> overwrites school settings (including UPI ID/name). Test by intercepting initial school settings request in Playwright; verify Save is disabled or inputs wait for successful load. High functional/data-loss risk.
2. **`Fees.jsx` 20-request fan-out & swallowed errors**: selecting a class/section reportedly triggers ~20 parallel student history requests, stale closure values, swallowed errors, and amount input missing `min="0.01"` (zero/negative possible client side; backend should reject). Test select-class flow, count network requests, simulate one failing request, inspect UI/error.
3. **`Attendance.jsx`**: silent calendar fetch error fallback (proceeds as if working day), partial lock OR-aggregation bug; test calendar API failure -> must not allow mark/lock; inspect lock state logic.
4. **Reports filter race**: rapid filter changes in `AttendanceReportTab`/`FeeReportTab`/`ReportFilterBar` can append stale page results (no `reqIdRef`/dedupe); initial blank tab flash. Test by delaying the first response and changing filter quickly; assert displayed data matches current filter.
5. **Modal state bugs**: `SchoolSubscriptionTab`/`SchoolBillingTab` stale modal state, missing `'FAILED'` simulate/cancel controls; inline non-portal modals lacking Escape dismissal; `EntityCombobox` lacking keyboard navigation. Functional/accessibility QA.
6. **`SchoolsManagement.jsx` silent admin skip**: creating school with `adminName` but blank `adminPassword` silently creates school without admin; also no confirmation/error. Test UI + API.
7. **UI contract bugs**: blank email/phone fields on 5 pages (see business reference table); `SuperAdminDashboard` plan name; `Login` missing `schoolId`; `BulkImport`/`FeeImportWizard` issues; `EmailUpdateModal` flow vs docs.
8. **Auth/logout race**: see `auth-rbac-and-privacy.md`.
9. **`PaymentVerification.jsx`** also check image URL validation and approve/reject error states.
10. **Accessibility/security basics**: `target="_blank"` without `rel="noopener noreferrer"` across app (grep), `autocomplete` on password fields, no secrets in console logs (grep `console.log`).

## 6. Web external assets and supply chain

- `frontend/src/styles/tokens.css` (~464) reportedly references `transparenttextures.com` background image -> third-party request leaks user IP/referrer (and under strict `img-src`/`style-src` CSP may break); self-host or remove. Flag Low/Medium privacy + availability.
- Google Fonts loaded without SRI (and Google Fonts often ignore SRI) -> third-party privacy/GDPR-style concern; prefer self-hosted fonts (mobile already bundles font packages). Check `index.html`, `tokens.css`, `prerender` output, CSP plan.
- `skills-lock.json` locks design skills (`impeccable`, `unslop`) — check origin integrity if CI consumes them; not runtime code.
- Outbound `fetch`/`axios` calls: grep for absolute URLs (`https://`) in `frontend/src`; all API calls should go through `api.js` base URL. Any analytics/error SDK not documented should be flagged.

## 7. Android build and manifest hardening

Targets: `mobile/app.json`, `mobile/eas.json`, `mobile/plugins/withUpiQueries.js`, built APK/AAB.

At baseline `mobile/app.json`: Expo `58.1.2`, version `1.2.0`, `versionCode: 3`, package `com.schoolchakra.app`, scheme `schoolchakra`, `enableMinifyInReleaseBuilds: true`, `enableShrinkResourcesInReleaseBuilds: true`, `RECORD_AUDIO` blocked (`android.blockedPermissions`), camera/mic disabled in `expo-image-picker` plugin config, minimal `<queries>` via `withUpiQueries`.

Verify:

1. **Blocked permissions**: `android.blockedPermissions` includes `android.permission.RECORD_AUDIO`; camera/microphone plugin options `false`. Inspect merged manifest in built APK/AAB (`aapt2 dump xmltree`/`apkanalyzer manifest print`) to confirm no `RECORD_AUDIO`, no `QUERY_ALL_PACKAGES`, no broad storage permissions beyond media pickers.
2. **Missing baseline hardening**: no `android.allowBackup: false`, no `usesCleartextTraffic: false` (`expo-build-properties`), no `FLAG_SECURE` on sensitive fee/profile screens. `allowBackup` default true allows adb backup of app data on older Android; SecureStore keys may be excluded but preferences/databases not. Verify merged manifest and report. Recommend `allowBackup: false`, `usesCleartextTraffic: false`, `FLAG_SECURE` via `expo-screen-capture` or native config if API keys/screens sensitive.
3. **`withUpiQueries.js` plugin**: confirm `<queries>` contains only UPI intent/view actions needed (`android.intent.action.VIEW`, `android.intent.category.BROWSABLE`, `scheme="upi"`), not `QUERY_ALL_PACKAGES`. Current test only substring-checks source text (`releaseConfig.test.ts`); execute the plugin against a minimal Expo config in Node/Vitest and assert generated `android.manifest.queries` output.
4. **EAS config** (`eas.json`): `appVersionSource: "local"`, profiles development/preview/internal/production? Verify production profile env does not leak dev URLs; check `.easignore` excludes `backend/`, `frontend/`, `docs/`, markdown, `.env*`, keystores; run `eas build:inspect` locally if CLI available (no cloud build without approval).
5. **Release binary inspection**: on a locally/preview built APK (authorized only): `apksigner verify`, `aapt2 dump badging`, search for `EXPO_PUBLIC_API_URL` string and confirm https production URL or absence, R8/minify mapping, exported activities (Expo Router scheme deep link activity), `networkSecurityConfig` (cleartext disabled), `debuggable=false`.
6. **Play Store hygiene**: `docs/mobile/PLAY_STORE_CHECKLIST.md` stale (`1.0.0`/`versionCode 1` vs `1.2.0`/`3`); verify Play App Signing/Play Integrity settings via owner (do not assume).

## 8. Mobile transport, deep links, and external URLs

### 8.1 Release API URL and cleartext HTTP (baseline high-severity candidate)

`mobile/src/lib/env.ts` `getApiBaseUrl()`: reads `EXPO_PUBLIC_API_URL`, strips trailing slashes; if unset in a release build (`!__DEV__`) it only `console.warn`s and still falls back to `http://10.0.2.2:5000/api` (Android) or `http://localhost:5000/api` (others).

Verify: inspect source at HEAD; unit-test by mocking `__DEV__=false` and unset env -> returns `http:`. Confirm `usesCleartextTraffic` unset in `app.json` (Android 9+ blocks cleartext by default, but Expo/dev-client or config may allow; check merged manifest `usesCleartextTraffic` flag — absence means platform default false for target API 28+, yet `http://10.0.2.2` release fallback still points to a non-TLS attacker-controllable or dead endpoint and fails closed at best). If any built release allows cleartext or ships dev API URL, escalate. Remediation: throw/fail fast if `!__DEV__` and URL missing or not `https://`; enforce in config at build.

### 8.2 Deep-link and redirect sanitization

- `mobile/app/_layout.tsx` (~66-75) and `mobile/app/login.tsx` (~52-57, 81-86): `Linking.useURL()` / `params.redirect` flow into `pendingRedirect`, then `router.replace(...)` without `sanitizeRedirect`. Expo Router `router.replace('https://evil.example')` / `router.replace('//evil.example')` / custom scheme could navigate unexpectedly. Test with deep links on Android emulator/local build or unit-test helper: `schoolchakra://login?redirect=//evil.example`, `?redirect=https://evil.example`, `?redirect=schoolchakra://...`, backslash, encoded strings. Expected: allow only in-app absolute paths starting with `/` and not `//` or `/\`, and never `/login` loop.
- `publicPaths` in `mobile/app/_layout.tsx` omits `/user-guide` — unauthenticated deep link to user guide may redirect to login; functional bug.
- `mobile/app/(app)/admin/` has **no `_layout.tsx`** (unlike `super-admin/_layout.tsx` which redirects non-`SUPER_ADMIN`). Verify a TEACHER/STUDENT/ACCOUNTS client can navigate directly to Admin screens; confirm each backend call is blocked by roleMiddleware (client guard is UX, backend must enforce every endpoint — check `admin` screens' API calls). Report as Medium functional/defense-in-depth (API-mitigated) and recommend adding layout guard.
- Notification deep links: `resolveNotificationRoute` in shared vs web mirror; test `bug`, school lifecycle, fee, attendance event payloads for each role; ensure unknown routes fall back safely.

### 8.3 Unvalidated `Linking.openURL` (baseline candidates)

- `mobile/app/(app)/assignments.tsx` (~142-149): opens assignment attachment URL from API without enforcing `http:`/`https:`. Test synthetic `javascript:`/`intent:`/`file:` URL in DB -> on device it may fail or launch external app; expected allow only `https:` (and optionally `http:` for local dev only, not release).
- `mobile/src/components/fees/PaymentVerification.tsx` (~180): opens `screenshotUrl` from API without scheme check.
- `mobile/src/components/fees/UpiPaymentModal.tsx` (~66-78): opens UPI intent URL without validating `upi://pay` prefix; test `upi://pay?...` legitimate vs `https://evil.example` returned from backend or injected state. Deep link params inside UPI URL (`pn`, `tr`, `am`, `cu`) come from invoice data; verify server-side encoding/validation of merchant name/trn to avoid intent injection.
- Verify server-side counterparts validate stored URLs on create/update (defense in depth), and use `getSafeHref` equivalent in shared.

## 9. Mobile storage, offline, and client guards

- **Tokens**: native uses `expo-secure-store` via `mobile/src/lib/tokenStorage.ts`; Expo Web falls back to `localStorage` — verify no tokens in AsyncStorage or logs. Check key names and that logout deletes access+refresh tokens and resets Zustand auth store + theme color.
- **AsyncStorage**: only `userGuideTheme` per baseline docs — verify grep; no cached student/finance data offline.
- **Network status**: `mobile/src/lib/networkStatus.ts` offline/reconnect handling; Axios retries must not replay non-idempotent payment/attendance mutations. Test airplane mode submit payment/attendance, reconnect; ensure no duplicate submission.
- **`tokenStorage.ts` accessToken caching in memory**: verify no token in crash logs or error reporting; app state background snapshot protection (`FLAG_SECURE` absent at baseline).
- **Shared auth store (`packages/shared/src/store/authStore.ts`)**: fire-and-forget logout; unguarded concurrent `onUnauthorized` in `api/client.ts` may fire multiple logout callbacks; `baseURL` trailing slash normalization (`${baseURL}/auth/refresh`) could produce `//auth/refresh` if base has trailing slash — test unit-level.
- **Mobile API parity**: screens calling endpoints not in shared wrappers or with wrong units (`FeeImportWizard.tsx` student list fetch missing high `limit` so only default page of students is searchable; `fees.tsx` delete warning checks only loaded `feeHistory` page, not all invoices/payments). Verify.

## 10. Shared library contracts

`packages/shared` is pure TypeScript ES2022 with **no DOM lib** (`tsconfig.json`), consumed by mobile (Hermes). Rules: no `window`, `document`, `localStorage`, or assumptions about full ICU `Intl`.

Audit checklist:

1. **Constrain/environment**: grep shared source for `window|document|localStorage|Intl\.` and confirm none (or guarded); `npm run shared:typecheck`/tests.
2. **API base & domain maps**: compare route paths in `packages/shared/src/api/domains/*.ts` against backend `routes/*.js` and `index.routes.js`. Baseline dead endpoints: `users.requestEmailOtp`/`verifyEmailOtp` (`authAndUsers.ts` ~165-171) call unmounted `/users/me/email/request-otp` & `/verify-otp`; `push.registerDeviceToken`/`unregisterDeviceToken` (`communicationAndPlatform.ts` ~130-140) call unmounted `/push/device-tokens` (BCR-001). Tests still cover them (`domainApis.test.ts` ~98-103). Report as dead-code/API9 inventory risk; fix tests to match live routes.
3. **Missing wrappers**: backend has `PUT /api/timetable/:id`, `POST /api/push/status`, `GET /api/dashboard/activities`, `GET /api/reports/attendance/comparative` (501) not wrapped in shared at baseline — verify whether mobile screens need them; drift list.
4. **Type drift**: `FeeImportStatus` includes `'CONFIRMED'` in shared vs backend `'READY_FOR_CONFIRMATION' | 'PROCESSING' | 'COMPLETED'` (verify exact names). Check `ImportJob` types, pagination `unwrapPaginated` assumptions, `DeliveryChannel`, notification types, roles, attendance statuses, fee units (paise vs INR in shared formatters).
5. **Formatters**: `formatters` for INR (paise -> currency display), dates (IST helpers without `Intl` drift). Test boundary values and locale independence.
6. **Auth store/client**: `onUnauthorized` single-flight; refresh rotation on mobile; token persistence via injected storage; logout clearing.
7. **Notification routing helper**: shared `resolveNotificationRoute` (mobile) vs web mirror; ensure same role-aware behavior.
8. **Tests**: 11 files / 58 tests mocked Axios; add contract tests that derive endpoints from shared and compare to a checked-in backend route manifest (see `tooling-and-ci-checks.md`).

## 11. Design-token parity

Functional/QA contract (also enforced by `AGENTS.md`): raw tokens in `packages/shared/src/theme/tokens.ts` must match `frontend/src/styles/tokens.css`, `frontend/src/styles/pdfTokens.js`, and mobile's theme consumption (`mobile/src/theme/ThemeProvider.tsx`, `mobile/src/theme/tokens.ts`, `mobile/tests/tokensAndTheme.test.ts`).

- Compare token names/values across canonical and mirrors (script or existing tests); school `themeColor` derived shades `--color-blue-50..950`: web uses CSS `color-mix(in srgb, ...)`, shared `computeSchoolThemeVars.ts` uses linear-sRGB JS. Verify they agree for synthetic school theme colors (e.g., `#2563eb`, `#000000`, `#ffffff`, low-contrast colors) and that contrast/readability is acceptable.
- Web must not introduce raw hex/arbitrary Tailwind values in components; add an advisory stylelint or Semgrep `pattern-regex` rule locally (not bundled in `assets/semgrep-schoolchakra.yml`) to flag `#rrggbb` and arbitrary `text-[...]`/`rounded-[...]` classes.
- Changing tokens updates `document.documentElement` `--app-theme-color`; on logout/login as different school, ensure theme resets (tenant residue test).

## 12. Playwright and mobile verification recipes

When authorized to add/run tests locally (no production traffic):

- **Playwright web** (introduce to `frontend/` under `frontend/tests/e2e/` or `frontend/e2e/`; project currently has no runner):
  - `webServer`: `npm run dev` (Vite) or preview of production build; API server local; seeded synthetic tenants (never run seed against non-disposable DB).
  - Test login for each role with synthetic credentials; save storage state per role.
  - Cross-tenant UI: login School A ADMIN, visit School B resource URLs directly (invoice/payment/user/assignment/class sections if UI routes use IDs) -> expect 403/404/empty state, no School B data in DOM/network.
  - `Settings` failed-fetch overwrite test; `PaymentVerification` malicious URL not clickable; `Fees` fan-out count; Reports race visual/correctness; Attendance calendar failure; notifications unread count; logout/login tenant switch residue (localStorage, theme).
  - Header assertions on preview deployment (authorized staging only) and prerender hydration console check.
- **Mobile**: unit tests via Vitest for `env.ts`, redirect sanitizer, URL validators, `withUpiQueries` plugin; Android emulator (API 30+/Android 11+) for deep link `adb shell am start -a android.intent.action.VIEW -d "schoolchakra://login?redirect=//evil.example"`, UPI intent (no real payment), offline/reconnect, SecureStore persistence across restart, screenshot blocking if added. Maestro/Detox optional; no component test harness exists at baseline, so add RNTL/Maestro only as project tooling allows.

## 13. Maintenance

Update when: `frontend/public/_headers`, `serviceWorker.js`, `vite.config.js`, `prerender.mjs`, `App.jsx` routes change; new web packages or third-party origins are added; `mobile/app.json`, `eas.json`, plugins, or deep link scheme change; Expo/RN upgrades alter manifest defaults; `packages/shared` adds/removes domains, types, or tokens; new mobile screens add `Linking.openURL` or redirects. Re-measure counts and update §1; when a baseline bug is fixed, note the fix/test in the registry rather than leaving stale warnings.
