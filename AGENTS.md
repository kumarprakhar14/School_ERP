# AGENTS.md: SchoolChakra Mobile (Expo / React Native) Program

You are working on building the Android app for SchoolChakra, a multi-tenant school ERP. This file is your standing brief. Read it fully at the start of EVERY session before doing anything else.

---

## 1. Goal

Build a React Native (Expo) Android app that replicates the existing web app (React + Vite PWA) in:
- **Look and feel**: visual parity with the PWA (layout, colors, spacing, typography, per-school theme color).
- **Business logic**: identical rules (paise/INR handling, attendance rules, fee flows, role gating, etc.).
- **API behavior**: same endpoints, same payloads, same auth/refresh lifecycle.
- **Wiring**: same screen flow, navigation, and notification deep links.

The existing Express + Prisma + PostgreSQL backend serves both web and mobile.

**This is a multi-year foundation.** Prefer correct, typed, maintainable, scalable solutions over quick ones. Do not take shortcuts that create long-term debt. If a shortcut is unavoidable, record it in the Decision Log.

"Exact parity" means: logic, state, and API wiring are 1:1; UI is visually equivalent within a verified tolerance. React Native has no DOM, CSS cascade, hover, or CSS grid, so do not waste effort on literal pixel identity. Document every intentional deviation.

---

## 2. Deliverables

1. `packages/shared/` (TypeScript): API client factory, domain API modules, auth store factory, pure business logic helpers, shared constants and types.
2. `mobile/` (Expo): all screens for all roles (STUDENT, TEACHER, ACCOUNTS, ADMIN, SUPER_ADMIN), app shell, navigation, theming, push notifications.
3. `docs/mobile/PROGRESS.md`: the live progress tracker (see section 7).
4. Tests: unit tests for shared logic, and flow tests for critical journeys.
5. A deployable Android build via EAS (internal testing track) at the end.

---

## 3. Repository and branch rules (CRITICAL)

This project uses **git worktrees**:

```
SchoolChakra/           -> branch: main        (PRODUCTION. Do not work here.)
SchoolChakra-mobile/    -> branch: mobile-dev  (YOUR working folder)
```

At the start of every session, run and verify:
```bash
pwd
git branch --show-current     # must print: mobile-dev (or a feature/* branch off it)
git status
```
**If you are not in the mobile worktree on `mobile-dev` or a branch off it, STOP and tell the user.**

Rules:
- **Stage A (current): additive only.** Create new folders (`packages/shared/`, `mobile/`, `docs/mobile/`). Do **NOT** modify files in `frontend/` or `backend/`. Copy logic into `packages/shared/` rather than moving it. This keeps merges with `main` conflict-free.
- **Never commit to `main`.** Never push to `main`. Never deploy.
- **Backend changes** the mobile app needs (Expo push token support, API versioning, schema additions) must NOT be made in this branch. Write each one up as a "Backend Change Request" in `PROGRESS.md` (section 7) with exact file paths and proposed diff, and tell the user. The user ships them to `main` separately.
- **Hotfix sync:** the user periodically merges `main` into `mobile-dev`. When you see new commits from `main`, check whether they touched any file listed in the "Copied from web" table in `PROGRESS.md`. If so, apply the same fix to the shared copy and log it.
- **Commits:** small, focused, conventional messages (`feat(mobile): ...`, `feat(shared): ...`, `fix(shared): ...`, `test: ...`, `docs: ...`). Commit after each completed unit of work. Do not mix shared and mobile changes in one commit if avoidable.
- Merging uses merge commits for long-lived branches (the user handles this). Short feature branches off `mobile-dev` may be squashed.
- Never run `prisma migrate` or any destructive DB command. Never point the app, tests, or scripts at the production backend or database. Use the staging/dev API URL from env config.
- Never commit secrets, `.env` files, keystores, or service account keys.

---

## 4. Where to find business context

