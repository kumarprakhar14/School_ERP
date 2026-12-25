# SchoolChakra — Root Agent Guide (`AGENTS.md`)

> **Mandatory Standing Brief:** Read this root file and the relevant package-level `AGENTS.md` before modifying any code in that directory.

---

## 1. What Is SchoolChakra? (Business & Product Context)

**SchoolChakra** is a multi-tenant SaaS School ERP platform serving schools across five distinct user roles:

| Role | Scope | Core Responsibilities |
|---|---|---|
| `SUPER_ADMIN` | Platform-wide (`schoolId = null`) | Onboards and manages tenant schools, lifecycle (`disable`/`enable`/`archive`/`restore`/`delete`), subscription plans & pricing tiers, canonical feature registry, plan-feature limits, global feature kill-switches, per-school overrides, feature diagnostics, SaaS billing orders, bug triage, and Super Admin primary-status governance. |
| `ADMIN` | Single tenant school | Manages school branding/UPI settings, primary-admin governance, users (`ADMIN`, `TEACHER`, `STUDENT`, `ACCOUNTS`), classes & sections, bulk CSV/XLSX imports (students, teachers, multi-stage fees), academic calendar overrides, timetable builder, attendance, assignments, fee invoices/payments/UPI verification, notices, and attendance/fee reports. |
| `TEACHER` | Assigned sections in school | Marks/locks/unlocks/saves daily attendance (blocked on non-working calendar days), creates assignments & inspects submissions, posts role-targeted notices, and views personal timetable & assigned sections. |
| `ACCOUNTS` | Financial ops in school | Manages fee summaries, invoices, manual payments, UPI payment verification, transaction history, printable/PDF invoices & receipts, and fee insights/defaulters reports. |
| `STUDENT` | Self-scoped in school | Views enrolled subjects/teachers, timetable, notices, assignments (uploads submissions), fee summary/invoices/receipts, and submits UPI payment proofs (UTR + screenshot). |

---

## 2. Monorepo Structure & Workspace Topology

```text
SchoolChakra/
├── package.json              # npm workspaces: ["packages/*", "mobile"] ONLY
├── .gitignore                # Ignores .env*, keystores, build outputs, node_modules
├── .easignore                # Excludes frontend/, backend/, docs/, *.md from EAS builds
├── AGENTS.md                 # You are here (root index & global agent rules)
├── README.md                 # Repository overview & quickstart
├── backend/                  # Standalone Node ESM + Express 5 + Prisma 7 + PostgreSQL API
│   └── AGENTS.md             # Complete backend architecture, routes, gates, DB & invariants
├── frontend/                 # Standalone React 19 + Vite 8 + Tailwind v4 PWA + Prerendered SEO
│   └── AGENTS.md             # Complete webapp routing, store, API, tokens, components & pages
├── mobile/                   # Expo SDK 58 + Expo Router + React Native Android App (@schoolchakra/mobile)
│   └── AGENTS.md             # Complete mobile config, SecureStore, offline, components & screens
├── packages/
│   └── shared/               # Source-level TypeScript shared library (@schoolchakra/shared)
│       └── AGENTS.md         # Shared types, API client/domains, store, tokens, formatters & helpers
└── docs/
    ├── ARCHITECTURE_HLD.md   # System High-Level Design (topology, trust boundaries, data flows)
    ├── ARCHITECTURE_LLD.md   # Detailed Low-Level Design (middleware, SQL locks, state machines, UI)
    ├── help-guides/          # Role user guides
    └── mobile/               # Mobile program inventory & checklists
```

### Critical Workspace Boundary Rules
1. **`frontend/` and `backend/` are NOT npm workspaces** in root `package.json`. They maintain independent `package.json` and `package-lock.json` files and are deployed independently (Cloudflare Pages for `frontend/`, Node host for `backend/`).
2. **`mobile/` is the ONLY consumer of `@schoolchakra/shared`** (`packages/shared/src/index.ts`). **`frontend/` has zero runtime imports from `@schoolchakra/shared`**; do not import `../packages/shared/...` from `frontend/src/` without updating `frontend` build/deployment root expectations.
3. **`packages/shared/` has NO DOM `lib`** in `tsconfig.json` (`lib: ["ES2022"]`). Never use `window`, `document`, `localStorage`, or `Intl` ICU assumptions that break Hermes/React Native.

---

## 3. Agent Documentation Index

| Scope | Read This Before Editing |
|---|---|
| Monorepo root, shared contracts, cross-cutting architecture | `./AGENTS.md`, `./docs/ARCHITECTURE_HLD.md`, `./docs/ARCHITECTURE_LLD.md` |
| Backend API, Prisma, Auth, Feature Gating, Cron, Error Reporting | `./backend/AGENTS.md` |
| Webapp (`React`, `Vite`, `Tailwind v4`, `Prerender`, `PDF`, `CSS Tokens`) | `./frontend/AGENTS.md` |
| Android / Expo Mobile (`Expo Router`, `SecureStore`, `UPI`, `Print/Share`) | `./mobile/AGENTS.md` |
| Shared TS Library (`@schoolchakra/shared`) | `./packages/shared/AGENTS.md` |

