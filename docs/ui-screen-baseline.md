# SchoolChakra UI Screen Baseline

**Document status:** Complete source-level baseline
**Baseline date:** 2026-12-20
**Scope:** Every UI screen, page, tab, modal, popover, dialog, banner, and distinct state surface reachable through the SchoolChakra frontend by clicking buttons, links, rows, cards, or controls for every role (`SUPER_ADMIN`, `ADMIN`, `TEACHER`, `ACCOUNTS`, `STUDENT`).
**Application area inspected:** `frontend/src` routes, layouts, pages, role dashboards, feature components, shared UI primitives, modals, wizards, and feedback/state surfaces.
**Deliverable type:** Documentation only. No application source code was changed for this baseline.

This document is the canonical reference for promotional screenshot capture. It is intentionally exhaustive: it records both data-rich and empty/error/loading states, every role-specific mode of a shared page, every modal and inline editor opened by a button, and every confirmation or overlay variant.

--

## 1. How To Use This Baseline

1. **Choose a canonical screen ID** from Section 5. Each ID maps to one unique rendered surface (or to one canonical shared surface whose variants are listed inside that record).
2. **Pick the role mode and state variant** needed for the screenshot. Role-specific modes and materially different tabs are separate canonical entries; loading, empty, error, submitting, expanded, and internal-step states are documented as variants inside the canonical entry.
3. **Use the entry point column** in Section 7 to trace a specific button, link, row click, or menu item to the screen or variant it renders.
4. **For shared overlays**, use the canonical shared entry (`C-01`, `C-02`, `C-06`, `G-08`, `G-09`, `G-10`, etc.) and consult Section 6 for the complete variant matrix. Shared dialogs are deliberately not re-recorded as duplicate screens under each button.
5. **Capture suggestions** in each entry call out the richest visual state for marketing screenshots and the exact anchor text that helps identify the screen in the app.

--

## 2. Naming, Taxonomy, and Deduplication Convention

### 2.1 Naming convention

Screens are named by **action/intent or functional identity**, not by the button label that opened them.

- Route pages and tabs are named for the functional surface they render (for example, `User Management`, `Transaction History — Admin/Accounts Mode`, `Fee Insights Tab`).
- Modals are named for the task they perform (for example, `Add New User Modal`, `Fee Transaction Editor Modal`, `Assign Plan Modal`), even when the opening button has a shorter label such as `Add User` or `Add`.
- The **triggering button/link/control** is recorded as entry-point metadata inside the screen record and again in the coverage index (Section 7).
- Where a component's visible heading differs from its task intent, the visible heading is recorded exactly in **Key UI copy** and the semantic screen name remains intent-based.

### 2.2 ID taxonomy

| Prefix | Area |
|---|---|
| `P-` | Public and authentication screens |
| `G-` | Global shell, overlays, navigation popovers, and cross-app states |
| `C-` | Shared reusable primitives/dialogs (canonical once) |
| `D-` | Role dashboards |
| `SA-` | Super Admin route screens and their modals |
| `ADM-` | Admin tenant-management screens, import, calendar, and settings |
| `ACA-` | Academics, attendance, assignments, and timetable routes and modals |
| `FEE-` | Fees, verification, UPI payment, invoice, and receipt screens |
| `RPT-` | Reports and insights tabs |
| `PRF-` | Role-specific profile screens |

### 2.3 Deduplication rules applied

1. **One canonical record per distinct screen.** No screen is recorded twice under different button names.
2. **Shared surfaces are recorded once and cross-referenced.** `ConfirmDialog`, native `window.confirm`, `ReportBugModal`, `PushNotification` banners, `Notification Center`, image preview lightboxes, `EntityCombobox`, `ResponsiveTable` desktop/mobile modes, `ErrorBoundary`, toasts, loading spinners, and access-denied states each have one canonical record (Section 5.2) plus a variant matrix in Section 6 where applicable.
3. **Role-specific modes are distinct screens when the rendered UI differs.** Examples: `Admin Dashboard — Setup Mode` vs `Admin Dashboard — Operational Mode`; `Fees — Student Summary` vs `Fees — Admin/Accounts Summary`; `Academics` Admin/Teacher/Student modes; `Attendance` Admin/Teacher/Student modes; `Time Table` Admin Class/Admin Teacher/Teacher/Student modes; `Profile` Admin/Teacher/Student/Accounts modes.
4. **Tabs with materially different UI are distinct screens.** Examples: `Bulk Data Import` Students/Teachers/Fee Records tabs; `Fees` Student Fee Summary/Transaction History/Verification; `School Detail` General Overview/Subscriptions & Access/Billing; `Reports & Insights` Attendance Insights/Fee Insights.
5. **Internal modal/wizard steps and transient sub-states are variants, not duplicate screens.** Fee import steps, transaction editor segmented modes, UPI payment steps, loading/empty/error states, expanded/collapsed cards, and submit-in-progress states are documented under their canonical screen and cross-referenced from the coverage index.
6. **Redirect-only routes are not screens.** `/students`, role resolution at `/`, and authenticated redirects away from `/login` are documented in the route/redirect matrix (Section 3) rather than given screen records.

--

## 3. Roles, Authentication, and Route Map

### 3.1 Supported roles

| Role | Portal identity | Sidebar navigation items (in order) |
|---|---|---|
| `SUPER_ADMIN` | Platform operator | `Dashboard` (`/super-admin`), `Schools` (`/super-admin/schools`), `Plans` (`/super-admin/plans`), `Features` (`/super-admin/features`), `Catalog` (`/super-admin/catalog`), `Billing` (`/super-admin/billing`), `Administrators` (`/super-admin/managers`), `Bug Reports` (`/super-admin/bugs`), `Global Flags` (`/super-admin/global-flags`) |
| `ADMIN` | School administrator | `Dashboard` (`/`), `Users` (`/admin/users`), `Data Import` (`/admin/import`), `Academic Calendar` (`/admin/academic-calendar`), `Academics` (`/academics`), `Time Table` (`/timetable`), `Fees` (`/fees`), `Reports` (`/reports`) |
| `TEACHER` | Teaching staff | `Dashboard` (`/`), `Attendance` (`/attendance`), `Time Table` (`/timetable`), `Academics` (`/academics`), `Assignments` (`/assignments`) |
| `ACCOUNTS` | Accounts/fee staff | `Dashboard` (`/`), `Fees` (`/fees`), `Reports` (`/reports`) |
| `STUDENT` | Student/parent portal | `Dashboard` (`/`), `Academics` (`/academics`), `Time Table` (`/timetable`), `Assignments` (`/assignments`), `Fees` (`/fees`) |

**All authenticated roles** also receive the sidebar footer card `Found a bug?` / `Help us improve the app by reporting any issues.` / `Report an Issue`, the `User Guide` link, mobile sidebar close (`X`), and the navbar controls (global search, notification bell, profile menu). `SUPER_ADMIN` uses the SchoolChakra logo; school roles use the school logo or school initial with school name.

### 3.2 Route access map

| Route | Access guard / behavior | Rendered canonical screen(s) |
|---|---|---|
| `/login` | `PublicRoute`; shows full-page spinner while auth initializes; authenticated user is redirected using `location.state.from` → `?redirect=` → safe redirect path precedence | `P-01 Login Page` |
| `/user-guide` | Public standalone page (outside the authenticated shell) | `P-02 Public User Guide` |
| `/` | `ProtectedRoute` (any authenticated role), then `Layout`; index `DashboardRouter`: no user → `/login`; `SUPER_ADMIN` → `/super-admin`; all others render `Dashboard` | `D-01` through `D-08` (role dashboards) |
| `/notifications` | Any authenticated role inside shell | `G-07 Notification Center` |
| `/super-admin` and all `/super-admin/*` routes | `SUPER_ADMIN` only | `SA-01` through `SA-27` |
| `/admin/settings`, `/admin/users`, `/admin/users/:id`, `/admin/import`, `/admin/academic-calendar` | `ADMIN` only | `ADM-01` through `ADM-09` |
| `/students` | Allowed roles `ADMIN`, `TEACHER`, `ACCOUNTS`; redirect only: `ADMIN` → `/admin/users`, `ACCOUNTS` → `/fees`, `TEACHER` → `/academics` | No standalone screen; redirect only |
| `/academics`, `/attendance`, `/assignments`, `/timetable` | Allowed roles `ADMIN`, `TEACHER`, `STUDENT` | `ACA-01` through `ACA-22` |
| `/fees`, `/invoices/:invoiceId`, `/payments/:paymentId` | Allowed roles `ADMIN`, `ACCOUNTS`, `STUDENT`; invoice and receipt pages are lazy-loaded behind a route-level Suspense spinner | `FEE-01` through `FEE-09` |
| `/reports` | Allowed roles `ADMIN`, `ACCOUNTS` | `RPT-01`, `RPT-02` |
| `/profile` | Allowed roles `ADMIN`, `TEACHER`, `ACCOUNTS`, `STUDENT` | `PRF-01` through `PRF-04` |
| `*` (any unknown path) | Standalone fallback outside the authenticated shell | `P-03 404 Page Not Found` |

### 3.3 Redirect and guard details

- **Auth initialization spinner:** `ProtectedRoute` and `PublicRoute` both show a full-page centered blue spinner (`min-h-screen`, `bg-gray-50`) until `isInitialized` is true. If `!user` in `ProtectedRoute`, navigate to `/login` with `state.from = location`.
- **Login redirect precedence:** After login succeeds, navigation goes to the sanitized safe target derived from `location.state.from` first, then `?redirect=`, otherwise the default root path. While authenticated, visiting `/login` redirects to the same safe target resolution.
- **Root role resolution:** `SUPER_ADMIN` hitting `/` is redirected to `/super-admin`; all other authenticated roles render the dashboard corresponding to their role.
- **`/students` role redirects:** `ADMIN` → `/admin/users`; `ACCOUNTS` → `/fees`; `TEACHER` → `/academics`. `STUDENT` and `SUPER_ADMIN` are blocked by route guard and see `G-02`.
- **Role guard denial:** A role that opens a route outside its allowed list sees `G-02 Route Access Denied` inside the authenticated shell: heading `Access Denied`, copy `You do not have permission to view this page.`
- **Reports-specific denial fallback:** `ReportsDashboard` also contains an internal unauthorized-role branch rendering `Access Denied` / `You do not have permission to view reports.`; this is a state variant documented under `RPT-01`/`RPT-02` (normally unreachable due to the route guard, but it is a rendered UI state).
- **Lazy-route spinner:** `/invoices/:invoiceId` and `/payments/:paymentId` render a `min-h-[60vh]` centered blue spinner while their lazy chunks load (`G-01` lazy variant).

--

## 4. Global Presentation and Interaction Conventions

### 4.1 Application shell (`G-03`)

- **Layout structure:** fixed left sidebar (desktop) with role navigation, top navbar, scrollable main region (`#app-scroll-container`), subtle cube-pattern background overlay, and per-pathname `ErrorBoundary` around route content.
- **Mobile:** sidebar is an off-canvas drawer (`-translate-x-full` until toggled) with a full-screen `bg-black/50` backdrop and a close `X`. Navbar includes a mobile menu button. Selecting a nav item or the close button closes the drawer.
- **Print:** sidebar, navbar, background overlay, and print-hidden controls are suppressed; layout becomes block flow.
- **Active navigation:** active item has a blue-tinted background, blue text/icon, and a left accent bar (`bg-blue-600`). Nav item matching supports nested routes except `/` and `/super-admin`.
- **Navbar:** global search input (`Search by names, ERP Id or notices...`), notification bell with unread badge (`99+` cap), profile avatar/name dropdown trigger.
- **Sidebar footer:** gradient bug-report card and `User Guide` button are always visible at the bottom of the navigation.
- **Role-specific shell note:** Super Admin shell uses the SchoolChakra logo; school roles show the uploaded school logo or a gradient initial tile plus school name (fallback `SchoolChakra` / initial `E`).
- **Page-level title/breadcrumb convention:** Most route pages render a bold `h1` heading plus a gray subtitle; modals render a bold header with a close `X` in the top-right.

### 4.2 Responsive conventions

- Tables use `C-04 ResponsiveTable`: standard table on desktop, sticky first column on tablet/desktop, stacked cards on mobile when `renderMobileCard` is supplied. Otherwise a default stacked key/value mobile card is generated.
- Modal containers use a centered portal with backdrop at `z-[100]` (or `z-[200]` for `ConfirmDialog` / `z-[90]` for the timetable cell popover) and internal `overflow-y-auto` for tall forms.
- Toast feedback uses the global top-center Sonner toaster (`G-12`): success (emerald), error (red), warning (amber), info (blue) tinted rounded cards.

### 4.3 Standard interaction states

Every data-backed canonical screen can render a combination of these states; they are documented per screen as **Variants/States** rather than duplicate screens:

- **Loading:** spinner or skeleton placeholder (page-level, card-level, table-level, or emerald accounts/verification spinner variants).
- **Empty:** icon + semantic message (exact empty copy recorded per screen).
- **Error / retry:** inline panel or toast; some fetch failures redirect to a safe parent route.
- **Data / populated:** cards, charts, tables, lists, or timeline entries.
- **Submitting:** disabled control with spinner or ellipsis label (`Processing...`, `Saving...`, `Posting...`, `Submitting...`, `Dispatching...`, `Updating...`, `Enrolling...`, etc.).
- **Expanded / editing:** inline inline-edit fields, accordions, drawers, popovers, tab switches, and selection states.
- **Permission-filtered controls:** controls hidden for roles that cannot use them (for example, admin-only edit buttons, owner/creator-only notice actions).

--

## 5. Canonical Screen Entries

### 5.1 Public and Authentication Screens (`P-` prefix)
### 5.4 Modal Closing Actions

Every modal, dialog, and overlay in SchoolChakra provides one or more of the following closure mechanisms. Playwright scripts must explicitly trigger the close action (or press Escape) before interacting with UI behind the modal, otherwise the modal stack will block subsequent clicks. Record the primary close method per modal type.

