# SchoolChakra — User Guide Coverage Audit

**Audit scope:** Every capability of the SchoolChakra application cross-referenced against the user-facing guides, to determine whether each capability is documented and whether the documentation is up to date.

**Audit date:** 25 Dec 2026  
**Repository:** `C:\Users\hp\Desktop\KP Programming\Web Projects\SchoolChakra`

---

## 1. Executive Summary

There are **two separate sets of documentation** in this repo, and they are **not in sync**:

| Guide set | Path | Status | Audience |
|---|---|---|---|
| **Source-of-truth role guides** | `docs/help-guides/{school-admin,teacher,student,accounts,shared}/*.md` | **Comprehensive & up to date** (source-code-verified; documents capabilities + known bugs/edge cases) | Internal / video production |
| **Live user-facing guides** | `frontend/public/docs/{admin,teacher,student,accounts,super-admin,home}.md` (served at `/user-guide`) | **Shorter, less detailed, partially outdated** | End users |

Key finding: **The live user guides that end users actually see (`/user-guide`) are NOT fully up to date.** They omit several real capabilities, under-describe settings fields, and lack permission-boundary and cross-cutting feature documentation that the source-of-truth guides contain.

The source-of-truth guides deliberately **exclude Super Admin** (per `docs/help-guides/README.md`), so there is **no comprehensive, up-to-date Super Admin user guide** anywhere — the only Super Admin content is the short `frontend/public/docs/super-admin.md`, which is missing Features, Catalog, and Global Flags entirely.

---

## 2. Application Capability Inventory + Guide Coverage

Below is every capability from the README "Implemented Features by Module" (the source of truth for what the app does), cross-referenced against both guide sets.

Legend:
- ✅ Documented & current
- ⚠️ Documented but incomplete / partially outdated
- ❌ Not documented in the live user guide
- 🔶 Documented only in the source-of-truth guide (not in live `/user-guide`)

---

### A. Super Admin / System (Platform-level)

| # | Capability | README detail | Live guide (`super-admin.md`) | Source guide (`help-guides`) | Coverage verdict |
|---|---|---|---|---|---|
| A1 | Multi-tenancy | Centralized panel to manage multiple schools, licenses, subscriptions | ✅ (Schools section) | Excluded from help-guides (out of scope) | ⚠️ Partial — live guide covers schools but not tenancy concept |
| A2 | School lifecycle management | Register, disable, enable, archive, restore, permanently delete schools | ✅ | Excluded | ✅ Covered in live guide |
| A3 | Dynamic theming | Custom brand colors per school, propagate across UI | ⚠️ (Theme color only) | Excluded | ⚠️ Partial |
| A4 | Administrator management | Multiple Super Admin accounts; transfer primary status | ✅ | Excluded | ✅ Covered in live guide |
| A5 | Subscription plan management | Tiered plans, monthly/annual pricing, assign/suspend/reactivate/cancel/extend | ✅ | Excluded | ✅ Covered in live guide |
| A6 | Feature flag system | Platform-level flags, assign to plans, per-school overrides, global broadcast, diagnostics endpoint | ❌ (Features/Global Flags entirely absent) | Excluded | ❌ **Not documented** |
| A7 | Billing & orders | Purchase orders, creation, cancellation, payment simulation | ✅ | Excluded | ✅ Covered in live guide |
| A8 | Bug reports | Platform-wide inbox, screenshots, status Open→In Progress→Closed | ✅ | Excluded | ✅ Covered in live guide |
| A9 | Global search | Search users, classes, notices, assignments within a school | ❌ | Excluded | ❌ **Not documented** |
| A10 | Background jobs | Cron jobs (e.g., auto-finalize locked attendance after 48h) | ❌ | Excluded | ❌ **Not documented** |
| A11 | API logging | `morgan` request tracking | ❌ | Excluded | ❌ **Not documented** |

**Super Admin verdict:** The live `super-admin.md` covers Schools, Administrators, Plans, Billing, and Bug Reports, but omits **Feature Flag System (A6), Global Search (A9), Background Jobs (A10), and API Logging (A11)**. It also omits the Diagnostics endpoint and the Subscription Catalog. There is no up-to-date comprehensive Super Admin guide.

---

### B. Admin Module (School Administrator)