---

## 4. Non-Negotiable Principles & Agent Rules

### A. Design Tokens & Visual Consistency (STRICT)
1. **Everything comes from design tokens — never invent magic values while writing code:**
   - **Web (`frontend/`):** All colors, font families, font sizes, font weights, line heights, letter spacings, margins, paddings, gaps, border radii, shadows, layout sizes, and gradients **must** come from CSS variables defined in `frontend/src/styles/tokens.css` (exposed via `@theme static` and `:root`) or the non-CSS PDF mirror `frontend/src/styles/pdfTokens.js` (for `@react-pdf/renderer`).
   - **Mobile (`mobile/`):** All colors, spacing, radii, and typography **must** come from `useTheme()` (`mobile/src/theme/ThemeProvider.tsx`), which is backed by `packages/shared/src/theme/tokens.ts` and `mobile/src/theme/tokens.ts`.
   - **Shared parity (`packages/shared/`):** Canonical raw token values live in `packages/shared/src/theme/tokens.ts`. Whenever a token is added or changed, update `packages/shared/src/theme/tokens.ts`, `frontend/src/styles/tokens.css` (and `frontend/src/styles/pdfTokens.js` if applicable), and keep `mobile/tests/tokensAndTheme.test.ts` passing.
2. **Never introduce** new raw hex literals (like `#3b82f6`), arbitrary pixel/rem font classes (like `text-[10px]`), arbitrary shadows (like `shadow-[0_8px_30px_...]`), or arbitrary radii (like `rounded-[22px]`) in component or page code. Reuse or extend the semantic token system first.
3. **Preserve dynamic per-school theming:** `--app-theme-color` drives `--color-blue-50..950` on web and `computeSchoolThemeVars` on mobile. Never hardcode blue hexes where school primary branding (`blue-*` / `--color-primary`) is intended.

### B. Multi-Tenancy, Security & Financial Integrity (STRICT)
1. **Tenant isolation:** Never trust client-supplied `schoolId` for non-`SUPER_ADMIN` roles. Always derive tenant scope from `req.user.schoolId` (loaded from DB by `authMiddleware`). Never add header impersonation.
2. **Money in integer paise:** Backend stores and calculates all fee invoice/payment amounts in **integer paise** (`Math.round(rupees * 100)`). Report DTOs (`ReportDTOs.js`) convert paise to INR (`/ 100`) before returning — never double-divide report amounts on clients.
3. **Date semantics:** Attendance and Academic Calendar use strict UTC `YYYY-MM-DD` midnight boundaries on the backend; IST (`UTC+05:30`) helpers in `@schoolchakra/shared` format display dates without `Intl` drift.
4. **Row-level & advisory locks:** Never mutate `FeeInvoice`/`Payment` totals without `lockInvoiceForUpdate` inside `$transaction`, and never create `STUDENT`/`TEACHER` accounts or `erpId`s without `assertUserQuotaInTx` / `acquireErpLock`.

### C. Git, Database, & Execution Discipline (STRICT)
1. **Session start branch & pull check:** Before starting work in any session, verify the current branch (`git branch --show-current` / `git status -sb`) and run `git pull` to sync with the remote tracking branch (stop and inform the user if there are local conflicts or unexpected divergence before making edits).
2. **Never `git commit`, `git push`, `git reset --hard`, or deploy** without explicit user approval in the current session.
3. **Pre-commit / pre-push safety & sync audit:** Whenever explicitly asked to commit or push, first run `git status`, `git diff`, `git log -n 5`, and remote sync checks (`git fetch` + `git status -sb` / ahead-behind check) before staging or pushing. Verify that:
   - The local branch is in sync with the remote (no unpulled commits, unexpected divergence, or unintentional merge conflicts).
   - There are no unrelated changes, sensitive untracked files (`.env*`, credentials, keystores), or leftover unstaged changes that could pose a security risk or contaminate the commit.
4. **PR description on non-`main` branch pushes:** Every time you push commits to a remote branch other than `main`, provide the user with a ready-to-paste PR description using the standard format (`Title`, `Summary`, `Changes Included`, `Verification`, and `Follow-Up` if applicable), listing only verified files and directly observed check results.
5. **Never run destructive database commands** (`prisma migrate reset`, `prisma db push --force-reset`, `seed.js` against non-local DBs) or point local dev/tests at production URLs/databases.
6. **Verify against source files directly:** Never invent routes, field names, or existing behavior from memory or README summaries; read the target implementation file before editing.
7. **Keep `AGENTS.md` and `README.md` current:** If you add/remove routes, middlewares, shared helpers, pages, screens, or design tokens, update the corresponding `AGENTS.md` in the same task.