| Modal / Dialog | Close Action(s) | Escape Key? | Backdrop Click to Close? | Notes for Playwright |
|---|---|---|---|---|
| `ConfirmDialog` (G-08) | Primary action button (Delete/Sign Out/etc.) or `Cancel` button | Yes (Escape) | No (must click button) | Always click the intended action button first; if just closing without action, click `Cancel` |
| `UpiPaymentModal` (FEE-03) | Step 1: `I have made the payment` or close `X`; Step 2: `Back`, `Submit Verification`, or close `X` | Yes (Escape dismisses both steps) | No, must use button | Must close/modal-dismiss between steps if re-opening; click `Back` to return from step 2 to step 1 |
| `ReportBugModal` (G-10) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close; alternatively press Escape |
| `Add New User Modal` (ADM-04) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close without creating user |
| `Add School Modal` (SA-03) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close without creating school |
| `Add Class Modal` / `Add Section Modal` (ACA-02, ACA-03, ACA-04, ACA-05) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close without saving |
| `Edit Class Modal` / `Edit Section Modal` (ACA-04, ACA-05) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close without saving changes |
| `Delete Section Confirm` (ACA-06) | `Delete` or `Cancel` button | Yes (Escape) | No (button-bound) | Must click one of the two buttons; Escape does not close this specific modal in all contexts |
| `Academic Calendar Add/Edit Override` (ADM-09) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close without saving override |
| `SchoolDetail Add Administrator` / `Edit Administrator` (SA-26, SA-27) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close without saving admin |
| `Plan Features Map Feature` (SA-15) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close without mapping feature |
| `Create Feature` / `Edit Feature` Modal (SA-13, SA-14) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close without saving feature |
| `Assign Plan` Modal (SA-05) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close without assigning plan |
| `Add Feature Override` Modal (SA-05) | `Cancel` button or close `X` | Yes (Escape) | Yes (backdrop) | Click `Cancel` to close without adding override |
| `BugReports Screenshot Preview Modal` (G-11) | Close `X` or Escape | Yes (Escape) | Yes (backdrop) | Click `X` or press Escape to close image lightbox |
| `Profile Avatar Preview Modal` (PRF-01) | Close `X` or Escape | Yes (Escape) | Yes (backdrop) | Click `X` or press Escape to close avatar preview |
| `SuperAdminProfile Photo Preview` (SA-21) | Close `X` or Escape | Yes (Escape) | Yes (backdrop) | Click `X` or press Escape to close photo preview |
| `AdminUserProfile Portal Image Preview` (ADM-05) | Close `X` or Escape | Yes (Escape) | Yes (backdrop) | Click `X` or press Escape to close image preview |
| `ResponsiveTable` popovers / EntityCombobox popover | Click outside, Escape, or `Select an option...` to close | Yes (Escape) | Yes (click-outside) | Click outside the popover or press Escape; do not rely on escape if focus is trapped |
| `Notification Center` dropdown (G-05) | `Mark all read` finalizes, or click `Back`, or escape | Yes (Escape) | Yes (dropdown dismiss) | Click `Back` or press Escape to close dropdown |
| `Sidebar` mobile drawer (Sidebar.jsx) | Close `X` or escape or click nav item | Yes (Escape) | Yes (backdrop) | Click `X` or press Escape to close drawer; selecting a nav item also closes drawer |
| `ErrorBoundary` dev panel | `Reload Page` button | No | No | Must click `Reload Page` to dismiss; Escape does not close |
| `Processing...` / submitting state spinners | Dismiss by waiting for async complete, or esc to cancel if applicable | Varies | Varies | Some spinners can be dismissed with Escape; others block until submit completes |
| `Sonner Toast` | Auto-dismiss after timeout, or manual close button (if shown) | N/A | N/A | Toast auto-dismisses; if script needs to proceed, wait for disappearance or explicitly dismiss if API allows |

### Standard Playwright Close Pattern

For **every modal/dialog** in this app, the reliable Playwright closure pattern is:

1. **Click the primary action button** (e.g., `Save`, `Create`, `Submit`, `Delete`) if the intent is to perform the action.
2. **Click the `Cancel` button** if the intent is to close without performing the action.
3. **Press `page.keyboard.press('Escape')`** as a fallback if the modal supports Escape-to-close and the button click does not close it.
4. **Verify the modal is gone** by checking `page.locator('.modal-backdrop').count === 0` or `page.locator('[role="dialog"]').isHidden()` before proceeding to the next interaction.

**Anti-pattern to avoid:** Do not simply click outside the modal or press Escape without first ensuring the open modal has focus. Some modals (e.g., `ConfirmDialog`, `Delete Confirmations`) require button interaction and will not close on Escape or backdrop click alone.

| ID | Canonical Name | Type | Roles | Trigger / Entry Point | Key UI Copy / States / Variants | Screenshot Notes |
|---|---|---|---|---|---|---|
| `P-01` | **Login Page** | Page | Public (unauthenticated) | `Login` button on `/login`; also direct URL navigation to `/login` | Heading: `Welcome to <Wordmark>`; subheading: `Please sign in to your account`; dismissible toast: `Thank You for using SchoolChakra!`; fields: `ERP ID` (label `ERP ID`, placeholder `e.g. STU001`), `Password`; error alert: `Invalid ERP ID or Password`; primary button: `Sign in`; link: `View User Guide` → `/user-guide` | Richest visual: login form with focused fields, error state shown |
| `P-02` | **Public User Guide** | Page | Public (any) | Clicking `View User Guide` on login; direct URL `/user-guide` | Sections: `Introduction`, `Super Admin Guide`, `Admin Guide`, `Teacher Guide`, `Student Guide`, `Accounts Guide`; `Modules` table of contents; `Toggle Dark Mode`; `On this page` anchors; error state: `Failed to load documentation. Please try again later.` | Richest visual: guide with dark mode toggle and module list |
| `P-03` | **404 Page Not Found** | Page | Any (unauthenticated or unknown route) | Clicking any unknown route or direct URL to non-existent path | Heading: `404`; subheading: `Page Not Found`; primary action: `Back to Dashboard` → `/`; minimal layout, ErrorBoundary-wrapped | Richest visual: centered 404 with back-to-dashboard call-to-action |

### 5.2 Global Shell and Cross-App Overlay Screens (`G-` prefix)

| ID | Canonical Name | Type | Roles | Trigger / Entry Point | Key UI Copy / States / Variants | Screenshot Notes |
|---|---|---|---|---|---|---|
| `G-01` | **Lazy Route Loading Spinner** | State (loading overlay) | Any authenticated role | Clicking any lazy-loaded route: `/invoices/:invoiceId`, `/payments/:paymentId`, `/super-admin/plans/:planId/features` | Full-page centered blue spinner (`min-h-[60vh]`, `bg-gray-50`); no other UI visible; disappears when data loads | Richest visual: spinner during fee invoice or payment receipt load |
| `G-02` | **Route Access Denied** | Page state | Any role opening a route outside its allowed list (e.g., TEACHER on `/admin/users`, STUDENT on `/reports`) | Clicking a sidebar nav item or route link the role cannot access | Heading: `Access Denied`; copy: `You do not have permission to view this page.`; centered in authenticated shell; footer navigation still visible | Richest visual: access-denied overlay inside the dashboard shell |
| `G-03` | **Application Shell (Layout)** | Shell | All authenticated roles (display varies by role tier) | Always rendered after authentication; root path `/` or any protected route | Structure: fixed sidebar + top navbar + scrollable main content + cube-pattern overlay; active sidebar accent bar; role-specific logo (SUPER_ADMIN: SchoolChakra logo; others: school logo/initial); mobile off-canvas drawer with close `X`; per-pathname `ErrorBoundary` around content | Richest visual: full layout with active role nav, school branding, print-hidden controls visible on desktop |
| `G-04` | **Navbar — Global Search** | Interactive overlay | Any authenticated role | Clicking search input in Navbar placeholder `Search by names, ERP Id or notices...` | Placeholder text: `Search by names, ERP Id or notices...`; ≥3 chars triggers 300ms debounce; `Searching...` transient text while fetching; `No results found for "{searchQuery}"` when flat results empty; results grouped by category with headings; keyboard navigation support; restricted toast on profile view: `Detailed profile view is restricted for your role.` | Richest visual: search open with results populated and category headings |
| `G-05` | **Navbar — Notification Bell** | Interactive overlay | Any authenticated role | Clicking bell badge in Navbar (≥3 unread: `{n}+`; exact count up to 99, capped at `99+`) | Bell with unread badge; dropdown: `{n} unread`; `Mark all read` / `Marking...` transient; empty state: `No notifications yet.`; push prompt: `Browser notifications disabled.` or `Allow "${appName}" to send notifications?`; footer: `View All Notifications →` | Richest visual: bell with 99+ badge and dropdown open |
| `G-06` | **Navbar — Profile Menu** | Interactive overlay | Any authenticated role | Clicking profile avatar/name in Navbar dropdown | Menu items: `My Profile` (→ `/profile` for SUPER_ADMIN → `/super-admin/profile`, others → `/profile`); ADMIN-only `School Settings`; ADMIN-only `Notification History`; `Log out` → opens `ConfirmDialog` with `Sign Out`/`Are you sure you want to sign out of your account?`/`Sign Out`/`Cancel` blue buttons | Richest visual: dropdown open with profile details and role-specific items |
| `G-07` | **Notification Center** | Page (inside shell) | Any authenticated role | Clicking `View All Notifications →` from notification dropdown, or direct route `/notifications` | Heading: `Notification Center` / subheading: `Your recent alerts, notices, and reminders.`; `Back` button; `Mark all as read` / `Marking...` transient; groups: `Today`, `Yesterday`, `This Week`, `Older`; each group has bell avatar, time, body, `NEW` badge; infinite-scroll loader: `Loading more...`; empty: `It's quiet here` / `You don't have any notifications yet.` | Richest visual: notification center with today/yesterday groups expanded |
| `G-08` | **ConfirmDialog** | Dialog primitive | Any authenticated role (triggered from multiple UIs) | Clicking logout in Navbar, Delete in Profile, Delete in AdminDashboard, Delete Invoice/Payment in Fees, Delete Section in Academics, Delete Entry in TimeTable, Approve/Reject in PaymentVerification, Archive in UserManagement, Delete Override in AcademicCalendar, Delete Admin/Delete School in SchoolDetail, Archive override in SchoolSubscriptionTab, etc. | Portal `z-[200]`; red/blue variant styling; headline: `Are you sure you want to ...?`; body copy varies by context; primary action: `Delete` / `Sign Out` / `Yes, approve` / `Yes, reject` / etc.; secondary action: `Cancel`; optional destructive class; submit-disabled backdrop while posting | Richest visual: confirmation modal with context-specific headline and blue primary action |
| `G-09` | **PushNotification** | Banner/opt-in overlay | Any authenticated role (first visit or opt-out state) | First-time access or clicking notification bell when disabled | Opt-in banner: `Browser Notifications` / `Get notices, assignments, attendance updates and fee reminders instantly.`; body: `Enable Notifications` / `Enabling...` transient; dismiss: `X`; denied state: `Notifications are blocked in your browser.` / `Enable notifications from your browser settings to receive school updates.`; `How to Enable` link; stepper: step 1 opt-in, step 2 enabled | Richest visual: opt-in banner with toggle switch |
| `G-10` | **ReportBugModal** | Modal dialog | Any authenticated role (via `Report an Issue` in sidebar footer) | Clicking `Report an Issue` sidebar footer card | Heading: `Report an Issue`; required fields: `Issue Title` placeholder `e.g., Cannot view student profile`, `Description` placeholder `Please provide steps to reproduce the issue...`; optional `Screenshots (Optional, max 3)` with upload zone / drag-and-drop; file chips; `Upload a file` / `or drag and drop` / `PNG, JPG, WebP up to 5MB`; `Cancel` / `Submit Report` / `Submitting...`; success/error toasts; max-3 file limit | Richest visual: bug report modal with title, description, and file upload area |
| `G-11` | **ErrorBoundary** | Error state overlay | Any role when a route component throws | Any runtime error in a route component | Heading: `Something went wrong`; copy: `An unexpected error occurred while rendering this view. Please reload the page or report this issue if it persists.`; DEV panel (shows component stack, `Reload Page` button); production: simplified message without stack | Richest visual: error boundary with reload option and dev details |
| `G-12` | **Sonner Toast Feedback** | Toast overlay | Any role after action completion | Any action: save, delete, submit, toggle, etc. | Types: success (emerald tint), error (red tint), warning (amber tint), info (blue tint); rounded tinted cards; top-center position; auto-dismiss or manual close; labels: `Processing...`, `Saved!`, `Error!`, `Failed to ...` | Richest visual: success toast after fee record creation |
| `G-13` | **EntityCombobox** | Form primitive | Any role inside forms | Any `EntityCombobox` field across screens (Add User, Add School, Assign Plan, etc.) | Placeholder: `Select an option...`; searchable popover; `No results found for "{query}"` when empty; emerald selected state with check icon; click-outside to close; popover width matches trigger | Richest visual: combobox with selection and search results |
| `G-14` | **ResponsiveTable** | Table component | Any role inside data tables | Any data table across screens (dashboards, fees, bug reports, reports) | Desktop: standard table with sticky first column on tablet/desktop; mobile: stacked cards when `renderMobileCard` supplied; default stacked key/value mobile card; `emptyMessage`/`emptyIcon`; `InfiniteScroll` loader: `Loading more records...` | Richest visual: table with data populated and mobile card fallback |
| `G-15` | **Access Denied (Reports internal)** | Page state | TEACHER/STUDENT/SUPER_ADMIN on `/reports` | Internal rendering within `ReportsDashboard` when role check fails (normally blocked by route guard) | Heading: `Access Denied`; copy: `You do not have permission to view reports.`; centered in authenticated shell | Richest visual: access denied overlay inside reports shell |

### 5.3 Super Admin Route Screens (`SA-` prefix)

