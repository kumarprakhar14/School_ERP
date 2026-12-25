# SchoolChakra Platform

A multi-tenant SaaS School ERP monorepo comprising a **Node.js / Express / Prisma** backend API, a **React 19 / Vite / Tailwind CSS v4** web application (with static SEO prerendering and Web Push), an **Expo / React Native** Android mobile app, and a **TypeScript** shared core library.

---

## Architecture & Workspace Layout

```text
SchoolChakra/
├── backend/            # Standalone ESM Express 5 + Prisma 7 + PostgreSQL API
├── frontend/           # Standalone React 19 + Vite 8 + Tailwind v4 PWA
├── mobile/             # Expo SDK 58 + Expo Router + React Native Android app (@schoolchakra/mobile)
├── packages/
│   └── shared/         # Pure TypeScript types, API client/domains, store, tokens & helpers (@schoolchakra/shared)
└── docs/
    ├── ARCHITECTURE_HLD.md   # High-Level System Design
    ├── ARCHITECTURE_LLD.md   # Detailed Low-Level Design
    └── help-guides/          # Role-based User Guides
```

- **Backend:** Express `5.2.1`, Prisma `7.8.0` (`@prisma/adapter-pg` + `pg`), PostgreSQL, Zod `4.4.3`, `bcryptjs`, `jsonwebtoken`, Multer + Cloudinary, ExcelJS, `web-push`, `cron`, `express-rate-limit`, and an optional n8n + Gemini production incident-analysis workflow (`backend/src/workflows/Error_Reporting_System.json`).
- **Web Frontend:** React `19.2.6`, Vite `8.0.12`, React Router `7.15.1`, Zustand `5.0.13`, Axios `1.16.1`, Tailwind CSS `4.3.0`, `@react-pdf/renderer`, `qrcode`, `sonner`, `react-markdown`, plus post-build static SSR prerendering (`frontend/scripts/prerender.mjs`) for `/login` and `/user-guide*`.
- **Mobile (Android):** Expo `58.1.2`, Expo Router `58.0.35`, React Native `0.88.2`, `expo-secure-store`, `expo-print`, `expo-sharing`, `expo-file-system`, `expo-image-picker`, `expo-document-picker`, `react-native-qrcode-svg`, `react-native-svg`, and a custom Android manifest plugin (`mobile/plugins/withUpiQueries.js`) for UPI intent launching.
- **Shared Core (`packages/shared`):** Source-level TypeScript (`ES2022`, DOM-free) consumed by `mobile/`, with a unified design token source (`packages/shared/src/theme/tokens.ts`) mirrored to CSS custom properties (`frontend/src/styles/tokens.css`).

---

## Core Capabilities by Role

### Super Admin (Platform Owner)
- **Multi-Tenant School Lifecycle:** Onboard schools (with optional primary Admin & default subscription plan), edit settings/validity, and disable, enable, archive, restore, or cascade-delete schools.
- **SaaS Plans, Feature Gating & Diagnostics:** Manage canonical features (`students`, `teachers`, `notices` core + 7 gated modules), subscription plans & pricing tiers (`MONTHLY`, `QUARTERLY`, `YEARLY`, `ONCE`), plan feature limits, per-school overrides, global kill-switches, and real-time feature evaluation diagnostics.
- **Billing, Governance & Triage:** Manage billing orders & test simulations (non-production), Super Admin primary status transfer, and platform-wide bug reports with Cloudinary screenshot attachments.

### School Admin
- **Setup & Settings:** Onboarding checklist on new schools, custom school theme color (propagating dynamically across web CSS `--color-blue-50..950` and mobile `ThemeProvider`), logo upload, and UPI merchant configuration.
- **Users & Bulk Imports:** Create/manage `ADMIN`, `TEACHER`, `STUDENT`, and `ACCOUNTS` accounts with atomic ERP ID & quota locks; bulk import students, teachers, and multi-stage reconciled fee records via CSV/XLSX with downloadable formula-safe error reports.
- **Academics & Calendar:** Classes, sections, subjects, periods, conflict-checked timetable builder, and UTC academic calendar overrides (`WORKING`, `HOLIDAY`, `VACATION`).
- **Operations & Insights:** Attendance tracking, role-targeted announcements, fee invoices/payments/UPI verification, global search, and Attendance & Fee insight reports.

### Teacher, Accounts & Student
- **Teacher:** Section-filtered daily attendance (`Save Temp` -> `Lock` -> `Unlock` -> `Final Save`, guarded against non-working calendar days and auto-finalized after 48h via cron), assignments & submission review, timetable, and targeted notices.
- **Accounts:** Dedicated accounts dashboard (`GET /dashboard/accounts`), student fee summary, invoice/payment CRUD, transaction history, A4 PDF/print invoices & receipts with verification QR codes, UPI payment proof approval/rejection, and fee collection/defaulter reports.
- **Student:** Enrolled subjects & teachers, personal timetable, assignment downloads & submissions, notices, fee history/invoices/receipts, and UPI QR / deep-link payment proof submission (UTR + screenshot).

---

## Documentation Index

| Document | Purpose |
|---|---|
| [ARCHITECTURE_HLD.md](./docs/ARCHITECTURE_HLD.md) | System topology, multi-tenancy, auth & feature-gate architecture, and end-to-end flows |
| [ARCHITECTURE_LLD.md](./docs/ARCHITECTURE_LLD.md) | Detailed module specs, middleware chains, SQL locks, state machines, tokens, and component/screen maps |
| [API_DOCS.md](./backend/API_DOCS.md) | REST API endpoint reference |
| [AGENTS.md](./AGENTS.md) | Root coding-agent guide & workspace index (plus package-level `AGENTS.md` in `backend/`, `frontend/`, `mobile/`, `packages/shared/`) |

---

## Getting Started

### Prerequisites
- Node.js (ESM-compatible LTS) & npm
- PostgreSQL database (`DATABASE_URL` and `DIRECT_URL`)
- Cloudinary account & Web Push VAPID keys

### 1. Backend (`backend/`)
```bash
cd backend
npm install
# Copy .env.example to .env and populate DATABASE_URL, DIRECT_URL, JWT_SECRET, JWT_REFRESH_SECRET, CLOUDINARY_*, VAPID_*
npx prisma migrate deploy   # or npx prisma db push for local dev
node prisma/seed.js         # or node prisma/seedDemoSchool.js for demo school 808
npm run dev                 # http://localhost:5000
```

### 2. Web Frontend (`frontend/`)
```bash
cd frontend
npm install
# Set VITE_VAPID_PUBLIC_KEY in frontend/.env if testing Web Push
npm run dev                 # http://localhost:5173
npm run build               # Vite production build + static prerender
```

### 3. Shared Package & Mobile App (Monorepo Root)
```bash
npm install                 # Installs workspaces: packages/* and mobile
npm run typecheck           # Typecheck @schoolchakra/shared and @schoolchakra/mobile
npm test                    # Run Vitest suites in shared and mobile
npm run mobile:start        # Start Expo dev server (Android emulator defaults to http://10.0.2.2:5000/api)
```