| # | Capability | README detail | Live guide (`admin.md`) | Source guide (`help-guides/school-admin`) | Coverage verdict |
|---|---|---|---|---|---|
| B1 | Setup checklist | First-time onboarding checklist on dashboard | ⚠️ (mentioned only in intro) | ✅ Detailed (5 steps, auto-check logic) | ⚠️ Live guide under-describes |
| B2 | Operational dashboard | Stats, charts, financial snapshot, activity timeline | ✅ | ✅ Detailed | ✅ |
| B3 | Notice board & announcements | Multi-audience targeting, Edited flag, immediate publish | ✅ | ✅ Detailed | ✅ |
| B4 | User management | CRUD all roles, Cloudinary photo, contact details, ERP ID | ✅ | ✅ Detailed (+ edge cases) | ✅ |
| B5 | User status control | Disable/archive users | ✅ | ✅ | ✅ |
| B6 | Academic structure | Classes & sections, uniqueness constraints | ✅ | ✅ | ✅ |
| B7 | Timetable management | Subjects, periods, entries, double-booking prevention | ✅ | ✅ | ✅ |
| B8 | Data import | CSV bulk import, guided fee wizard, error reports | ✅ | ✅ Detailed (+ known bugs) | ✅ |
| B9 | Teacher section assignment UX | Checkbox multi-select grouped by class | ✅ | ✅ | ✅ |
| B10 | School settings | Name, theme color, logo URL, description | ⚠️ **Missing UPI Merchant Name & UPI ID** | ✅ Full (incl. UPI fields + known `contactInfo` gap) | ⚠️ **Live guide outdated** — Settings.jsx has UPI fields not in `admin.md` |
| B11 | Academic calendar | Holidays, vacations, working days, overlap detection, month filter | ✅ | ✅ | ✅ |
| B12 | Reports & insights | Attendance Insights, Fee Insights, date/class/section filters | ✅ | ✅ Detailed | ✅ |
| B13 | RBAC | Per-role routing & permissions | ❌ | ✅ Detailed permission table | ❌ Not in live guide |

**Admin verdict:** Live `admin.md` covers most workflows but is **outdated on School Settings** (omits UPI Merchant Name/UPI ID fields that exist in `Settings.jsx`) and does **not document RBAC/permission boundaries**. The source guide is current and even documents known bugs (e.g., `fetchData()` refresh bug, `contactInfo` not rendered).

---

### C. Teacher Module

| # | Capability | README detail | Live guide (`teacher.md`) | Source guide (`help-guides/teacher`) | Coverage verdict |
|---|---|---|---|---|---|
| C1 | Notice board | View active announcements | ✅ | ✅ | ✅ |
| C2 | Post announcements | Multi-audience targeting | ✅ | ✅ | ✅ |
| C3 | Smart filtering | Attendance/assignment dropdowns filter to assigned classes | ⚠️ (implied, not explicit) | ✅ Explicit | ⚠️ Partial in live guide |
| C4 | Robust attendance tracking | Mark daily, bulk actions, Temp→Lock→Final Save, unlock, beforeunload warning, 48h auto-finalization | ⚠️ (Save Temp/Lock/Unlock/Final Save covered; **48h auto-finalization missing**) | ✅ Detailed (incl. 48h cron & LAVE UI gap) | ⚠️ Live guide missing 48h auto-finalization |
| C5 | Timetable view | Personal weekly schedule | ✅ | ✅ | ✅ |
| C6 | Academics view | Read-only assigned classes/sections + counts | ✅ | ✅ | ✅ |
| C7 | Assignments | Create with file attachment, view/download submissions | ✅ | ✅ | ✅ |

**Teacher verdict:** Live `teacher.md` covers the core flows but omits the **48-hour auto-finalization of locked attendance** and doesn't explicitly call out **smart filtering**. Source guide is current.

---

### D. Student Module

| # | Capability | README detail | Live guide (`student.md`) | Source guide (`help-guides/student`) | Coverage verdict |
|---|---|---|---|---|---|
| D1 | Notice board | View active announcements | ✅ | ✅ | ✅ |
| D2 | Academics dashboard | Read-only subjects + teachers | ✅ | ✅ | ✅ |
| D3 | Timetable | Personal daily/weekly schedule | ✅ | ✅ | ✅ |
| D4 | Assignments | Download files, submit homework | ✅ | ✅ (download + submit) | ✅ |
| D5 | Fees | Invoice history, payment status | ✅ | ✅ | ✅ |

**Student verdict:** Live `student.md` covers all student capabilities reasonably well. Source guide adds edge cases (one-time submission, no re-upload, `Pay via UPI` flow details).

---

### E. Accounts Module