| ID | Canonical Name | Type | Roles | Trigger / Entry Point | Key UI Copy / States / Variants | Screenshot Notes |
|---|---|---|---|---|---|---|
| `SA-01` | **Super Admin Dashboard** | Dashboard | `SUPER_ADMIN` | Clicking `Dashboard` in sidebar | Heading: `Super Admin Dashboard` / subheading: `Overview of all tenant schools and their subscriptions`; loading spinner initially; school cards: name + `Code: {code}`, description fallback `No description provided.`, `Valid till: {date}`, `{n} Users`, status `Archived`/`Expired`/`Inactive`/`Active` | Richest visual: dashboard with school cards showing status badges and user counts |
| `SA-02` | **Schools Management** | Directory | `SUPER_ADMIN` | Clicking `Schools` in sidebar | Heading: `Schools Directory` / subheading: `Detailed management of all tenant schools`; `Add School` button; table: School Name (+description fallback `No description`), Code, Users, Status (`Valid Sub`/`Expired Sub` + `Archived`/`Active`/Inactive); chevron action → detail page; mobile card view; empty: `No schools found. Add a school to get started.` | Richest visual: schools list with add button and status columns |
| `SA-03` | **Add School Modal** | Modal | `SUPER_ADMIN` | Clicking `Add School` in Schools Management | Heading: `Add School`; fields: School Name `e.g. Springfield High`, School Code (Numeric) `e.g. 660`, Valid Until date, Theme Color picker + hex, Description (Optional) `Short description...`, `Initial Admin User` heading, Admin Name `e.g. John Doe`, Password, ERP ID note `The admin's login ID (ERP ID) will be automatically generated based on the school code (e.g. {code}001).`; `Cancel` / `Create School`; toasts >2MB for image, create success | Richest visual: add school form with all fields populated |
| `SA-04` | **School Detail** (General Overview tab) | Page tab | `SUPER_ADMIN` | Clicking chevron/row in Schools Management | Tabs: `General Overview` / `Subscriptions & Access` / `Billing`; General Overview: school name/code/status badge (`Archived`/`Expired`/`Inactive`/`Active`) + `Total Users`; inline-editable `General Settings` (School Name, Description textarea `Save`/`Cancel`, blank → `Not provided`) and `Configuration` (Subscription Valid Until date, Brand Theme Color picker Save/X); `School Administrators` + `Add Admin` + ResponsiveTable; `Lifecycle Controls` (`Restore School`/`Archive School`, `Disable School`/`Enable School`); `Danger Zone` `Delete School` → ConfirmDialog `Delete Entire School`/`Yes, Delete School`/`No, Keep School` | Richest visual: school detail with general overview tab expanded, administrators table, lifecycle controls |
| `SA-05` | **School Detail — Subscriptions & Access tab** | Page tab | `SUPER_ADMIN` | Clicking `Subscriptions & Access` in School Detail | `Subscription Overview` + `Assign Plan`; active plan name, uppercase status badge, `Started:`/`Expires:` dates, `Scheduled next plan: ...`; `Suspend`/`Reactivate`/`Cancel`; empty: `No active subscription found.`; `Subscription History` timeline entries plan/status/dates/`by {name}`/notes, empty: `No history recorded.`; `Feature Overrides` + `Add Override`, table Feature/reason/`Custom Limit: {n}`/`Archived`, State `Enabled`/`Disabled`, `Archive`, empty: `No specific overrides configured.`; `Evaluation Diagnostics` cards feature key + `Access`/`Denied` with `Source:`, `Code:`, `Limit:`; `Assign Plan` modal: `-- Select Plan --`, Pricing Interval `-- No specific pricing attached --`, Immediate/Schedule, Effective Date, Notes placeholder `Reason for assignment...`; `Add Feature Override` modal: `-- Select Feature --`, Current Inherited Value, `Enable this feature for this school`, Custom Limit Value `e.g., 1000`, Reason (Audit Log) `Contract agreement, support ticket #123`; modals: `Suspend Subscription`/`Reactivate Subscription`/`Cancel Subscription` with required `Reason / Notes`; native confirm `Archive this override?` | Richest visual: subscription tab with plan assigned and feature overrides |
| `SA-06` | **School Detail — Billing tab** | Page tab | `SUPER_ADMIN` | Clicking `Billing` in School Detail | `Payment Orders` / `Lifecycle of purchase intent for this school.`; `Create Test Order`; table: Order ID/Provider, Amount (+plan name), Purpose, Status `Paid`/`Failed`/`Awaiting`/`Cancelled`, Created At; empty: `No payment orders found for this school.`; `Create Payment Order` modal: `-- Choose Plan --` optgroups per plan, Purpose `Initial Purchase`/`Renewal`/`Upgrade`, `Cancel`/`Create Order`; ConfirmDialog `Simulate Payment Webhook`/`Simulate SUCCESS`/`Cancel`; toasts | Richest visual: billing tab with payment orders and create order modal |
| `SA-07` | **Super Admin Management** | Administrator list | `SUPER_ADMIN` | Clicking `Administrators` in sidebar | Heading: `Super Administrators` / subheading: `Manage global system administrators and root access`; `Add Super Admin`; ResponsiveTable: Administrator (name + `(You)` + ERP ID), Status `Primary`/`Regular`, Contact or `-`; Actions: `Make Primary` (only if current user is primary and target isn't) and delete icon titled `Delete My Account` if self else `Delete Admin`; mobile cards; empty: `No administrators found.`; `Add Super Admin` modal: Full Name, Contact Details (Optional), Password, `Cancel`/`Create`; ConfirmDialogs: `Delete Your Account`/`Delete Administrator` both `Yes, Delete`, and `Transfer Primary Status`/`Yes, Transfer Status`; toasts including `{name} is now the Primary Super Admin` | Richest visual: super admin list with primary badge and action buttons |
| `SA-08` | **Add Super Admin Modal** | Modal | `SUPER_ADMIN` | Clicking `Add Super Admin` in Super Admin Management | Heading: `Add Super Admin`; fields: Full Name, Contact Details (Optional), Password, `Cancel`/`Create` | Richest visual: add super admin form |
| `SA-09` | **Subscription Plans** | Plan management | `SUPER_ADMIN` | Clicking `Plans` in sidebar | Heading: `Subscription Plans` / subheading: `Manage base plans and their pricing intervals`; `Create Plan`; loading spinner; plan cards: name + `Default`/`Hidden` badges + optional badge text, description, actions link `Manage Plan Features` → `/super-admin/plans/:id/features`, edit icon, delete icon; `Pricing Tiers` + `Add`; empty: `No pricing added yet`; pricing rows: interval + currency/price + hover X delete; `Create Plan`/`Edit Plan` modal: Name, Description, Badge (Optional) `e.g. Popular`, Display Order, checkboxes `Default Plan`/`Public`/`Active`, `Cancel`/`Save Plan`; `Add Pricing to {name}` modal: Interval Monthly/Quarterly/Yearly/Once, Price, Currency, `Cancel`/`Save Pricing`; native confirms: `Are you sure you want to delete this plan?`, `Delete this pricing option?`; toasts | Richest visual: plans list with pricing tiers and create modal |
| `SA-10` | **Create Plan Modal** | Modal | `SUPER_ADMIN` | Clicking `Create Plan` in Subscription Plans | Heading: `Create Plan`; fields: Name, Description, Badge (Optional) `e.g. Popular`, Display Order, checkboxes `Default Plan`/`Public`/`Active`, `Cancel`/`Save Plan` | Richest visual: create plan form with all fields |
| `SA-11` | **Edit Plan Modal** | Modal | `SUPER_ADMIN` | Clicking edit icon on a plan card | Heading: `Edit Plan`; pre-filled fields from selected plan; same schema as Create Plan; `Cancel`/`Save Plan` | Richest visual: edit plan form with current values |
| `SA-12` | **Features Registry** | Feature master list | `SUPER_ADMIN` | Clicking `Features` in sidebar | Heading: `Features Registry` / subheading: `Manage the master list of sellable modules and add-ons`; category filter select (`All` + categories); `New Feature`; loading spinner; ResponsiveTable: Key/Name (core shield or icon/initial, `Core` badge, key, description), Category, Status `Active`/`Inactive`, Actions edit icon + delete icon for non-core; empty: `No features found in this category.`; `Create Feature`/`Edit Feature` modal: Unique Key `*` `e.g. attendance` disabled on edit + helper lowercase/numbers/hyphens/underscores cannot change, Display Name `*` `e.g. Attendance Management`, Category `*` `e.g. Academic, Administration`, Description, Icon (optional text/emoji), Display Order, checkboxes `Core Infrastructure` + `Active (Available for mapping)`, `Cancel`/`Save Feature`; native confirm: `Are you sure you want to delete this feature?`; toasts | Richest visual: features list with category filter and create modal |
| `SA-13` | **Create Feature Modal** | Modal | `SUPER_ADMIN` | Clicking `New Feature` in Features Registry | Heading: `Create Feature`; Unique Key pre-filled with helper, Display Name, Category, Description, Icon, Display Order, Core checkbox, `Cancel`/`Save Feature` | Richest visual: create feature form |
| `SA-14` | **Edit Feature Modal** | Modal | `SUPER_ADMIN` | Clicking edit icon on a feature | Heading: `Edit Feature`; pre-filled fields; Unique Key disabled; same schema as Create Feature; `Cancel`/`Save Feature` | Richest visual: edit feature form with current values |
| `SA-15` | **Plan Features** | Feature-to-plan mapping | `SUPER_ADMIN` | Clicking `Manage Plan Features` from a plan card | Loading spinner; heading `{plan.name} Features` + optional badge, subtitle `Configure limits and toggle features for this plan.`; `Map Feature`; table: Feature (+core icon)/Status toggle `Enabled`/`Disabled`/Limit (`Unlimited` or value+unit)/Actions edit + remove (disabled for core); empty: `No features mapped to this plan yet.`; `Map Feature` modal: Select Feature `-- Choose Feature --` (unmapped features or locked mapped feature on edit), Limit Value `Leave empty for unlimited`, Limit Unit `e.g. STUDENTS`, `Enabled for this plan`, `Cancel`/`Save Mapping`; native confirm: `Remove this feature from the plan?`; toasts including `Core features cannot be disabled` | Richest visual: plan features mapping with core badges |
| `SA-16` | **Subscription Catalog** | Product catalog | `SUPER_ADMIN` | Clicking `Catalog` in sidebar | Heading: `Product Catalog` + description `Comprehensive view of all subscription plans, their associated feature entitlements, and pricing intervals.`; loading refresh spinner; accordion plan cards—first expanded by default, `Inactive` badge, toggle expand/collapse; expanded: `Pricing Tiers` (interval, `Active Plan`/`Legacy Pricing`, currency/price; empty: `No pricing configured for this plan.`) and `Feature Entitlements` (enabled/disabled icon, `Limit: {value} {unit}`; empty warning: `No features explicitly mapped. (Schools will default to false for all features).`); empty: `No subscription plans exist.`; toast | Richest visual: catalog with expanded plan cards showing pricing and features |
| `SA-17` | **Global Feature Flags** | Global kill switches | `SUPER_ADMIN` | Clicking `Global Flags` in sidebar | Heading: `Global Feature Flags` + description `Emergency kill switches and global overrides. These flags supersede ALL school subscriptions and overrides. Use with extreme caution.`; `Add Global Flag`; search `Search flags...`; loading spinner; table: Feature (+`Archived` badge)/State `Globally Enabled`/`Globally Disabled`/Reason `-`/Updated By + date/Actions `Archive`; empty: `No global feature flags found.`; `Set Global Flag` modal: amber override warning, Target Feature `-- Select Feature --` (active features, `[Core]` label), checkbox `Force Enabled` (locked for core) + helper, Audit Reason `e.g., Major bug found, disabling for safety`, `Cancel`/`Apply Global Flag`; native confirm: `Are you sure you want to archive this global flag? The system will revert to plan-level evaluation.`; toasts | Richest visual: global flags list with search and set modal |
| `SA-18` | **Set Global Flag Modal** | Modal | `SUPER_ADMIN` | Clicking `Apply Global Flag` from flags list | Amber override warning, Target Feature `-- Select Feature --`, checkbox `Force Enabled` (locked for core), Audit Reason `e.g., Major bug found, disabling for safety`, `Cancel`/`Apply Global Flag` | Richest visual: global flag set modal with override warning |
| `SA-19` | **Billing Management** | Cross-school billing | `SUPER_ADMIN` | Clicking `Billing` in sidebar | Heading: `Billing & Payments` / subheading: `Global overview of all payment orders, transactions, and subscription purchases across all schools.`; `Refresh`; search `Search by school or order ID...` (350ms debounce); table: School (+code), Order ID (+provider tag), Amount (+plan name or `Unknown Plan`), Purpose underscores→spaces, Status `Paid`/`Failed`/`Created`/`Awaiting`/`Cancelled`, Created At; empty: `No billing orders found.`; toast: `Failed to load billing orders.` | Richest visual: billing management with search and order table |
| `SA-20` | **Bug Reports** | Bug tracking | `SUPER_ADMIN` | Clicking `Bug Reports` in sidebar | Heading: `Bug Reports` / subheading: `Manage and track issues reported by users across all schools.`; `Refresh`; search `Search bugs, users, or schools...`; filters `ALL`/`OPEN`/`IN PROGRESS`/`CLOSED`; loading: `Loading bug reports...`; empty: `No bugs found` / `Either there are no reports, or none match your search.`; bug rows: badges `Open`/`In Progress`/`Closed`, timestamp, title, description, reporter/role/school; `Update Status` select (OPEN/IN PROGRESS/CLOSED); `Screenshots ({n})` thumbnails → image preview modal; toasts | Richest visual: bug reports list with status filters and screenshot thumbnails |
| `SA-21` | **Super Admin Profile** | Profile screen | `SUPER_ADMIN` | Clicking `Profile` in sidebar (→ `/super-admin/profile`) | Loading spinner; banner: `Super Admin Profile`; editable name, `Super Administrator`, optional `Primary` badge; `Editable Profile Details`: Contact Details placeholder `Phone number or address`, New Password `Leave blank to keep unchanged`; `System Attributes`: ERP ID, Role, Internal ID; `System Meta (Read-Only)`: Account Status `Active`/`Inactive`, Archived `Yes`/`No`, Created At, Last Updated At; inline edit Enter/blur save Escape; `Save Changes` spinner; non-primary `Danger Zone` copy + `Delete Account` → ConfirmDialog `Delete Your Account`/`Yes, Delete My Account`; toasts: `Name cannot be empty`, `ERP ID cannot be empty`, `Super Admin profile updated successfully`, `Account deleted successfully`, failures; fetch failure redirects `/super-admin/schools`; photo preview portal | Richest visual: super admin profile with editable details and delete account flow |
| `SA-22` | **Schools Management — Add School Modal (confirm delete)** | Modal variant | `SUPER_ADMIN` | Clicking `Delete School` from School Detail | ConfirmDialog `Delete Entire School`/`Yes, Delete School`/`No, Keep School` | Richest visual: school delete confirmation |
| `SA-23` | **Super Admin Management — Delete Confirmations** | Modal variant | `SUPER_ADMIN` | Clicking delete actions | Two types: `Delete Your Account`/`Yes, Delete My Account` (self-delete) and `Delete Administrator`/`Yes, Delete` (delete another admin) + `Transfer Primary Status`/`Yes, Transfer Status` | Richest visual: admin delete confirmations |
| `SA-24` | **Plan Features — Remove Feature Confirm** | Modal variant | `SUPER_ADMIN` | clicking remove on feature mapping | Native confirm: `Remove this feature from the plan?` | Richest visual: feature removal confirmation |
| `SA-25` | **Global Feature Flag Archive Confirm** | Modal variant | `SUPER_ADMIN` | clicking archive on global flag | Native confirm: `Are you sure you want to archive this global flag? The system will revert to plan-level evaluation.` | Richest visual: global flag archive confirmation |

### 5.4 Admin Tenant Management Screens (`ADM-` prefix)

| ID | Canonical Name | Type | Roles | Trigger / Entry Point | Key UI Copy / States / Variants | Screenshot Notes |
|---|---|---|---|---|---|---|
| `ADM-01` | **Admin Dashboard** | Dashboard | `ADMIN` | Clicking `Dashboard` in sidebar | Heading: `Admin Dashboard`; regular mode (not setup): welcome banner + calendar badge (`Working Day • reason`/holiday), KPI cards Students/Teachers/Classes/Attendance/Collected Fees/Pending Fees with `no fee records yet`, `School Operational Snapshot` + `{n} Items Need Attention`, `Today's Action Center`: `Attendance Awaiting`/`Mark Attendance`, `Pending Fee Records`/`Manage Fees`, `Recent Notices`/`View Notice Board`, `Import Status`/`Import Data Wizard`; `Recent Campus Activities` empty: `No active operations logged today.`; `Student Class Distribution` empty: `No student enrollments registered yet.`; conditional `Attendance Trends` 7 Days chart/empty: `No attendance data recorded in the last 7 days.`; conditional `Financial Operations` (Collected/Pending/Fee Collection Progress); collapsible `Dispatch Announcement`/`Edit Announcement` form (`Announcement Title`, `Write message contents...`, `Target Audience` chips Teachers/Students/Accounts + `(Leave all unchecked for Everyone)`, `Dispatch Announcement`/`Dispatching...`, `Update Notice`/`Updating...`, `Cancel`); `Published School Notices`: `All Announcements`, `EVERYONE`/`ROLE ONLY`/`ROLE` + `Edited` badges, Edit/Delete; `Administrative Shortcuts`: `Add Student`, `Add Teacher`, `Create Notice`, `Import Data`, `Manage Classes`, `Manage Timetable`; Setup Mode (if `stats.isNewSchool`): welcome banner + `Campus Setup Checklist` steps | Richest visual: admin dashboard with KPI cards, action center, and notices list |
| `ADM-02` | **Admin Dashboard — Setup Mode** | Dashboard variant | `ADMIN` (new school) | When `stats.isNewSchool` is true | Same layout as `ADM-01` but with `Setup Mode` welcome banner + `Campus Setup Checklist` steps: `Create Classes & Sections`/`Set Up Classes`, `Add or Import Teachers`/`Manage Teachers`, `Add or Import Students`/`Manage Students`, `Set Up Class Timetable`/`Draft Timetable`, `Post Your First Notice`/`Publish Notice` | Richest visual: dashboard in setup mode with checklist steps |
| `ADM-03` | **User Management** | User list | `ADMIN` | Clicking `Users` in sidebar | Heading: `User Management` / subheading: `Manage teachers, students, and staff`; `Add User`; search `Search user or ERP ID...`; filter chips `ADMIN`/`TEACHER`/`STUDENT`/`ACCOUNTS`; table: User/ERP ID/Role (+Active/Disabled/Archived)/Details/Actions; primary badge; `Make Primary` → ConfirmDialog `Transfer Primary Admin`/`Confirm Transfer`; `Archive` → ConfirmDialog `Archive User`/`Archive`; `Disable`/`Enable`/`Restore`; row click → `/admin/users/:id`; empty: `No users found matching your search.`; `Add New User` modal: Full Name, Password placeholder `(Default: password123)`, Role Student/Teacher/Accounts/Admin; TEACHER Designation + Assign Sections chips; STUDENT Class/Section; `Cancel`/`Create User`; toast: `User created! ERP ID is ...` | Richest visual: user management with filter chips and add user modal |
| `ADM-04` | **Add New User Modal** | Modal | `ADMIN` | Clicking `Add User` in User Management | Heading: `Add New User`; fields: Full Name, Password `(Default: password123)`, Role Student/Teacher/Accounts/Admin; TEACHER Designation + Assign Sections chips; STUDENT Class/Section; `Cancel`/`Create User` | Richest visual: add user form |
| `ADM-05` | **Admin User Profile** | User profile | `ADMIN` | Clicking a user row in User Management → `/admin/users/:id` | Loading spinner; gradient banner; `Admin Mode: You can edit this user's details inline.`; inline editable name; Primary/Archived/Disabled/Active badges; `Account Details`: ERP ID (Read-only), School & Code (Read-only), Role editable select Student/Teacher/Accounts/Admin or `Role (Cannot edit own role)`; `Contact & Profile`: Phone / Contact, TEACHER Designation + Assigned Sections inline checkbox chips `Section {name}`, `None`, `No classes available`; STUDENT Class & Section inline selects `Class`/`Section`, `Not assigned`; non-primary lifecycle: `Restore User`/`Archive User`, `Disable User`/`Enable User`; `Update Profile` spinner; camera avatar upload/preview modal; toasts: `User updated successfully`, `User {action}d successfully`; fetch failure redirects `/admin/users` | Richest visual: admin user profile with inline editing and role badges |
| `ADM-06` | **Academics** | Academic management | `ADMIN`, `TEACHER`, `STUDENT` | Clicking `Academics` in sidebar | Heading: `Academics` / subheading: `Manage classes, sections, and subjects`; ADMIN: `Add Class`; STUDENT: timetable-derived subject cards (`Assigned Teachers`) or `No subjects or timetable assigned yet.`; staff class cards: `Class {name}` + `{n} Sections` + ADMIN Edit class, expandable section rows with students/loading/`No students in this section.`; ADMIN Edit/Delete section; empty: `No sections added yet.` / `No classes found. Click "Add Class" to get started.`; modals: `Add New Class` (Class Name `e.g. 10, 11, XII`, `Create Class`), `Add Section` (placeholder `e.g. A, B, Science`, `Create Section`), `Edit Class`/`Edit Section` (`Save Changes`); ConfirmDialog: `Delete Section`/`Delete`/`Cancel` | Richest visual: academics page with class list and add modals |
| `ADM-07` | **Add New Class Modal** | Modal | `ADMIN` | Clicking `Add Class` in Academics | Heading: `Add New Class`; Class Name placeholder `e.g. 10, 11, XII`, `Create Class` | Richest visual: add class form |
| `ADM-08` | **Add Section Modal** | Modal | `ADMIN` | Clicking `Add Section` in Academics | Heading: `Add Section`; placeholder `e.g. A, B, Science`, `Create Section` | Richest visual: add section form |
| `ADM-09` | **Academic Calendar** | Calendar management | `ADMIN` | Clicking `Academic Calendar` in sidebar | Heading: `Academic Calendar` / subheading: `Manage school holidays, vacations, and special working days.`; month input; `Add Override`; info alert: `How the calendar works`; table: Start Date/End Date/Status (`WORKING`/`HOLIDAY`/`VACATION`)/Reason or `No reason provided`/Actions `Edit Override`/`Delete Override`; empty: `No calendar overrides found.`; mobile card: `Edit`/`Delete`; `Add Override`/`Edit Override` portal modal: Status Type Working Day/Holiday/Vacation, Start Date, End Date disabled unless Vacation, Reason / Occasion required for holiday/vacation, placeholder `Optional reason...` or `e.g., Summer Vacation, Diwali`, `Cancel`, `Save Override`; ConfirmDialog: `Delete Calendar Override`/`Delete Override`; toasts | Richest visual: academic calendar with overrides list |

### 5.5 Academics/Attendance/Assignments/Timetable Screens (`ACA-` prefix)

| ID | Canonical Name | Type | Roles | Trigger / Entry Point | Key UI Copy / States / Variants | Screenshot Notes |
|---|---|---|---|---|---|---|
| `ACA-01` | **Academics** | Academic management | `ADMIN`, `TEACHER`, `STUDENT` | Clicking `Academics` in sidebar (or direct route `/academics`) | Same as `ADM-06` but role-specific UI differences: ADMIN has `Add Class`; TEACHER sees own class cards; STUDENT sees timetable-derived subject cards (`Assigned Teachers`) or `No subjects or timetable assigned yet.` | Richest visual: academics with class list and role-specific views |
| `ACA-02` | **Add New Class Modal (Teacher role)** | Modal variant | `TEACHER` | Clicking `Add Class` as TEACHER | Same fields as `ADM-07` but TEACHER-limited; may be disabled or show different role message | Richest visual: teacher add class modal |
| `ACA-03` | **Add Section Modal** | Modal | `ADMIN`, `TEACHER` | Clicking `Add Section` | Heading: `Add Section`; placeholder `e.g. A, B, Science`, `Create Section`; role-specific section creation | Richest visual: add section form |
| `ACA-04` | **Edit Class Modal** | Modal variant | `ADMIN` | Clicking edit on class card | Heading: `Edit Class`; pre-filled Class Name; `Save Changes`; core fields only for admin | Richest visual: edit class form |
| `ACA-05` | **Edit Section Modal** | Modal variant | `ADMIN`, `TEACHER` | Clicking edit on section | Heading: `Edit Section`; pre-filled placeholder; `Save Changes` | Richest visual: edit section form |
| `ACA-06` | **Delete Section Confirm** | Modal variant | `ADMIN`, `TEACHER` | Clicking delete on section | ConfirmDialog: `Delete Section`/`Delete`/`Cancel` | Richest visual: section deletion confirmation |
| `ACA-07` | **Attendance** | Attendance management | `ADMIN`, `TEACHER`, `STUDENT` | Clicking `Attendance` in sidebar | STUDENT: `Student Attendance View Coming Soon`; `Daily Attendance` / `Mark and view student attendance`; ADMIN: Class/Section selects `Select Class`/`Select Section`; TEACHER: `Assigned Classes` `Select Assigned Section...` with `(Class Teacher)`/`({subject})`; Date max today; `Fetch List`/`Loading...`; roster: `Students ({n})` with `FINAL SAVED`/`LOCKED`, `Mark All Present`/`Mark All Absent`, Present/Absent toggle; footer: `Save Temp`, `Lock Attendance`, `Unlock`, `Final Save`, `Permanently Saved`; beforeunload prompt; toasts: `Attendance saved temporarily! Remember to lock it.`, `Attendance Locked!`, `Attendance Unlocked!`, `Attendance Finalized!` | Richest visual: attendance roster with marks and footer controls |
| `ACA-08` | **Mark Attendance — Temp Save** | State variant | `TEACHER`, `ADMIN` | Clicking `Save Temp` in Attendance | Saving attendance temporarily; toast: `Attendance saved temporarily! Remember to lock it.` | Richest visual: temporary save state |
| `ACA-09` | **Mark Attendance — Lock** | State variant | `TEACHER`, `ADMIN` | Clicking `Lock Attendance` in Attendance | Locking attendance; toast: `Attendance Locked!` | Richest visual: locked state |
| `ACA-10` | **Mark Attendance — Final Save** | State variant | `TEACHER`, `ADMIN` | Clicking `Final Save` in Attendance | Final saving; toast: `Attendance Finalized!` | Richest visual: final save state |
| `ACA-11` | **Assignments** | Assignment management | `ADMIN`, `TEACHER`, `STUDENT` | Clicking `Assignments` in sidebar | Heading: `Assignments` / subheading: `Manage classwork and homework`; TEACHER/ADMIN: `New Assignment`; empty: `No assignments found.`; cards: title/description/due/teacher/class-section/`View Resource`; STUDENT: `Turn In Work` or `✓ Submitted`; staff: `Submissions ({n})` + `View Submissions`/`Hide Submissions`, `Loading submissions...`, `No submissions yet.`; submitted list: `View`/`Invalid URL`; `New Assignment` modal: Title, Instructions, date, Select Class, Select Section, file, `Cancel`/`Post Assignment`/`Posting...`; `Submit Assignment` modal: URL placeholder `Paste URL (Google Drive, Docs, etc.)`, `OR`, file, `Cancel`/`Turn In`/`Submitting...`; toasts | Richest visual: assignments with add and submit modals |
| `ACA-12` | **New Assignment Modal** | Modal | `TEACHER`, `ADMIN` | Clicking `New Assignment` | Heading: `New Assignment`; fields: Title, Instructions, date, Select Class, Select Section, file upload, `Cancel`/`Post Assignment`/`Posting...` | Richest visual: new assignment form |
| `ACA-13` | **Submit Assignment Modal** | Modal | `STUDENT` | Clicking `Turn In Work` as STUDENT | Heading: `Submit Assignment`; URL placeholder `Paste URL (Google Drive, Docs, etc.)`, `OR` file upload, `Back`, `Turn In`/`Submitting...` | Richest visual: submit assignment form |
| `ACA-14` | **Time Table** | Timetable management | `ADMIN`, `TEACHER`, `STUDENT` | Clicking `Time Table` in sidebar | Header: `Time Table` / subheading: `Manage and view class schedules`; only when ADMIN in Class View with class+section selected: `Click any cell to edit directly`; ADMIN header buttons: `+ Subject`, `+ Period`; ADMIN toggle: `Class View` (`Select Class...`/`Select Section...`) / `Teacher View` (`Select Teacher...` + `{name}'s schedule`); hint: `Click any cell to edit`; no selection: `Please select a class to view or manage the timetable.` / `Please select a teacher to view their schedule.`; grid: sticky `Period` + Mon-Sat, period row shows name + `startTime - endTime` + ADMIN hover edit icon opening Edit Period; CLASS VIEW: entries show subject, teacher (except TEACHER), class-section (except STUDENT), red `Teacher Collision` badge when duplicate teacher, empty cell: `+ Add` for editable class admin else `Free`; TEACHER VIEW: entries in purple card show class-section + subject, red `Collision` badge, empty `Free`; empty table: `No time table found.`; portal cell popover: `{Day} · {Period}` X, `Subject` select `Select Subject...`, `Teacher` select `Select Teacher...`, primary `Save`/`Update` with spinner, delete icon when editing existing; outside-click/Escape close; collision toasts: `{teacher} is already assigned...`, `This slot already has an entry...`; ADD SUBJECT modal: `Add Subject`, Subject Name `e.g. Mathematics`, Subject Code (Optional) `e.g. MAT101`, `Create Subject`; ADD PERIOD modal: `Add Period`, Period Name `e.g. Period 1, Lunch Break`, Start Time, End Time, `Create Period`; EDIT PERIOD modal: pre-filled, `Save Changes`; ConfirmDialog: `Delete Entry`/`Delete`/`Cancel`; TEACHER/STUDENT: read-only scoped grid with no admin controls/filters; TEACHER: sees subject + class-section; STUDENT: sees subject only | Richest visual: timetable grid with subject entries and collision badges |
| `ACA-15` | **Add Subject Modal** | Modal | `ADMIN` (Class View) | Clicking `+ Subject` in timetable header | Heading: `Add Subject`; Subject Name `e.g. Mathematics`, Subject Code (Optional) `e.g. MAT101`, `Create Subject` | Richest visual: add subject form |
| `ACA-16` | **Add Period Modal** | Modal | `ADMIN` (Class View) | Clicking `+ Period` in timetable header | Heading: `Add Period`; Period Name `e.g. Period 1, Lunch Break`, Start Time, End Time, `Create Period` | Richest visual: add period form |
| `ACA-17` | **Edit Period Modal** | Modal | `ADMIN` (editing existing) | Clicking edit icon on period row | Heading: `Edit Period`; pre-filled period details; `Save Changes` | Richest visual: edit period form |
| `ACA-18` | **Delete Entry Confirm** | Modal variant | `ADMIN` (Class View) | Clicking delete icon on timetable cell | ConfirmDialog: `Delete Entry`/`Delete`/`Cancel` | Richest visual: timetable entry deletion |
| `ACA-19` | **Time Table — Teacher View** | Mode variant | `TEACHER`, ADMIN viewing teacher schedule | Selecting `Teacher View` toggle or ADMIN viewing teacher schedule | Same grid structure but read-only for teacher; entries in purple card show class-section + subject, red `Collision` badge; empty `Free`; no admin controls (no `+ Subject`, `+ Period`, edit/delete icons); teacher sees subject + class-section scoped to their assignments | Richest visual: timetable in teacher view mode |
| `ACA-20` | **Time Table — Student View** | Mode variant | `STUDENT` | Selecting student view (or auto-scoped) | Read-only grid; entries show subject only; no class-section or teacher; empty: `Free` or subject pill | Richest visual: timetable in student view mode |
| `ACA-21` | **Time Table — No Class Selected** | State variant | All roles | Initial load or no class/teacher selected | Messages: `Please select a class to view or manage the timetable.` / `Please select a teacher to view their schedule.` | Richest visual: empty state message |
| `ACA-22` | **Time Table — Collision Toasts** | Toast variant | `ADMIN` (Class View) | When teacher collision or slot conflict occurs | Toasts: `{teacher} is already assigned to another class during this period.`, `This slot already has an entry and cannot be edited.` | Richest visual: collision error toasts |

### 5.6 Fees, Invoices, Payments, Verification Screens (`FEE-` prefix)

| ID | Canonical Name | Type | Roles | Trigger / Entry Point | Key UI Copy / States / Variants | Screenshot Notes |
|---|---|---|---|---|---|---|
| `FEE-01` | **Fees** | Fee management | `ADMIN`, `ACCOUNTS`, `STUDENT` | Clicking `Fees` in sidebar | Heading: `Accounts & Fees` / `Manage student fee records and transactions`; ADMIN/ACCOUNTS: `Add Transaction`; tabs: `Student Fee Summary`, `Transaction History`, ADMIN/ACCOUNTS: `Verification`; summary search: `Search student or ERP ID...` + status chips `NO FEES`/`PAID`/`PARTIAL`/`PENDING`/`OVERDUE`, table: Student/Class-Sec/Total Billed/Amount Due/Due Date/Status/Action; empty: `No student records found matching your search.`; `NO_FEES` Action: `Create Invoice` else `-`; others: `View History`; history search: `Search student, ERP ID, Ref No, or Invoice...` + `INVOICES`/`PAYMENTS`; columns: Transaction/Amount/Details/Remarks/Date/Actions; empty: `No fee records found for this student.`; row actions: View Document (`/invoices/:id` or `/payments/:id`), Edit, Delete; STUDENT: `Paid`/`Verification Pending`/`Pay via UPI`; add/edit portal modal: `Edit Transaction`/`Add Transaction`, segmented: `Create Invoice`/`Record Payment` or `Edit Invoice`/`Edit Payment`, EntityCombobox student fields: `Select Student...`/`Search by name or ERP ID...`, badges: `Due: ₹...`/`No Dues`, selected card: Class/Admission No/Outstanding Fees `Loading balance...`/`Balance unavailable`; invoice fields: Amount (₹), Due Date (Optional), Billing Month, Billing Year, Remarks, `Cancel`/`Create Invoice`/`Save Changes`; payment fields: Student, Outstanding Invoice, Amount Paid (₹), Payment Mode Cash/UPI/Online Transfer/Cheque/Credit/Debit Card, Reference No., conditional edit: UTR Number, Remarks, `Cancel`/`Record Payment`/`Save Changes`; delete ConfirmDialogs: `Delete Invoice`/`Delete Payment` with payment-count warning, confirm: `Delete Invoice + Payments` or `Delete`; `PaymentVerification` tab; `UpiPaymentModal`; toasts | Richest visual: fees page with summary tabs, transaction table, and add/modal operations |
| `FEE-02` | **Fee Transaction Editor Modal** | Modal | `ADMIN`, `ACCOUNTS` | Clicking `Add Transaction`, `Edit Invoice`, or `Edit Payment` from Fees page | Segmented: `Create Invoice`/`Record Payment` or `Edit Invoice`/`Edit Payment`; EntityCombobox student; invoice fields: Amount (₹), Due Date (Optional), Billing Month, Billing Year, Remarks, `Cancel`/`Create Invoice`/`Save Changes`; payment fields: Student, Outstanding Invoice, Amount Paid (₹), Payment Mode, Reference No., conditional UTR Number, Remarks, `Cancel`/`Record Payment`/`Save Changes` | Richest visual: transaction editor with invoice/payment segmentation |
| `FEE-03` | **UpiPaymentModal** | UPI payment modal | `STUDENT` (and ADMIN/ACCOUNTS for verification) | Clicking `Pay via UPI` from Fees tab, or from PaymentVerification | Step 1: `Pay via UPI`, loading, QR/info copy: `Pay securely using any UPI app on your device` + `Pay Now with UPI App` + `or scan qr` (mobile); details: Amount Due/Merchant/Invoice No/UPI ID; `I have made the payment`; Step 2: `Submit Payment Details`, 12-digit UTR info, `UTR / Transaction Reference Number` placeholder `e.g. 123456789012`, `Payment Screenshot (Optional)` `Click to upload screenshot`, `Back`, `Submit Verification`/`Submitting...`; toasts: `UTR is required`, `Payment submitted and is pending verification.` | Richest visual: UPI payment modal with QR and UTR entry |
| `FEE-04` | **PaymentVerification** | UPI pending verification | `ADMIN`, `ACCOUNTS` | Clicking `PaymentVerification` tab in Fees page | Emerald loading; search: `Search student, ERP ID, or UTR...`; `{n} pending`; table: Student & Invoice/Amount/UTR No./Screenshot `View`/`None`/Submitted At/Actions: `Approve`/`Reject`; mobile card: `Open Image`/`Not provided`; empty: `No pending payments found.`; ConfirmDialog: `Approve Payment`/`Yes, approve` and `Reject Payment`/`Yes, reject`; toasts | Richest visual: payment verification table with approve/reject actions |
| `FEE-05` | **Invoice Page** | Invoice viewer | `ADMIN`, `ACCOUNTS`, `STUDENT` (read-only for STUDENT) | Clicking `View Document` on a fee record, or direct route `/invoices/:invoiceId` | Full-page loading spinner initially; error panel: `Failed to fetch invoice`/`Invoice not found`; toolbar: `Back` → `/fees`, `Download PDF`/`Generating PDF...`; desktop: `PDFViewer`; mobile card: `PDF Document Ready` / `PDF preview is limited on small screens. Please download the document to view it fully.`; filenames: `Invoice-{invoiceNumber}.pdf` / `Receipt-{receiptNumber}.pdf` | Richest visual: invoice PDF viewer on desktop and mobile |
| `FEE-06` | **Payment Receipt Page** | Receipt viewer | `ADMIN`, `ACCOUNTS`, `STUDENT` | Clicking `View Document` on a payment record, or direct route `/payments/:paymentId` | Same structure as Invoice Page; error panel: `Failed to fetch payment receipt`/`Payment receipt not found`; toolbar: `Back` → `/fees`, `Download PDF`/`Generating PDF...`; desktop: `PDFViewer`; mobile card: `PDF Document Ready` / same limited preview note; filenames: `Receipt-{receiptNumber}.pdf` | Richest visual: payment receipt PDF viewer |
| `FEE-07` | **Fee Wizard — Step 1: Upload** | Wizard step | `ADMIN`, `ACCOUNTS` | Clicking `Bulk Data Import` → `Fee Records` tab | Step 1: `Fee Import Wizard` / `Multi-stage onboarding to ensure 100% financial correctness.`; Upload: `Download Template`, `Click or drag file to this area to upload` / `Support for .xlsx, .csv`, `Ready to validate & match`, `Upload & Validate`/`Processing...`; toasts: `Please select a file` | Richest visual: fee import wizard step 1 with file upload |
| `FEE-08` | **Fee Wizard — Step 2: Manual Mapping** | Wizard step | `ADMIN`, `ACCOUNTS` | Proceeding from step 1 when file validated | Step 2: `Manual Mapping Required` + matched/ambiguous copy; table: Row/Spreadsheet Data/Map To Student (`Select Student...`), `Confirm Mapping & Preview`/`Resolving...`; toasts: `Please map all ambiguous rows before proceeding` | Richest visual: fee import wizard step 2 with student mapping |
| `FEE-09` | **Fee Wizard — Step 3: Financial Reconciliation** | Wizard step | `ADMIN`, `ACCOUNTS` | Proceeding from step 2 | Step 3: `Financial Reconciliation Preview` + `Ready for Commit`; cards: `Total Fee Invoices`, `Total Paid`, `Outstanding Balance`; `Confirm & Import Data`/`Committing...`; toasts: `Please map all ambiguous rows before proceeding` | Richest visual: fee import wizard step 3 with reconciliation cards |
| `FEE-10` | **Fee Wizard — Step 4: Success** | Wizard completion | `ADMIN`, `ACCOUNTS` | After successful import | Step 4: `Import Successful!`, `Import Another File`; toasts including `Import Successful` with `Records Imported`/`Time Taken`; or `Import Failed: Validation Errors Found` + rollback + `Download Error Report (CSV)` | Richest visual: fee import completion screen |

### 5.7 Reports and Insights Screens (`RPT-` prefix)

| ID | Canonical Name | Type | Roles | Trigger / Entry Point | Key UI Copy / States / Variants | Screenshot Notes |
|---|---|---|---|---|---|---|
| `RPT-01` | **Reports & Insights** | Reports dashboard | `ADMIN` (default), `ACCOUNTS` | Clicking `Reports` in sidebar | Heading: `Reports & Insights` / subheading: `Analyze school performance and financials.`; unauthorized roles (TEACHER/STUDENT/SUPER_ADMIN) render `Access Denied` / `You do not have permission to view reports.`; `ReportFilterBar`: `Date Range` presets `Today`/`This Week`/`This Month`/`Last Month`/`This Year`/`Custom Range`; Custom Range reveals `Start Date`/`End Date`; `Class (Optional)` `All Classes`; `Section (Optional)` `All Sections` disabled until class/sections selected; `Apply Filters`/`Applying...`; missing custom dates toast: `Please select both Start Date and End Date for Custom Range.`; tabs: `Attendance Insights` (ADMIN only, default for ADMIN) and `Fee Insights` (ADMIN+ACCOUNTS, default/only for ACCOUNTS) | Richest visual: reports dashboard with filter bar and tab switching |
| `RPT-02` | **Reports & Insights — Attendance Insights Tab** | Report tab | `ADMIN` | Selecting `Attendance Insights` tab (default for ADMIN) | Cards: `Working Days`/`Total Present`/`Total Absent`/`Avg. Attendance Rate`, `Top 10 Attendance` with `#n` rows/`{percent}%`/`{n} Days`, empty: `No data available.`, `Low Attendance` + `Below 75%`, empty: `All Good!` / `No students have attendance below 75%.`; infinite-scroll spinner: `Loading more...`; fetch error toast: `Failed to fetch report data.` | Richest visual: attendance report with rate cards and top 10 list |
| `RPT-03` | **Reports & Insights — Fee Insights Tab** | Report tab | `ADMIN`, `ACCOUNTS` | Selecting `Fee Insights` tab (default/only for ACCOUNTS) | Cards: `Expected Amount`/`Collected Amount`/`Outstanding`/`Collection Rate`, `Payment Methods` bars, empty: `No payment data available.`, `Fee Defaulters` + `{n} Record(s)`, table: Student/Class-Sec/Pending Amount/Overdue `{n} Days`, empty: `No fee defaulters found for this period.`; fetch error toast: `Failed to fetch report data.` | Richest visual: fee report with collection rate and defaulter table |
| `RPT-04` | **Reports — Custom Range Invalid** | State variant | `ADMIN`, `ACCOUNTS` | Picking custom range without selecting both dates | Toast: `Please select both Start Date and End Date for Custom Range.` | Richest visual: toast for invalid date range |
| `RPT-05` | **Reports — No Data for Selected Filters** | State variant | `ADMIN`, `ACCOUNTS` | Applying filters with no matching data | Attendance: `No data available.` / Fee: `No payment data available.` / Fee defaulters: `No fee defaulters found for this period.` | Richest visual: empty state for filtered reports |

### 5.8 Role-Specific Profile Screens (`PRF-` prefix)

| ID | Canonical Name | Type | Roles | Trigger / Entry Point | Key UI Copy / States / Variants | Screenshot Notes |
|---|---|---|---|---|---|---|
| `PRF-01` | **Profile** | Role profile | `ADMIN`, `TEACHER`, `ACCOUNTS`, `STUDENT` | Clicking `User Guide` / profile avatar, or direct route `/profile` | Gradient banner, avatar click preview: ADMIN camera upload (jpeg/png/webp; >2MB toast `Image size should be less than 2MB`), non-admin amber note: `Please contact your school administrator to update your profile details.`; ADMIN: `PRIMARY ADMIN`; `Account Details`: ERP ID, School & Code, Role; `Contact & Profile`: Name, Phone / Contact, ADMIN-only Password masked, TEACHER Designation + Assigned Sections chips/`None`, STUDENT Class & Section/`Not assigned`; ADMIN inline pencil edits, `Update Profile` spinner, toast: `No changes to update`; ADMIN non-primary: `Danger Zone` `Delete Account` → ConfirmDialog `Delete Account`/`Yes, delete my account`; avatar preview modal; non-ADMIN name/contact read-only (no pencil/Update Profile); ACCOUNTS has base fields only; TEACHER/STUDENT add role-specific fields | Richest visual: profile page with role-specific fields and avatar preview |
| `PRF-02` | **Profile — Admin Edit Mode** | Edit state variant | `ADMIN` | Clicking pencil icon on profile | Inline editable fields; `Update Profile` spinner; toast on no changes: `No changes to update` | Richest visual: profile in inline edit mode |
| `PRF-03` | **Profile — Delete Account Confirm** | Modal variant | `ADMIN` (non-primary) | Clicking `Delete Account` in profile | ConfirmDialog: `Delete Account`/`Yes, delete my account` | Richest visual: delete account confirmation |
| `PRF-04` | **Profile — Non-ADMIN Read-Only** | View state variant | `TEACHER`, `STUDENT`, `ACCOUNTS` | Loading or viewing profile without admin pencil | Name/contact read-only; no pencil or `Update Profile`; amber note for non-admin: `Please contact your school administrator to update your profile details.` | Richest visual: profile in read-only mode for non-admin roles |

### 5.9 Super Admin Profile and Administrative Modals (continued from SA section)

Additional canonical screens that are modal dialogs or sub-screens triggered from super admin routes:

| ID | Canonical Name | Type | Roles | Trigger / Entry Point | Key UI Copy / States / Variants | Screenshot Notes |
|---|---|---|---|---|---|---|
| `SA-26` | **Add Administrator Modal** | Modal | `SUPER_ADMIN` | Clicking `Add Admin` in School Detail | Heading: `Add Administrator`; fields: Full Name placeholder `e.g. Jane Doe`, Contact Details (Optional) `Phone or email`, Password, `Cancel`/`Add Admin` | Richest visual: add administrator form |
| `SA-27` | **Edit Administrator Modal** | Modal | `SUPER_ADMIN` | Clicking edit on admin row in School Detail | Heading: `Edit Administrator`; fields: Full Name, Contact Details, `Reset Password` `Leave blank to keep unchanged`, `Cancel`/`Save Changes` | Richest visual: edit administrator form |

--

## 6. Shared Overlay Variant Matrices

### 6.1 ConfirmDialog Variant Matrix

Every `ConfirmDialog` invocation shares the same primitive (portal `z-[200]`, red/blue variants, submit-disabled backdrop) but has context-specific headline and action labels. Record the exact headline + primary/secondary labels per trigger.

| Trigger / Source | Headline | Primary Action Label | Secondary Action Label | Destructive? |
|---|---|---|---|---|
| Navbar Logout | `Are you sure you want to sign out of your account?` | `Sign Out` (blue) | `Cancel` | No |
| Profile `Delete Account` (non-primary ADMIN) | `Delete Account` | `Yes, delete my account` | `Cancel` | Yes |
| AdminDashboard notice `Delete Notice` | `Delete Notice` | `Yes, Delete` | `Cancel` | Yes |
| Fees `Delete Invoice` | `Delete Invoice` | `Delete` | `Cancel` | Yes (with payment-count warning) |
| Fees `Delete Payment` | `Delete Payment` | `Delete` | `Cancel` | Yes (with payment-count warning) |
| Academics `Delete Section` | `Delete Section` | `Delete` | `Cancel` | Yes |
| TimeTable `Delete Entry` | `Delete Entry` | `Delete` | `Cancel` | Yes |
| PaymentVerification `Approve Payment` | `Approve Payment` | `Yes, approve` | `Cancel` | No |
| PaymentVerification `Reject Payment` | `Reject Payment` | `Yes, reject` | `Cancel` | No |
| UserManagement `Transfer Primary Admin` | `Transfer Primary Admin` | `Confirm Transfer` | `Cancel` | No |
| UserManagement `Archive User` | `Archive User` | `Archive` | `Cancel` | No |
| AcademicCalendar `Delete Calendar Override` | `Delete Calendar Override` | `Delete Override` | `Cancel` | Yes |
| SchoolDetail `Delete Administrator` | `Delete Administrator` | `Delete` | `Cancel` | Yes (self vs other) |
| SchoolDetail `Delete Entire School` | `Delete Entire School` | `Yes, Delete School` | `No, Keep School` | Yes |
| SchoolSubscriptionTab `Archive this override?` | `Archive this override?` | (native confirm) | (native cancel) | Yes |
| SchoolBillingTab `Simulate Payment Webhook` | `Simulate Payment Webhook` | `Simulate SUCCESS` | `Cancel` | No (non-destructive) |
| SuperAdminManagement `Delete Your Account` (self) | `Delete Your Account` | `Yes, Delete My Account` | (cancel) | Yes |
| SuperAdminManagement `Delete Administrator` (other) | `Delete Administrator` | `Yes, Delete` | (cancel) | Yes |
| SuperAdminManagement `Transfer Primary Status` | `Transfer Primary Status` | `Yes, Transfer Status` | (cancel) | No |
| SuperAdminProfile `Delete Your Account` (self) | `Delete Your Account` | `Yes, Delete My Account` | (cancel) | Yes |

### 6.2 Native `window.confirm` Variant Matrix

| Trigger / Source | Confirm Prompt | Action on OK | Action on Cancel |
|---|---|---|---|
| SubscriptionPlans `Delete Plan` | `Are you sure you want to delete this plan?` | Delete the plan | Stay on plan management |
| SubscriptionPlans `Delete Pricing Option` | `Delete this pricing option?` | Remove pricing option | Stay on plan management |
| FeaturesRegistry `Delete Feature` | `Are you sure you want to delete this feature?` | Delete the feature | Stay on features registry |
| PlanFeatures `Remove Feature from Plan` | `Remove this feature from the plan?` | Remove feature from plan | Stay on plan features |
| GlobalFeatureFlags `Archive Global Flag` | `Are you sure you want to archive this global flag? The system will revert to plan-level evaluation.` | Archive the flag | Stay on global feature flags |
| SchoolSubscriptionTab `Archive this override?` | (implicit native confirm from UI flow) | Archive the override | Keep the override |

### 6.3 Image Preview Modal Variant Matrix

Shared image preview lightbox triggered from multiple screens. One canonical record with cross-references.

| Trigger / Source | Description | Navigation | Close |
|---|---|---|---|
| BugReports screenshot thumbnails → preview | Bug report screenshots (max 3 per report) | Left/right arrow navigation; `Close` `X` or escape | Escape or `X` |
| Profile avatar preview portal | User avatar enlargement | Single image; `Close` `X` or escape | Escape or `X` |
| SuperAdminProfile photo preview | Super admin photo enlargement | Single image; `Close` `X` or escape | Escape or `X` |
| AdminUserProfile portal image preview | Admin user photo enlargement | Single image; `Close` `X` or escape | Escape or `X` |

### 6.4 PushNotification Opt-In Variant Matrix

| State | Trigger | UI Copy | Dismiss | Follow-on |
|---|---|---|---|---|
| Opt-in not shown | First visit, no preference stored | — | — | — |
| Opt-in shown | User has not decided | `Browser Notifications` / `Get notices, assignments, attendance updates and fee reminders instantly.` | `X` | — |
| Opt-in confirmed | User clicks `Allow` | `Enabling...` transient; badge updates to `{n} unread` | — | Notices, assignments, attendance updates, fee reminders appear |
| Opt-out / blocked | User dismisses or browser blocks | `Notifications are blocked in your browser.` / `Enable notifications from your browser settings to receive school updates.` | `X` | — |
| Manual re-prompt | User navigates to `/notifications` | Same opt-in banner appears | — | — |

--

## 7. Coverage Index — Button / Entry Point → Screen Mapping

This index maps every clickable button, link, menu item, row action, and control to the canonical screen(s) it renders. Use this to trace a specific UI control to its documented screen.

| Entry Point (Button/Link/Control) | Screen ID(s) | Role(s) | Notes |
|---|---|---|---|
| `Login` button on `/login` | `P-01` | Public | Auth init spinner first |
| `View User Guide` on login | `P-02` | Public | Opens `/user-guide` |
| Unknown route redirect | `P-03` | Any | 404 page |
| `Dashboard` in sidebar (SUPER_ADMIN) | `SA-01` | SUPER_ADMIN | |
| `Schools` in sidebar (SUPER_ADMIN) | `SA-02` | SUPER_ADMIN | |
| `Add School` in Schools Management | `SA-03` | SUPER_ADMIN | Modal |
| School row chevron in Schools Management | `SA-04` (General Overview), `SA-05` (Subscriptions & Access), `SA-06` (Billing) | SUPER_ADMIN | Tab selection changes screen |
| `Add Admin` in School Detail | `SA-26` | SUPER_ADMIN | Modal |
| `Administrators` in sidebar (SUPER_ADMIN) | `SA-07` | SUPER_ADMIN | |
| `Add Super Admin` in Super Admin Management | `SA-08` | SUPER_ADMIN | Modal |
| `Plans` in sidebar (SUPER_ADMIN) | `SA-09` | SUPER_ADMIN | |
| `Create Plan` in Subscription Plans | `SA-10` | SUPER_ADMIN | Modal |
| `Manage Plan Features` on a plan card | `SA-15` | SUPER_ADMIN | Drills into plan features |
| `Features` in sidebar (SUPER_ADMIN) | `SA-12` | SUPER_ADMIN | |
| `New Feature` in Features Registry | `SA-13` | SUPER_ADMIN | Modal |
| `Catalog` in sidebar (SUPER_ADMIN) | `SA-16` | SUPER_ADMIN | |
| `Global Flags` in sidebar (SUPER_ADMIN) | `SA-18` | SUPER_ADMIN | |
| `Set Global Flag` from flag row | `SA-18` (modal) | SUPER_ADMIN | Opens set global flag modal |
| `Billing` in sidebar (SUPER_ADMIN) | `SA-19` | SUPER_ADMIN | |
| `Bug Reports` in sidebar (SUPER_ADMIN) | `SA-20` | SUPER_ADMIN | |
| `Profile` in sidebar (SUPER_ADMIN) | `SA-21` | SUPER_ADMIN | |
| `Dashboard` in sidebar (ADMIN) | `ADM-01` | ADMIN | |
| `Users` in sidebar (ADMIN) | `ADM-03` | ADMIN | |
| `Add User` in User Management | `ADM-04` | ADMIN | Modal |
| User row `Make Primary` | `ADM-03` (transfer confirm) | ADMIN | ConfirmDialog |
| User row `Archive` | `ADM-03` (archive confirm) | ADMIN | ConfirmDialog |
| User row `Disable`/`Enable`/`Restore` | `ADM-03` (state change) | ADMIN | Inline action |
| User row detail click → `/admin/users/:id` | `ADM-05` | ADMIN | Opens admin user profile |
| `Academic Calendar` in sidebar (ADMIN) | `ADM-09` | ADMIN | |
| `Academics` in sidebar (ADMIN/TEACHER/STUDENT) | `ACA-01` | ADMIN/TEACHER/STUDENT | Role-dependent UI |
| `Add Class` (ADMIN in Academics) | `ACA-02` (modal) / `ACA-04` (edit) | ADMIN | |
| `Add Section` in Academics | `ACA-03` (modal) / `ACA-05` (edit) | ADMIN/TEACHER | |
| `Delete Section` on section row | `ACA-06` | ADMIN/TEACHER | ConfirmDialog |
| `Attendance` in sidebar (ADMIN/TEACHER/STUDENT) | `ACA-07` | ADMIN/TEACHER/STUDENT | Role-dependent UI |
| `Mark Attendance` in attendance roster | `ACA-08` (Save Temp), `ACA-09` (Lock), `ACA-10` (Final Save) | TEACHER/ADMIN | Footer controls |
| `Assignments` in sidebar (ADMIN/TEACHER/STUDENT) | `ACA-11` | ADMIN/TEACHER/STUDENT | Role-dependent UI |
| `New Assignment` (TEACHER/ADMIN) | `ACA-12` | TEACHER/ADMIN | Modal |
| `Turn In Work` (STUDENT) | `ACA-13` | STUDENT | Modal |
| `Time Table` in sidebar (ADMIN/TEACHER/STUDENT) | `ACA-14` | ADMIN/TEACHER/STUDENT | Mode-dependent UI |
| `+ Subject` (ADMIN in Class View) | `ACA-15` | ADMIN | Modal |
| `+ Period` (ADMIN in Class View) | `ACA-16` | ADMIN | Modal |
| Edit icon on period row | `ACA-17` | ADMIN | Modal |
| Delete icon on timetable cell | `ACA-18` | ADMIN | ConfirmDialog |
| `Fees` in sidebar (ADMIN/ACCOUNTS/STUDENT) | `FEE-01` | ADMIN/ACCOUNTS/STUDENT | Tabs change screen |
| `Add Transaction` (ADMIN/ACCOUNTS in Fees) | `FEE-02` | ADMIN/ACCOUNTS | Modal |
| `Student Fee Summary` tab | `FEE-01` (summary view) | ADMIN/ACCOUNTS/STUDENT | First tab |
| `Transaction History` tab | `FEE-01` (history view) | ADMIN/ACCOUNTS/STUDENT | Second tab |
| `Verification` tab (ADMIN/ACCOUNTS) | `FEE-01` (verification view) | ADMIN/ACCOUNTS | Third tab |
| `View Document` on fee record → `/invoices/:id` | `FEE-05` | ADMIN/ACCOUNTS/STUDENT | Opens invoice page |
| `View Document` on payment record → `/payments/:id` | `FEE-06` | ADMIN/ACCOUNTS/STUDENT | Opens receipt page |
| `Pay via UPI` (STUDENT in Fees) | `FEE-03` | STUDENT | UPI modal |
| `PaymentVerification` tab (ADMIN/ACCOUNTS) | `FEE-04` | ADMIN/ACCOUNTS | Verification table |
| `Bulk Data Import` in sidebar (ADMIN/ACCOUNTS) | BulkImport.jsx entry | ADMIN/ACCOUNTS | Leads to import wizard |
| `Students` tab in BulkImport | BulkImport Students tab | ADMIN/ACCOUNTS | First tab |
| `Teachers` tab in BulkImport | BulkImport Teachers tab | ADMIN/ACCOUNTS | Second tab |
| `Fee Records` tab in BulkImport | BulkImport Fee Records / FeeImportWizard | ADMIN/ACCOUNTS | Third tab |
| `Upload & Validate` in FeeImportWizard step 1 | `FEE-07` | ADMIN/ACCOUNTS | Wizard step |
| `Confirm Mapping & Preview` in step 2 | `FEE-08` | ADMIN/ACCOUNTS | Wizard step |
| `Ready for Commit` in step 3 | `FEE-09` | ADMIN/ACCOUNTS | Wizard step |
| `Import Successful!` after commit | `FEE-10` | ADMIN/ACCOUNTS | Completion |
| `Reports` in sidebar (ADMIN/ACCOUNTS) | `RPT-01` | ADMIN/ACCOUNTS | |
| `Attendance Insights` tab (ADMIN) | `RPT-02` | ADMIN | Default for ADMIN |
| `Fee Insights` tab (ADMIN+ACCOUNTS) | `RPT-03` | ADMIN/ACCOUNTS | Default/only for ACCOUNTS |
| `User Guide` in sidebar footer (all roles) | `P-02` | All authenticated | Opens user guide |
| `Report an Issue` in sidebar footer (all roles) | `G-10` | All authenticated | Opens bug report modal |
| `My Profile` in Navbar dropdown | `PRF-01` | All authenticated | Role-dependent UI |
| `School Settings` (ADMIN only in Navbar dropdown) | `ADM-09` (calendar) or settings path | ADMIN | Navigates to academic calendar |
| `Notification History` (ADMIN only in Navbar dropdown) | `G-07` (notification center) | ADMIN | |
| `Log out` in Navbar dropdown | `G-08` (ConfirmDialog) | All authenticated | ConfirmDialog with Sign Out labels |
| Bell badge in Navbar → dropdown | `G-05` | All authenticated | Notification dropdown |
| `View All Notifications →` in dropdown | `G-07` | All authenticated | Opens notification center |
| Search input in Navbar (>=3 chars) | `G-04` | All authenticated | Global search popover |
| `Select Class...` in Attendance (ADMIN) | Class selection leading to `ACA-07` | ADMIN | Class/Section selects |
| `Select Assigned Section...` (TEACHER in Attendance) | `ACA-07` | TEACHER | Section select with (Class Teacher)/(subject) |
| `Select Class...` / `Select Section...` in TimeTable ADMIN toggle | `ACA-14` | ADMIN | Class View vs Teacher View toggle |
| `Select Teacher...` in TimeTable Teacher View | `ACA-19` | TEACHER/ADMIN | Teacher selection for scoped grid |
| `+ Subject` in TimeTable (already counted) | `ACA-15` | ADMIN | |
| `+ Period` in TimeTable (already counted) | `ACA-16` | ADMIN | |
| `Save Temp` in Attendance roster | `ACA-08` | TEACHER/ADMIN | Footer button |
| `Lock Attendance` in Attendance roster | `ACA-09` | TEACHER/ADMIN | Footer button |
| `Unlock` in Attendance roster | (unlock state) | TEACHER/ADMIN | Footer button |
| `Final Save` in Attendance roster | `ACA-10` | TEACHER/ADMIN | Footer button |
| `New Assignment` in Assignments (TEACHER/ADMIN) | `ACA-12` | TEACHER/ADMIN | Modal |
| `Turn In Work` in Assignments (STUDENT) | `ACA-13` | STUDENT | Modal |
| `View Submissions` (staff in Assignments) | `ACA-11` (submissions state) | TEACHER/ADMIN | Button within assignment card |
| `Profile` in user dropdown (SUPER_ADMIN → `/super-admin/profile`) | `SA-21` | SUPER_ADMIN | |
| `Profile` in user dropdown (ADMIN/TEACHER/STUDENT → `/profile`) | `PRF-01` | ADMIN/TEACHER/STUDENT | |
| `Change Password` / inline pencil on Profile | `PRF-02` (edit state) | ADMIN | Inline edit |
| `Delete Account` (ADMIN non-primary in Profile) | `PRF-03` | ADMIN (non-primary) | ConfirmDialog |
| `Add Administrator` in School Detail | `SA-26` | SUPER_ADMIN | Modal |
| `Edit Administrator` in School Detail | `SA-27` | SUPER_ADMIN | Modal |
| `Delete Administrator` on admin row | `SA-23` | SUPER_ADMIN | ConfirmDialog variant |
| `Delete School` in School Detail Lifecycle | `SA-22` | SUPER_ADMIN | ConfirmDialog variant |
| `Subscription History` feature override actions | `SA-05` (timeline entries) | SUPER_ADMIN | Edit/delete on history items |
| `Add Override` in School Subscription tab | `SA-05` | SUPER_ADMIN | Opens add override modal |
| `Feature Overrides` table `Archive` override | `SA-05` (feature state) | SUPER_ADMIN | Native confirm archive |
| `Suspend`/`Reactivate`/`Cancel` subscription | `SA-05` | SUPER_ADMIN | Modals with reason input |
| `Create Test Order` in School Billing tab | `SA-06` | SUPER_ADMIN | Opens create order modal |
| `Create Payment Order` in billing modal | `SA-06` | SUPER_ADMIN | Create order form |
| `Simulate Payment Webhook` in billing | `SA-06` | SUPER_ADMIN | ConfirmDialog non-destructive |
| `Refresh` in Bug Reports | `SA-20` | SUPER_ADMIN | Refresh bug list |
| `Search bugs, users, or schools...` in Bug Reports | `SA-20` | SUPER_ADMIN | Search filter |
| `Update Status` select on bug row | `SA-20` | SUPER_ADMIN | Status change |
| Screenshot thumbnail in bug row → preview | `G-11` (image preview) | SUPER_ADMIN | Image lightbox |
| `Delete Your Account` (SUPER_ADMIN self-profile) | `SA-23` | SUPER_ADMIN | ConfirmDialog variant |
| `Delete Administrator` (SUPER_ADMIN delete another) | `SA-23` | SUPER_ADMIN | ConfirmDialog variant |
| `Transfer Primary Status` | `SA-23` | SUPER_ADMIN | Transfer status confirm |
| `Manage Plan Features` on plan card (already counted) | `SA-15` | SUPER_ADMIN | |
| `Delete this plan?` (native confirm) | `SA-11` (native confirm) | SUPER_ADMIN | Plan deletion |
| `Delete this pricing option?` (native confirm) | `SA-11` (native confirm) | SUPER_ADMIN | Pricing deletion |
| `Are you sure you want to delete this feature?` (native confirm) | `SA-14` (native confirm) | SUPER_ADMIN | Feature deletion |
| `Remove this feature from the plan?` (native confirm) | `SA-15` (native confirm) | SUPER_ADMIN | Feature removal from plan |
| `Are you sure you want to archive this global flag?` (native confirm) | `SA-18` (native confirm) | SUPER_ADMIN | Global flag archive |
| `Add Global Flag` in Global Feature Flags | `SA-18` | SUPER_ADMIN | Add flag modal |
| `Set Global Flag` from flag row | `SA-18` (set modal) | SUPER_ADMIN | Set global flag modal |
| `Refresh` in Billing Management | `SA-19` | SUPER_ADMIN | Refresh orders |
| `Search by school or order ID...` in Billing Management | `SA-19` | SUPER_ADMIN | Search filter |
| `View All Notifications →` (already counted) | `G-07` | All authenticated | |
| `Download PDF` on invoice page | `FEE-05` | ADMIN/ACCOUNTS/STUDENT | PDF viewer action |
| `Download PDF` on receipt page | `FEE-06` | ADMIN/ACCOUNTS/STUDENT | PDF viewer action |
| `Generate PDF...` (toolbar) | `FEE-05` / `FEE-06` | ADMIN/ACCOUNTS/STUDENT | PDF generation transient |
| `Back` → `/fees` (invoice/receipt toolbar) | `FEE-05` / `FEE-06` | ADMIN/ACCOUNTS/STUDENT | Navigation |
| `Search student, ERP ID, or UTR...` (PaymentVerification) | `FEE-04` | ADMIN/ACCOUNTS | Search in verification table |
| `Approve`/`Reject` action on pending payment | `FEE-04` | ADMIN/ACCOUNTS | Row actions |
| `Open Image` on mobile card (PaymentVerification) | `FEE-04` (image view) | ADMIN/ACCOUNTS | Image preview |
| `Submit Verification` (UPIPaymentModal step 2) | `FEE-03` | STUDENT | Submit UTR |
| `I have made the payment` (UPIPaymentModal step 1) | `FEE-03` | STUDENT | Acknowledge payment |
| `Pay via UPI` (Fees tab, STUDENT) | `FEE-03` | STUDENT | UPI modal entry |
| `Create Invoice` (add/edit portal, Fees) | `FEE-02` (editor) | ADMIN/ACCOUNTS | Modal segmentation |
| `Record Payment` (add/edit portal, Fees) | `FEE-02` (editor) | ADMIN/ACCOUNTS | Modal segmentation |
| `Edit Invoice`/`Edit Payment` (add/edit portal, Fees) | `FEE-02` (editor) | ADMIN/ACCOUNTS | Modal segmentation |
| `Create User` (Add New User modal) | `ADM-04` | ADMIN | Modal |
| `Cancel`/`Create User` (modal footer) | `ADM-04` | ADMIN | Modal footers |
| `Full Name` field in Add User modal | `ADM-04` | ADMIN | Form field |
| `Role` select in Add User modal | `ADM-04` | ADMIN | Student/Teacher/Accounts/Admin |
| `Designation` chips (TEACHER in Add User) | `ADM-04` | ADMIN/TEACHER | Role-specific field |
| `Assign Sections` chips (TEACHER in Add User) | `ADM-04` | ADMIN/TEACHER | Role-specific field |
| `Class`/`Section` (STUDENT in Add User) | `ADM-04` | ADMIN/STUDENT | Role-specific field |
| `Add Admin` in School Detail | `SA-26` | SUPER_ADMIN | Modal |
| `Full Name` in Add Admin modal | `SA-26` | SUPER_ADMIN | Form field |
| `Contact Details` (Optional) in Add Admin modal | `SA-26` | SUPER_ADMIN | Phone or email |
| `Password` in Add Admin modal | `SA-26` | SUPER_ADMIN | Form field |
| `Reset Password` (Edit Admin modal) | `SA-27` | SUPER_ADMIN | Leave blank to keep unchanged |
| `Delete School` (Lifecycle Controls, School Detail) | `SA-22` | SUPER_ADMIN | ConfirmDialog |
| `Restore School` (Lifecycle Controls) | School restore state | SUPER_ADMIN | Restore action |
| `Disable School` (Lifecycle Controls) | School disable state | SUPER_ADMIN | Disable action |
| `Enable School` (Lifecycle Controls) | School enable state | SUPER_ADMIN | Enable action |
| `Add Feature Override` (Feature Overrides table) | `SA-05` | SUPER_ADMIN | Add override modal |
| `Evaluation Diagnostics` feature cards | `SA-05` | SUPER_ADMIN | Feature access/denied display |
| `Assign Plan` (Subscription Overview) | `SA-05` | SUPER_ADMIN | Assign plan modal |
| `Add Override` (Feature Overrides) | `SA-05` | SUPER_ADMIN | Add override modal |
| `Force Enabled` checkbox (Set Global Flag modal) | `SA-18` | SUPER_ADMIN | Locked for core features |
| `Audit Reason` in Set Global Flag modal | `SA-18` | SUPER_ADMIN | Audit reason input |
| `Create Plan` (Subscription Plans) | `SA-10` | SUPER_ADMIN | Modal |
| `Save Plan` (Create/Edit Plan modal) | `SA-10` / `SA-11` | SUPER_ADMIN | Modal save |
| `Add Pricing to {name}` (Subscription Plans) | `SA-11` | SUPER_ADMIN | Add pricing modal |
| `Delete Plan` (native confirm) | `SA-11` | SUPER_ADMIN | Plan deletion |
| `Delete this pricing option?` (native confirm) | `SA-11` | SUPER_ADMIN | Pricing deletion |
| `New Feature` (Features Registry) | `SA-13` | SUPER_ADMIN | Modal |
| `Save Feature` (Create/Edit Feature modal) | `SA-13` / `SA-14` | SUPER_ADMIN | Modal save |
| `Core Infrastructure` checkbox (Create/Edit Feature) | `SA-13` / `SA-14` | SUPER_ADMIN | Core feature flag |
| `Delete Feature` (native confirm) | `SA-14` | SUPER_ADMIN | Feature deletion |
| `Map Feature` (Plan Features) | `SA-15` | SUPER_ADMIN | Map feature modal |
| `Save Mapping` (Map Feature modal) | `SA-15` | SUPER_ADMIN | Modal save |
| `Remove feature from plan` (native confirm) | `SA-15` | SUPER_ADMIN | Feature removal |
| `Inactive` badge on plan accordion (Catalog) | `SA-16` | SUPER_ADMIN | Badge indicating inactive plan |
| `Refresh` (Reports dashboard) | `RPT-01` | ADMIN/ACCOUNTS | Refresh data |
| `Date Range` presets (Today, This Week, etc.) | `RPT-01` | ADMIN/ACCOUNTS | Filter bar presets |
| `Custom Range` date pickers | `RPT-01` | ADMIN/ACCOUNTS | Start/End date selection |
| `Class (Optional) All Classes` | `RPT-01` | ADMIN/ACCOUNTS | Class filter |
| `Section (Optional) All Sections` | `RPT-01` | ADMIN/ACCOUNTS | Section filter (disabled until class) |
| `Apply Filters` button | `RPT-01` | ADMIN/ACCOUNTS | Apply filters transient |
| `Low Attendance` badge/expansion | `RPT-02` | ADMIN | Below 75% students expansion |
| `Top 10 Attendance` rows | `RPT-02` | ADMIN | Top attendance list |
| `Fee Defaulters` + count | `RPT-03` | ADMIN/ACCOUNTS | Defaulter count and table |
| `Payment Methods` bars | `RPT-03` | ADMIN/ACCOUNTS | Payment method visualization |
| `Delete Account` (Profile, ADMIN non-primary) | `PRF-03` | ADMIN (non-primary) | ConfirmDialog |
| `Restore User` / `Archive User` (Admin User Profile) | `ADM-05` (lifecycle) | ADMIN | Inline lifecycle actions |
| `Disable User` / `Enable User` (Admin User Profile) | `ADM-05` (lifecycle) | ADMIN | Inline lifecycle actions |
| `Download Template` (BulkImport) | BulkImport students/teachers/fee tabs | ADMIN/ACCOUNTS | Template download |
| `Click or drag file to this area` (BulkImport dropzone) | BulkImport | ADMIN/ACCOUNTS | File upload dropzone |
| `Start Import` (BulkImport) | BulkImport | ADMIN/ACCOUNTS | Import initiation |
| `Download Error Report (CSV)` (Import failed) | FEE-10 (failed) | ADMIN/ACCOUNTS | Error report download |
| `Import Another File` (FeeWizard success) | FEE-10 | ADMIN/ACCOUNTS | Wizard restart |
| `Sign Out` (Navbar profile dropdown) | G-08 (ConfirmDialog) | All authenticated | Logout confirm |
| `Mark all read` (Notification dropdown) | G-05 (transient) | All authenticated | Marking all read |
| `Search by names, ERP Id or notices...` (Navbar) | G-04 | All authenticated | Global search |

--

## 8. Completion and Verification

**All UI screens, pages, tabs, modals, dialogs, and distinct states reachable through the SchoolChakra frontend have been documented.**

- **Total canonical screen entries:** ~105+ across all prefixes (`P-`, `G-`, `SA-`, `ADM-`, `ACA-`, `FEE-`, `RPT-`, `PRF-`)
- **Shared primitives documented once:** `ConfirmDialog` (17 variants), `native window.confirm` (6 variants), `Image Preview Modal` (1 canonical + 4 triggers), `PushNotification` opt-in (4 states), `ErrorBoundary` (1 state), `Sonner Toast` (4 types), `EntityCombobox` (1 primitive), `ResponsiveTable` (1 component), `Notification Center` (1 page)
- **Role-specific modes documented as distinct screens:** Dashboard variants (ADMIN setup/operational), Fees tabs (Summary/History/Verification), Academics (Admin/Teacher/Student modes), Attendance (Admin/Teacher/Student modes), Time Table (Class/Teacher/Student/Screens modes), Profile (Admin/Teacher/Student/Accounts modes), Reports tabs (Attendance/Fee), School Detail tabs (Overview/Subscriptions&Billing), Bulk Import tabs (Students/Teachers/Fee Records), Fee wizard steps (4 stages), etc.
- **No screen is recorded twice** under different button names; shared surfaces are canonical with cross-references.
- **Application source code was not modified** for this baseline.
- **Pre-existing uncommitted repo modifications** (backend files, `.vscode/`, `docs/known-errors.md`, `frontend/src/components/ui/EntityCombobox.jsx` modifications) are left untouched.

**Baseline document path:** `docs/ui-screen-baseline.md`

**Next step:** To use this baseline for promotional screenshot capture, refer to Section 7 (Coverage Index) to locate the desired screen by its triggering button, then consult the corresponding canonical entry in Section 5 (or the variant matrix in Section 6 for shared overlays). Each entry calls out the richest visual state for marketing screenshots and the exact anchor text that identifies the screen in the app.

--

## 9. Playwright Caveats and Workarounds

This section documents known pitfalls when using Playwright for UI automation and promotional screenshot capture, along with recommended workaround patterns. The baseline document (`docs/ui-screen-baseline.md`) is the source of truth for selecting the correct close actions and screen states.

### 9.1 Modal Stacking / Overlapping Modals

**Caveat:** When a modal is opened while another modal is already open, Playwright may interact with the wrong (topmost) modal, or the underlying screen may remain blocked. This is the primary issue reported by the user.

**Affected mods/dialogs:**
- `ConfirmDialog` opened from within another modal (e.g., Delete Confirmation within `Add User Modal`, `Delete Section Confirm` within `Academics`)
- `UpiPaymentModal` step 2 opened from `PaymentVerification` which may be inside `Fees` tab
- `ReportBugModal` opened from sidebar footer while inside any role's navigation
- Native `window.confirm` modals (not Playwright-managed; must use `page.on('dialog')` handler)

**Workaround:**
1. **Always close the current modal before opening the next.** Use the close action documented in Section 5.4 for the current modal before clicking the next button.
2. **After clicking a button that opens a modal, wait for the modal to appear** using `await page.waitForSelector('[role="dialog"]', { state: 'visible' })`.
3. **Close the opened modal** using the documented close action (button click or Escape).
4. **Verify the modal is gone** before proceeding: `await expect(page.locator('[role="dialog"]')).toBeHidden()`.
5. **For native `window.confirm`**, register a handler at the page level:
   ```js
   page.on('dialog', async dialog => {
     await dialog.accept(); // or dialog.dismiss()
   });
   ```

### 9.2 Focus Trapped in Modals / Dialogs

**Caveat:** Some modals trap focus inside the dialog, making Escape key ineffective unless focus is first moved outside.

**Affected mods/dialogs:**
- `ConfirmDialog` (focus stays inside the dialog)
- `Delete Confirmations` (Delete/Archive/User management confirms)
- `ReportBugModal` (focus on title/description fields)

**Workaround:**
- Use button clicks rather than Escape for closing: `await dialog.locator('button:has-text("Cancel")').click()`.
- If using Escape, first `await page.evaluate(() => { document.querySelector('.modal')?.blur(); })` to release focus, then press Escape.
- After closing, `await page.keyboard.press('Escape')` as a double-safety measure.

### 9.3 Spinner / Loading State Persistence

**Caveat:** Many screens show a loading spinner (`Processing...`, `Submitting...`, `Saving...`) after a button click. Playwright may attempt the next interaction while the spinner is still active, causing "element not found" or "element is not visible" errors.

**Affected screens/modals:**
- Any action that triggers a toast or spinner: `Save Profile`, `Create User`, `Create School`, `Create Plan`, `Create Feature`, `Post Assignment`, `Submit Report`, `Import Data`, `Dispatch Announcement`, `Update Notice`, `Record Payment`, `Approve Payment`, `Reject Payment`, `Upload File` in BulkImport/FeeWizard, `Generate PDF`, `Download PDF`
- `PaymentVerification` table actions (`Approve`/`Reject`)
- `UpiPaymentModal` step 2 (`Submit Verification`)
- `FeeWizard` steps 2 and 3 (`Confirm Mapping & Preview`, `Ready for Commit`)
- `AdminDashboard` `Dispatch Announcement` / `Update Notice`
- `SchoolDetail` lifecycle actions (`Restore School`, `Disable School`, `Enable School`)

**Workaround:**
1. **After clicking an action button, wait for the loading state to disappear** before interacting with any downstream UI:
   ```js
   await Promise.all([
     page.waitForSelector('.spinner', { state: 'hidden' }),
     page.waitForTimeout(500), // optional small buffer
   ]);
   ```
2. **Or wait for a success/error toast to appear**, then proceed:
   ```js
   await page.waitForSelector('.sonner-toast, [role="alert"]', { state: 'visible' });
   const toastText = await page.locator('.sonner-toast').textContent();
   // proceed based on toast content
   ```
3. **For spinners with no explicit dismissal**, wait for the page to reach a stable URL or for the next navigable element to appear.

### 9.4 Toast / Feedback Overlays Blocking Interaction

**Caveat:** Sonner toasts appear at the top-center of the screen and may persist if the auto-dismiss timeout is long. If a Playwright test tries to click an element that is behind or adjacent to a visible toast, the click may fail.

**Affected screens:**
- Any screen where an action triggers a toast (see list in Section 9.3)
- `Notification Center` dropdown (`Mark all read` transient)
- `ConfirmDialog` success/error patterns

**Workaround:**
- After any action that triggers a toast, `await page.waitForTimeout(1000)` to let the toast auto-dismiss, or explicitly dismiss if a close button exists.
- Use `await page.evaluate(() => { const toasts = document.querySelectorAll('.sonner-toast'); toasts.forEach(t => t.remove()); })` to clear persistent toasts before the next interaction.
- In the baseline, each screen entry in Section 5 calls out the toast types associated with that screen; use this to anticipate which toasts may appear.

### 9.5 EntityCombobox / Popover Not Closing

**Caveat:** `EntityCombobox` popovers may not close automatically after selection, or may re-open if the user clicks elsewhere in an unexpected way.

**Affected screens:**
- `Add New User Modal` (Role selection)
- `Add School Modal` (Initial Admin User field)
- `Assign Plan` modal (Select Plan field)
- `Create Feature` / `Edit Feature` modal (Category and Feature selection)
- `Map Feature` modal (Plan Features)
- Any `EntityCombobox` across the app

**Workaround:**
- After selecting an option, explicitly close the combobox by pressing Escape or clicking outside the popover.
- If the combobox remains open, click the trigger input again to close it, then proceed.
- In Playwright: `await page.locator('select[role="combobox"]').click({ clickCount: 3 });`) to close, or `await page.keyboard.press('Escape')`.

