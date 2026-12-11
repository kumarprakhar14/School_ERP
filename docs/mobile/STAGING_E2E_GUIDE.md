# Staging End-to-End Verification Guide

Run these scenarios on an **Android Dev-Client / Preview APK** pointing `EXPO_PUBLIC_API_URL` at the **staging** backend (never production) before promoting the internal AAB build.

---

## 1. Auth, Theme & Deep Links
1. Launch app cold -> confirm Splash screen resolves cleanly into `/login`.
2. Open **User Guide** from `/login` -> confirm all 6 modules load offline, dark mode toggles and persists across reopen, and TOC jumps smoothly.
3. Log in with an **Admin** account whose school uses a custom `themeColor` (e.g. Emerald `#10b981`) -> verify `ThemeProvider` shades (`50..950`) apply across Navbar, Drawer, Buttons, and Cards.
4. Simulate token expiration / app backgrounding -> verify concurrent API calls trigger a single `POST /auth/refresh` without kicking user out.
5. Verify expired school responses:
   - `SCHOOL_EXPIRED_ADMIN` (`403`) -> Admin stays logged in with error toast.
   - `SCHOOL_EXPIRED` (`401`) / `ACCOUNT_DISABLED` (`401`) -> Non-admin sees blocking alert and returns to `/login`.

## 2. Core Daily Workflows
1. **Dashboards:** Verify `AdminDashboard` (6 KPIs, 7-day SVG chart, notice CRUD), `AccountsDashboard` (collection trend + pending invoices), and `GeneralDashboard` (`TEACHER`/`STUDENT`). Confirm `SUPER_ADMIN` redirects `/` -> `/super-admin`.
2. **Attendance (`TEACHER` & `ADMIN`):** Verify IST date selection, teacher timetable-scoped sections, Draft -> Lock -> Unlock -> Finalize, holiday banner, and Android hardware back-button unsaved-changes prompt.
3. **Assignments & Academics & Timetable:** Create assignment with file (`expo-document-picker`), submit student assignment, browse Day View + Week Grid timetable, test 409 slot conflict message.
4. **Profile & Bug Report:** Upload profile photo (2MB guard), open **Report an Issue** in Drawer, attach up to 3 screenshots, submit `POST /bugs`, and confirm confirmation toast.

## 3. Finance, UPI & Admin
1. **Fees (`STUDENT`):** View Fee Summary & History, open Invoice & Receipt PDF screens, trigger **Download / Share PDF** via `expo-print` + `expo-sharing`, open **Pay via UPI** modal -> tap **Open UPI App** (`upi://`) and verify installed UPI chooser opens (Android 11+ `<queries>`), then submit a test UTR + screenshot.
2. **Fees & Verification (`ACCOUNTS` / `ADMIN`):** Create invoice (INR input stored as paise), record cash payment, delete invoice confirm prompt, and **Approve / Reject** pending UPI submission under Verification tab.
3. **Reports:** Compare Attendance & Fee Insights numbers against staging web PWA (`ReportDTOs` INR units preserved without double `/ 100`).
4. **Users, Settings, Calendar & Import:** Filter/search users, transfer primary admin (`ConfirmDialog`), save new school theme color and confirm immediate live app re-theme, manage calendar overrides, and complete CSV template share + 4-step **Fee Import Wizard**.

## 4. Super Admin & Connectivity Resilience
1. Log in as `SUPER_ADMIN` -> verify all 12 screens (`/super-admin`, `schools`, `schools/[id]` Overview/Subscriptions/Billing tabs, `plans`, `plans/[planId]/features`, `features`, `catalog`, `billing`, `managers`, `bugs`, `global-flags`, `profile`).
2. Toggle airplane mode / stop network -> verify **OfflineBanner** appears below navbar, and tapping **Retry** once online clears the banner.