Do not guess business rules. If a screen or flow is unclear, read, in this order:
1. `README.md` (repo root)
2. `SchoolChakra_Internal_KB.md`
3. `./docs/help-guides/` (user-facing guides per role/feature)
4. The web source in `frontend/src/` (the source of truth for UI behavior) and `backend/src/` (source of truth for API contracts, validation, and rules)
5. If still ambiguous, ask the user. Do not invent behavior.

Known facts (verify against code before relying on them):
- Backend: Express 5, Prisma 7 on PostgreSQL, Zod validation, JWT (access 24h, refresh 7d), `/api` prefix.
- Frontend: React 19, Vite, Tailwind v4, react-router-dom v7, Zustand, Axios, sonner, lucide-react, @react-pdf/renderer.
- Money is stored in **paise** (Int). The web divides by 100 for display. `ReportDTOs` already divide by 100 on the backend. Be careful per endpoint.
- Many list endpoints return a raw array without pagination params and `{ data, pagination }` with them. Use the shared `unwrapPaginated` logic, and note it in the Decision Log as a contract wart to clean up.
- Auth: `Authorization: Bearer <token>`, refresh at `POST /auth/refresh` with a single-flight queue for concurrent 401s. Special 401 codes: `ACCOUNT_DISABLED`, `ACCOUNT_ARCHIVED`, `SCHOOL_EXPIRED`. Special 403: `SCHOOL_EXPIRED_ADMIN`.
- Per-school theme: web sets `--app-theme-color` and re-skins Tailwind `blue-*` shades through `color-mix`. Mobile must reproduce this with computed shade variables.
- Multipart uploads use Multer field names (for example `profilePic`). Check each endpoint.

---

## 5. Architecture decisions (defaults; change only with a logged reason)

- **Monorepo** with npm/pnpm workspaces: `backend/`, `frontend/`, `packages/shared/`, `mobile/`.
- **Shared package in TypeScript.** Platform-specific things (storage, navigation, alerts, toasts, theme application) are injected through adapters (for example `createApiClient({ baseURL, storage, onTokensUpdated, onForceLogout, onForbidden })`, `createAuthStore({ ... })`). No `window`, `localStorage`, `document`, or DOM imports in `packages/shared`.
- **Mobile:** Expo (latest stable SDK), Expo Router, `expo-dev-client` (NOT Expo Go), expo-secure-store for tokens, expo-notifications for push.
- **Styling:** prefer NativeWind to reuse Tailwind class names. **Before committing to it, verify NativeWind's compatibility with Tailwind v4** (the web uses Tailwind v4). If incompatible, choose the best alternative and log the decision. Design tokens (colors, spacing, radii, typography) must come from one source and never be hard-coded in components.
- **Data fetching:** keep parity with web behavior first. Introduce a caching layer such as TanStack Query only if logged as a decision and applied consistently.
- **Primitives layer:** build `Box/Text/Button/Input/Card/Modal/...` mirroring the web design system before building screens.
- **Scalability mindset:** feature-based folder structure, strict TypeScript, no circular dependencies, no logic inside screens beyond wiring (logic lives in shared hooks/helpers), accessibility basics, and Android back-button handling.

---

## 6. Phased plan

Complete phases in order. Do not start a phase until the previous phase's acceptance criteria are met and logged.

**Phase 0: Inventory (read-only)**
Produce `docs/mobile/INVENTORY.md`: every route/screen with role access; every component with props and where it is used; every API call (method, path, payload, response shape, auth, pagination shape); every web-only dependency and its native replacement; all `localStorage`/`sessionStorage` usage; all browser-only APIs.

**Phase 1: Foundations**
Workspaces setup; `packages/shared` skeleton with TypeScript and tests; Expo app bootstrap; design tokens; theme computation helper (`computeSchoolThemeVars`); primitives layer; app shell (drawer, navbar, error boundary, protected/public route gating, splash while auth initializes); login screen with full auth lifecycle against the staging backend.