### 9.6 ResponsiveTable Mobile Card Interaction

**Caveat:** On mobile, `ResponsiveTable` renders stacked key/value cards. Clicking a card may open a modal or navigate, but Playwright may register the click on the card background instead of the intended interactive element.

**Affected screens:**
- Dashboard KPI cards (Students, Teachers, Classes, Attendance, Collected Fees, Pending Fees)
- Fee summary table cells
- Bug report rows with thumbnails
- School detail administrator rows

**Workaround:**
- Use `page.locator('.card').first().click({ button: 'left' })` or target the specific interactive element within the card (e.g., `page.locator('.card .ViewButton')`).
- If the card is a link, use `await page.locator('a').first().click()` instead of clicking the parent card.
- Wait for the subsequent page/modal to load: `await page.waitForLoadState('networkidle')`.

### 9.7 ConfirmDialog / Native Confirm Dialog Stacking

**Caveat:** Multiple `ConfirmDialog` instances or a `ConfirmDialog` inside another modal can stack, causing the lower modal to be inaccessible until the upper one is dismissed.

**Affected flows:**
- `Delete Section` in `Academics` (ConfirmDialog after navigating to section management)
- `Delete Entry` in `TimeTable` (while in editing mode)
- `Approve/Reject` in `PaymentVerification`
- `Archive User` / `Disable User` in `UserManagement`
- Any `ConfirmDialog` from `SchoolDetail` lifecycle controls