| # | Capability | README detail | Live guide (`accounts.md`) | Source guide (`help-guides/accounts`) | Coverage verdict |
|---|---|---|---|---|---|
| E1 | Notice board | View announcements | ✅ | ✅ | ✅ |
| E2 | Fee summary | Student fee status table | ✅ | ✅ | ✅ |
| E3 | Invoice generation | Per student per month/year, auto invoice number | ✅ | ✅ | ✅ |
| E4 | Payment recording | Mode, reference, remarks, auto status update | ✅ | ✅ | ✅ |
| E5 | Transaction history | Chronological log, filterable by student | ✅ | ✅ | ✅ |
| E6 | Invoice & receipt PDF | Logo, number, billing period, watermark, QR code | ✅ | ✅ | ✅ |
| E7 | UPI payment verification | Approve/reject UTR + screenshot | ✅ | ✅ | ✅ |
| E8 | "Added By" tracking | Staff who created transaction (Accounts-only visible) | ❌ | ⚠️ Documents the **gap** (backend stores it, UI doesn't render it) | ❌ Not in live guide |
| E9 | Fee reports | Collection summary, payment methods, defaulters | ✅ | ✅ | ✅ |

**Accounts verdict:** Live `accounts.md` covers the fee workflows but does not mention **"Added By" tracking** (which the source guide notes is tracked on the backend but not rendered in the UI/PDFs).

---

### F. Cross-cutting / Shared (all non-Super Admin roles)

| # | Capability | Live guide | Source guide (`help-guides/shared/common-ui-guide.md`) | Coverage verdict |
|---|---|---|---|---|
| F1 | Login & session entry | ❌ (home.md covers login basics) | ✅ Detailed (rate limiting, blocked states, redirect, theming) | ⚠️ Live home.md is basic |
| F2 | Application shell (Layout/Sidebar/Navbar) | ❌ | ✅ | ❌ Not in live guide |
| F3 | Global search | ❌ | ✅ Detailed (role-scoped, routeMapper, `#` no-op for non-admins) | ❌ **Not documented in any live guide** |
| F4 | Notification bell & center | ❌ | ✅ Detailed | ❌ Not in live guide |
| F5 | Browser push notifications | ❌ | ✅ Detailed (documents `/notifications/subscribe` vs `/api/push/subscribe` 404 bug) | ❌ **Not documented in any live guide** |
| F6 | Profile (`/profile`) | ❌ | ✅ Detailed (incl. upload field-name mismatch & Delete Account gap) | ❌ Not in live guide |
| F7 | Bug reporting | ❌ | ✅ Detailed | ❌ Not in live guide |
| F8 | Error handling, 404, token refresh, forced logout | ❌ | ✅ Detailed | ❌ Not in live guide |

**Cross-cutting verdict:** **Global Search, Browser Push Notifications, Profile details, Bug Reporting, and Error Handling are NOT documented in any live (`frontend/public/docs`) guide.** They exist only in the source-of-truth `common-ui-guide.md`. This means users opening `/user-guide` get no guidance on these frequently used features.

---

## 3. Freshness / Version Analysis

| Artifact | Path | Last commit touching it | Freshness signal |
|---|---|---|---|
| Live Admin guide | `frontend/public/docs/admin.md` | `fdf6416` / `d766915` ("update user guide...") | Older; missing UPI settings fields |
| Live Teacher guide | `frontend/public/docs/teacher.md` | `fdf6416` / `d766915` | Older; missing 48h auto-finalization |
| Live Student guide | `frontend/public/docs/student.md` | `fdf6416` / `d766915` | Reasonably current |
| Live Accounts guide | `frontend/public/docs/accounts.md` | `fdf6416` / `d766915` | Reasonable; missing "Added By" |
| Live Super Admin guide | `frontend/public/docs/super-admin.md` | `fdf6416` / `d766915` | Missing Features/Catalog/Global Flags |
| Live Home guide | `frontend/public/docs/home.md` | `fdf6416` / `d766915` | Basic overview only |
| Source Admin guide | `docs/help-guides/school-admin/user-guide.md` | `3ffa12d` | Current; source-code-verified |
| Source Teacher guide | `docs/help-guides/teacher/user-guide.md` | `3ffa12d` | Current |
| Source Student guide | `docs/help-guides/student/user-guide.md` | `3ffa12d` | Current |
| Source Accounts guide | `docs/help-guides/accounts/user-guide.md` | `3ffa12d` | Current |
| Source Common UI guide | `docs/help-guides/shared/common-ui-guide.md` | `3ffa12d` | Current |
| UI Screen Baseline | `docs/ui-screen-baseline.md` | Untracked (new) | Current baseline of ~105+ screens |
| Demo School Guide | `docs/demo-school-guide.md` | Untracked (new) | Current |
| Known Errors | `docs/known-errors.md` | Untracked (new) | Current |
| Backend API Reference | `backend/API_DOCS.md` | Last modified June 2026 (header says "Last Updated: June 2026") | Reference doc; separate from user guides |
| README feature list | `README.md` | Not in recent doc commits | Current capability source |

**How the live user guide loads:** `frontend/src/pages/UserGuide.jsx` line 36 fetches `/docs/${activeModule}.md` → serves `frontend/public/docs/*.md`. So what users see at `/user-guide` is exactly the shorter, partially outdated set.

---

## 4. Detailed Gap Summary

### 4.1 Live `/user-guide` (frontend/public/docs/) — what is MISSING or OUTDATED

1. **Super Admin** — Features, Catalog, Global Flags, Diagnostics, Background Jobs, API Logging, Global Search all absent. (`super-admin.md` is 110 lines and thin.)
2. **Admin — School Settings** — omits UPI Merchant Name and UPI ID fields that exist in `Settings.jsx` and are described in the source guide.
3. **Teacher** — omits 48-hour auto-finalization of locked attendance; doesn't explicitly state smart filtering.
4. **Accounts** — omits "Added By" tracking (tracked on backend, not rendered in UI — a documented gap in the source guide).
5. **All roles** — no documentation of Global Search, Browser Push Notifications (including the known 404 mismatch bug), Profile page details, Bug Reporting, or Error Handling/404/token-refresh behavior. These live only in `docs/help-guides/shared/common-ui-guide.md`.
6. **No permission-boundary tables** in any live guide (the source guides include detailed `roleMiddleware` enforcement tables per role).

### 4.2 Source-of-truth guides (`docs/help-guides/`) — strengths

- Document capabilities **and** known bugs/edge cases (e.g., `fetchData()` refresh bug, `contactInfo` settings gap, `/notifications/subscribe` vs `/api/push/subscribe` 404, profile image field-name mismatch, `Make Primary` modal missing).
- Include per-role permission & role-boundary tables mapped to backend `roleMiddleware`.
- Include suggested help-video recording sequences.
- Covered roles: Admin, Teacher, Student, Accounts, plus Shared/Common UI.
- **Super Admin is intentionally excluded** (per the README scope note in `docs/help-guides/README.md`).

### 4.3 No single comprehensive guide for Super Admin

Super Admin platform capabilities (Feature Flags, Global Flags, Catalog, Diagnostics, Background Jobs, API Logging, Global Search) are **not documented in any user guide** — neither live nor source-of-truth.

---

## 5. Recommendations

1. **Sync the live guides from the source-of-truth guides.** Copy/align `frontend/public/docs/{admin,teacher,student,accounts}.md` with the corresponding `docs/help-guides/*/user-guide.md` so `/user-guide` shows current, complete documentation. Keep `home.md` as the landing/index.

2. **Add a comprehensive Super Admin user guide.** Either lift the Super Admin scope exclusion in `docs/help-guides/` and add a `super-admin/user-guide.md` covering Schools, Administrators, Plans, Billing, Bug Reports, Features, Catalog, Global Flags, Diagnostics, and sync it into `frontend/public/docs/super-admin.md`.

3. **Document cross-cutting shared features** in the live guides (or link to them): Global Search, Push Notifications, Profile, Bug Reporting, Error Handling — currently only in `common-ui-guide.md`.

4. **Fix outdated Admin School Settings section** to include UPI Merchant Name & UPI ID (and note the `contactInfo` gap documented in `known-errors.md`).

5. **Add a documentation freshness gate.** Add a "Last Verified" date to each guide and a CI/check that confirms guide-covered routes still exist in `frontend/src/App.jsx` and backend routes, so guides don't silently drift from the codebase again.

---

## 6. Sources Consulted

- `README.md` — "Implemented Features by Module" (capability source of truth)
- `frontend/public/docs/{admin,teacher,student,accounts,super-admin,home}.md` — live user guides served at `/user-guide`
- `docs/help-guides/{school-admin,teacher,student,accounts,shared}/*.md` — source-of-truth role guides
- `docs/help-guides/README.md` — scope note (Super Admin excluded)
- `docs/ui-screen-baseline.md` — ~105+ canonical UI screens (baseline, documentation-only)
- `docs/demo-school-guide.md` — seeded demo data reference
- `docs/known-errors.md` — critical/high/medium severity bugs
- `backend/API_DOCS.md` — backend API reference
- `docs/mobile/{INVENTORY,PROGRESS,PLAY_STORE_CHECKLIST,STAGING_E2E_GUIDE}.md` — mobile app docs
- `frontend/src/pages/UserGuide.jsx:36` — loads `/docs/{module}.md` from `frontend/public/docs/`