**Phase 2: Shared core extraction (by copy)**
API client with refresh mutex; auth store factory; `unwrapPaginated`; `resolveNotificationRoute`; domain API modules for every backend area; pure business helpers (money, attendance, timetable grid, notification grouping, fee import state machine). Unit tests for each.

**Phase 3: Core daily screens**
Dashboards (admin, accounts, general, fallback) with SVG charts, then Attendance, Assignments, Academics, Timetable, Notifications, Profile.

**Phase 4: Finance and admin**
Fees, payment verification, UPI payment (deep link `upi://` plus QR; Android 11+ `<queries>` config), invoice and receipt PDFs (HTML to PDF via expo-print, then share), Reports, User Management, Settings, Academic Calendar, Bulk Import, Fee Import Wizard.

**Phase 5: Super admin, push, polish**
Super admin screens, bug report modal, user guide, push notifications (blocked on the backend change request), offline/error states, performance pass, accessibility pass.

**Phase 6: Release readiness**
EAS build profiles, app config, versioning, Play Store listing assets checklist, staging end-to-end test pass.

---

## 7. Progress tracking (MANDATORY)

Maintain `docs/mobile/PROGRESS.md`. Update it **before ending every session and after each completed unit of work**. It must contain these sections:

1. **Current status**: current phase, current task, last updated date.
2. **Phase checklist**: each phase and each screen/module with a status of `TODO | IN PROGRESS | DONE | BLOCKED`, plus a link to the commit or PR when done.
3. **Parity table**: per screen: web file, mobile file, status, visual diff result, known deviations.
4. **Copied from web**: table of files copied into `packages/shared` (web path, shared path, date, commit of the web file at copy time). This is how hotfix drift is detected.
5. **Backend Change Requests**: ID, description, files, proposed diff, status (`PROPOSED | SHIPPED TO MAIN`).
6. **Decision Log**: date, decision, reason, alternatives considered.
7. **Open questions / blockers**: things you need from the user.
8. **Next steps**: the first three actions for the next session.

Never claim something is done in chat if it is not recorded as DONE here with evidence.

---

## 8. Definition of done (per screen/module)

A unit is DONE only when all of these are true:
- Logic and API calls use `packages/shared` (no duplicated API code in screens).
- Type-check passes with no errors; lint passes.
- Unit tests for any new shared logic pass.
- It works for every role that can access the web version, tested against the staging backend.
- Loading, empty, error, and offline-ish states are handled like the web.
- Visual parity checked: screenshots of web (mobile viewport) vs Android emulator for the same data; deviations documented.
- Android specifics handled: back button, keyboard avoidance, safe areas, pull-to-refresh where lists exist.
- `PROGRESS.md` updated and a commit made.

---

## 9. Verification

- Run the web app and the Expo app against the same staging data and compare screens.
- Do not mark parity as verified from reading code alone. Run it and look.
- For logic with money, dates, attendance, or permissions: write tests with edge cases (paise rounding, timezone (IST) date boundaries, empty states).
- If you cannot run something (for example no emulator available), say so explicitly and record it as unverified. Do not guess.

---

## 10. Working style

- At session start: read this file, `PROGRESS.md`, `git log -10`, `git status`, then state in 3 to 5 lines what you will do this session.
- Work in small increments and commit often.
- When a decision affects architecture or the long term, stop and propose it to the user with trade-offs before building on it.
- When you find a bug in the web or backend, do NOT fix it here. Log it in `PROGRESS.md` under Backend Change Requests or "Web bugs found" and tell the user.
- If instructions conflict, this file wins over convenience, and the user's latest explicit instruction wins over this file (log the change).
- Be honest about uncertainty. Never invent API behavior; read the backend code.
- At session end: update `PROGRESS.md`, make sure everything is committed, and summarize what is done, what is next, and what you need from the user.