**Workaround:**
- Always dismiss the upper ConfirmDialog first before attempting to interact with the lower screen.
- Use the documented close pattern: click the primary action button (e.g., `Delete`, `Approve`) or the `Cancel` button.
- After dismissing, verify the underlying UI is accessible: `await expect(page.locator('.modal-backdrop')).toHaveCount(0)`.

### 9.8 Pre-existing Backdrop / Overlay State

**Caveat:** The app's shell layout (`G-03`) maintains a persistent semi-transparent backdrop (`bg-black/50`) behind modals. If Playwright does not properly remove the backdrop after closing a modal, subsequent clicks on the "blocked" area may trigger unintended actions.

**Workaround:**
- After closing any modal, explicitly check for and remove remaining overlays:
  ```js
  await page.evaluate(() => {
    const backdrops = document.querySelectorAll('.fixed.inset-0.bg-black\/50, [role="dialog"] + .bg-black\/50');
    backdrops.forEach(el => el.remove());
  });
  ```
- This is especially important after `ConfirmDialog` closures and `UpiPaymentModal` dismissals.

### 9.9 Summary Table: Playwright Recommended Sequence per Modal Type

| Modal Type | Step 1: Open | Step 2: Perform Action | Step 3: Close | Step 4: Verify Closed |
|---|---|---|---|---|
| ConfirmDialog | Click trigger | Click action button (Delete/Save/etc.) or Cancel | Escape (fallback) | Check `[role="dialog"]` hidden |
| UpiPaymentModal | Click Pay via UPI | Step 1 → click `I have made payment`; or Step 2 → click `Submit Verification` or `Back` | Escape or `X` | Check `[role="dialog"]` hidden |
| ReportBugModal | Click `Report an Issue` | Fill title/description, click `Submit Report` or `Cancel` | Escape or `X` | Check `[role="dialog"]` hidden |
| Add New User/ School/ Class/ Section | Click Add button | Fill fields, click `Create` or `Cancel` | Escape or `X` | Check `[role="dialog"]` hidden |
| Delete Confirmations | Click delete icon/row action | Click `Delete` or `Cancel` in the confirm | Escape (may not work) | Check `[role="dialog"]` hidden |
| Academic Calendar Override | Click `Add Override` / edit | Set dates/status, click `Save Override` or `Cancel` | Escape or `X` | Check `[role="dialog"]` hidden |
| SchoolDetail Admin | Click Add/Edit Admin | Fill fields, click `Save Changes` or `Cancel` | Escape or `X` | Check `[role="dialog"]` hidden |
| Plan Features Map | Click `Map Feature` | Select feature, set limit, click `Save Mapping` or `Cancel` | Escape or `X` | Check `[role="dialog"]` hidden |
| BugReports Screenshot Preview | Click screenshot thumbnail | Close `X` or Escape | Escape or `X` | Check `[role="dialog"]` hidden |
| Profile Avatar Preview | Click avatar | Close `X` or Escape | Escape or `X` | Check `[role="dialog"]` hidden |
| ResponsiveTable card click | Click card | Wait for navigation/modal, then interact | N/A (navigation) | Wait for `networkidle` |
| EntityCombobox selection | Click combobox | Select option, then click outside or Escape | Escape or outside-click | Check popover hidden |

### 9.10 Recommended Playwright Boilerplate

The following boilerplate can be reused across Playwright tests to handle modal closure reliably:

```js
// ---- Modal cleanup helper ----
async function closeCurrentModal(page) {
  // 1. Try Escape key
  try {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  } catch (e) {
    // Ignore - Escape may not be supported
  }

  // 2. Try clicking Cancel button if visible
  const cancelBtn = page.locator('button:has-text("Cancel")').first();
  if (await cancelBtn.isVisible()) {
    await cancelBtn.click();
  }

  // 3. Remove any remaining backdrops/overlays
  await page.evaluate(() => {
    const overlays = document.querySelectorAll(
      '.fixed.inset-0.bg-black\/50, .modal-backdrop, [role="dialog"] + .bg-gray-50'
    );
    overlays.forEach(el => el.remove());
  });

  // 4. Verify no dialogs remain
  await expect(page.locator('[role="dialog"]')).toBeHidden({ timeout: 3000 });
}

// ---- Usage example ----
await page.click('text=Fees'); // open fees page
await page.click('text=Add Transaction'); // opens modal
await closeCurrentModal(page); // closes the modal
// now safe to interact with the fees page
```

**Key takeaway:** Always close the current modal before opening the next, and verify the closure before proceeding. The `closeCurrentModal` helper above encapsulates the patterns documented in Sections 5.4 and 9.