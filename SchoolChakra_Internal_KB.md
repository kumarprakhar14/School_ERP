# SchoolChakra: Internal Knowledge Base (Developers)

**Last Edited: 26.11.2026**

**Based upon: Commit -- 0719163**

---

## Contents

1. [The one-line position](#1-the-one-line-position)
2. [What is SchoolChakra?](#2-what-is-schoolchakra)
3. [Current stance & maturity](#3-current-stance--maturity)
4. [Who it is for](#4-who-it-is-for)
5. [Ideal customer base](#5-ideal-customer-base)
6. [Why SchoolChakra: the problem it solves](#6-why-schoolchakra--the-problem-it-solves)
7. [What it offers](#7-what-it-offers)
8. [How it streamlines the process](#8-how-it-streamlines-the-process)
9. [Plans & pricing](#9-plans--pricing)
10. [Key differentiators at a glance](#10-key-differentiators-at-a-glance)
11. [Terminology](#11-terminology)
12. [Positioning & copy building blocks](#12-positioning--copy-building-blocks)

---

## 1. The one-line position

**SchoolChakra is an all-in-one school management platform that brings administrators, teachers, students, and accounts staff together in one place, with no paperwork and no confusion.**

It is a modern, multi-school SaaS platform for running the academics, attendance, timetables, assignments, notices, and finances of one school, or many schools, from a single, role-aware workspace.

---

## 2. What is SchoolChakra?

**SchoolChakra is a role-based platform.** What a person sees and can do depends entirely on their role, so every user gets a clean, purpose-built workspace instead of a cluttered, one-size-fits-all system.

There are **five roles** in the system: four school-level roles and one platform-level role.

**School-level roles** (scoped to a single school):

- **Admin**: the school administrator who runs the day-to-day operations of a specific school.
- **Teacher**: teaching staff who mark attendance, manage assignments, and publish notices.
- **Student**: learners who view their timetable, assignments, fees, and notices.
- **Accounts**: finance staff who manage fee invoices, record payments, and track collections.

**Platform-level role** (spans all schools):

- **Super Admin**: the platform owner/operator, who watches over the health of the entire system from a single command center.

The platform itself is structured to **manage multiple schools at once**: each school has its own admin accounts, branding, subscription, data, and feature entitlements. All multi-school management (registering, branding, subscribing, enabling, archiving schools) is performed by the Super Admin; there is no school-group or chain-level login for customers.

**Brand at a glance:** the product is called *SchoolChakra* (short name "SC"), installed as a standalone app, and presented to users with the greeting **"Welcome to SchoolChakra"** at sign-in.

---

## 3. Current stance & maturity

- **Actively developed and evolving.** The sign-in experience carries a standing note: *"Thank You for using SchoolChakra! This application is currently in active development."*
- **Feedback is built into the product.** Users are encouraged to report bugs or issues through a **"Report an Issue"** button available in the dashboard navigation of every role. Reports flow into a platform-wide inbox for the Super Admin, who can triage them as **Open → In Progress → Closed**, with attached screenshots where provided.
- **Self-service learning is built in.** A **User Guide** is available directly from the login screen and the sidebar, with screen-by-screen guidance for every role, from first login to daily operations.
- **Ready for real onboarding.** A first-time **Setup Checklist** guides a new school administrator through initial configuration, after which the full operational dashboard is unlocked.
- **Demo-ready.** A seeded demo environment exists for showcasing the product (a "Demo International School" with a Super Admin and school Admin account, plus example subscription plans).

> **Positioning implication:** present SchoolChakra as a usable platform that is still actively improving, with a visible, structured feedback loop and documented onboarding. Honesty about active development is a trust signal, not a weakness.

---

## 4. Who it is for

SchoolChakra is built for **every person who touches a school's daily operations**, with a dedicated workspace for each. It has four school-level roles and one platform-level role.

### School administrators (Admin)
The person who runs the school's digital operations. They get a school-wide dashboard, user management, academic setup, timetable builder, calendar, fee visibility, reports, notices, and branding controls, with full access within their own school.

### Teaching staff (Teacher)
Teachers get only the classes and sections they are assigned. Their workspace covers daily attendance, assignments, announcements, a personal weekly schedule, and a read-only view of their academic assignments.

### Students
Students get a personal portal: today's attendance status, pending assignments, subjects and teachers, a weekly timetable, fee records, downloadable invoices/receipts, UPI payments, and school notices.

### Accounts / finance staff
Accounts staff focus entirely on money: fee summaries, invoice generation, payment recording, transaction history, PDF invoices and receipts, UPI verification, and fee collection reports.

### Platform owners / operators (Super Admin)
The organisation running SchoolChakra itself: registering schools, managing subscriptions and billing, controlling platform-wide capabilities, administering other Super Admins, and resolving reported issues.

### Families indirectly
While parents/guardians are not a separate login role, the student-facing fee records, downloadable invoices, QR-verifiable documents, and UPI payment flow are designed to make fee interaction transparent and easy to communicate home.

---

## 5. Ideal customer base

The ideal customer is **a school, or a group of schools, that wants to replace scattered registers, spreadsheets, and manual follow-ups with one structured, role-based system.**

Derived from the product's own plan descriptions and capabilities, the sweet spots are:

- **Small schools**: the *Free* plan is explicitly described as "basic features for small schools," making the product accessible to institutions with limited budgets or simple needs.
- **Growing schools**: the *Starter* plan is described as "essential modules for growing schools," targeting institutions that are adding students, staff, and processes and need structure without enterprise complexity.
- **Schools that want data-driven oversight**: the *Growth* plan is described as "advanced modules and analytics," suited to schools that actively use attendance insights and fee-collection reporting.
- **Large institutions, school chains, trusts, and education groups**: the *Enterprise* plan is described as "all features, custom limits, priority support." Because multi-school management is performed by the Super Admin, a group's campuses are provisioned and managed as separate schools by the platform operator (register, brand, subscribe, enable/disable, archive, restore, and oversee), rather than through a customer-side group login.
- **Tier-2/Tier-3 and value-conscious schools**: the pricing and UPI-first fee workflow (scan any UPI app: GPay, PhonePe, Paytm, etc.) plus low entry price point make the product compelling where digital payment adoption is high but budgets are modest.
- **Schools undergoing digital transformation**: the CSV bulk-import wizards, setup checklist, and built-in user guide specifically reduce the friction of moving from paper/spreadsheets to a digital system.

**Not the ideal fit:** a single classroom needing a one-off tool, or an organisation looking for a narrow point solution rather than an integrated school-wide system. SchoolChakra sells breadth and integration.

---

## 6. Why SchoolChakra: the problem it solves

The product's own positioning states the value plainly: **"manage their daily school operations from a single place, with no paperwork and no confusion."**

The pains it removes:

- **Everything in one place.** Academics, attendance, timetables, assignments, notices, fees, and reports no longer live in separate registers, files, and chats.
- **Role confusion eliminated.** Users only see what is relevant to them. A student never sees another role's notices; a teacher only sees assigned sections; an Accounts user only sees fee insights.
- **Paperwork eliminated.** Attendance, homework submission, invoices, receipts, and payment proofs all move into structured digital workflows with generated documents.
- **Manual data entry reduced.** Bulk CSV import for students, teachers, and fees, including a guided reconciliation wizard, replaces one-by-one entry, especially at the start of a new academic year.
- **Errors and ambiguity caught early.** Timetable double-booking is prevented; fee imports validate, match, surface row-level errors, and ask a human to resolve ambiguous matches before anything is saved.
- **Money made visible.** Live fee summaries, collection rates, payment-mode breakdowns, defaulter lists with overdue-day tracking, and formal PDF invoices with QR codes make finances transparent and follow-up actionable.
- **Attendance made trustworthy.** A save → lock → final-save flow, with unlock for corrections, unsaved-changes warnings, and automatic finalization of locked records, prevents accidental or casual edits.
- **Scaling made simple.** Multi-school management, per-school branding, plan-based entitlements, and per-school overrides let the platform operator grow without rebuilding the system.

---

## 7. What it offers

### 7.1 Platform-level (Super Admin / operator)

- **Multi-school management:** one centralized panel to manage multiple schools, their licenses, and their subscriptions.
- **School lifecycle control:** register new schools with automatically created admin accounts; disable, enable, archive, restore, or permanently delete schools.
- **Per-school branding:** custom brand colors and school identity that propagate across the interface.
- **Subscription plan management:** tiered plans with monthly and annual pricing; assign, suspend, reactivate, cancel, or extend plans for any school.
- **Configurable feature entitlements:** capabilities are mapped to plans, can be overridden per school, or switched globally, and a school's effective capability set can be diagnosed on demand.
- **Billing & orders:** track subscription purchase orders per school, create/cancel orders, and simulate payments for testing.
- **Platform-wide bug inbox:** see reports from all schools with screenshots, and move them through Open → In Progress → Closed.
- **Global search:** find users, classes, notices, and assignments within a school.
- **Automated system tasks:** e.g., automatic finalization of locked attendance records after 48 hours.

### 7.2 Admin (school administrator)

- **Setup checklist** for first-time onboarding.
- **Operational dashboard:** student/teacher/class counts, today's attendance rate, fees collected and pending, attendance trend chart, student class distribution chart, financial snapshot, and a live activity timeline.
- **Action center:** classes yet to mark attendance, pending invoices, recent notices, and latest import status.
- **Notice board with multi-audience targeting:** post to Everyone, or any mix of Students, Teachers, and Accounts; role pills show who each notice is for; edited notices carry an "Edited" label.
- **User management:** create, update, and remove users across all roles; profile photos; contact details; ERP IDs; disable (suspend) or archive (soft-delete) accounts **without losing their data** (the preferred alternative to hard deletion); transfer primary-admin status.
- **Academic structure:** create and manage classes and sections with uniqueness rules.
- **Timetable builder:** define subjects (with short codes) and period time slots; create timetable entries by class/section, subject, teacher, period, and day; **prevents teacher and section double-booking**.
- **Bulk data import:** CSV templates and imports for students, teachers, and fees. Fee import is a guided wizard (Upload → Validate → Match → Reconcile → Resolve Ambiguities → Preview → Confirm) with downloadable error reports for failed rows.
- **Academic calendar:** declare holidays, multi-day vacations, and special working days; sensible defaults (Mon-Sat working, Sunday holiday) mean overrides are only needed for exceptions; overlap conflicts are flagged.
- **Reports & insights:**
  - *Attendance Insights:* working days, present/absent counts, average attendance rate, Top 10 attending students, and a low-attendance alert list below 75%.
  - *Fee Insights:* expected, collected, outstanding, collection rate, payment-method breakdown, and a defaulters table with overdue-day tracking.
  - Filters by date range (Today / This Week / This Month / Last Month / This Year / Custom Range), class, and section.
- **School settings:** school name, theme color, logo, and description.
- **Fee visibility & UPI verification:** pending UPI payment queue, approve/reject with UTR cross-check; edit/delete invoices and payments; view/download PDF invoices and receipts.

### 7.3 Teacher

- **Notice board** and the ability to publish announcements with the same multi-audience targeting (tick all roles and it automatically becomes "Everyone").
- **Smart filtering:** attendance and assignment dropdowns only show the classes/sections actually assigned to that teacher.
- **Robust attendance tracking:** Present/Absent marking with Mark All shortcuts; **Save Temp → Lock → Final Save** workflow; unlock for corrections; unsaved-changes warning; automatic finalization of locked records after 48 hours.
- **Personal weekly timetable** showing assigned classes, sections, subjects, and periods.
- **Academics view:** read-only view of assigned classes/sections with enrolled student counts.
- **Assignments:** create assignments with title, description, section, due date, and optional file attachment; view submission lists and download student files.

### 7.4 Student

- **Dashboard:** today's attendance status and pending-assignment count, plus school notices.
- **Academics:** subjects enrolled in and assigned teachers, sourced from the live timetable.
- **Time table:** full weekly schedule: subject, day, period, and teacher.
- **Assignments:** download teacher files and submit homework once per assignment.
- **Fees:** fee summary (total, paid, due, status), chronological transaction history, PDF invoices and receipts with school logo and QR code, and **Pay via UPI** with deep link/QR and UTR proof submission → "Pending Verification" until the school approves.

Fee statuses shown to students: **Paid, Pending, Partially Paid, Overdue, No Fees**.

### 7.5 Accounts

- **Notice board** for school-wide announcements.
- **Fee summary** across all students with class/section, totals, paid/due amounts, and status.
- **Invoice generation:** per student, per month/year, with auto-generated invoice numbers, optional due date and remarks.
- **Payment recording:** amount, payment mode, reference number, remarks; status updates automatically.
- **Transaction history** filterable by student.
- **PDF invoices & receipts:** school logo, invoice number, billing period, amount, balance due, status watermark (PAID / PARTIALLY PAID / PENDING), and QR code for authenticity; inline preview on desktop, download on mobile.
- **UPI verification queue:** review UTR and optional screenshot, approve or reject.
- **"Added By" tracking:** every fee transaction records which staff member created it (visible only to Accounts users).
- **Fee Insights report:** summary cards, payment-method breakdown, and defaulters with overdue highlighting.

### 7.6 Cross-cutting capabilities

- **Role-based access control** throughout: granular routing and permissions per role.
- **Instant notice delivery** to targeted dashboards.
- **Self-service user guide** and **Report an Issue** available to every school-level role.
- **PDF document generation** for invoices and receipts with verification QR codes.
- **Mobile-aware experience:** downloadable documents on mobile, preview on desktop.
- **Data-safe account controls:** disable/archive rather than destructive deletion for users and schools (permanent deletion is reserved as a deliberate last-resort action).

---

## 8. How it streamlines the process

**Onboarding a new school:** the Super Admin registers the school with a code, sets subscription validity and branding, and optionally creates the first Admin account instantly. The Admin logs in to a setup checklist, then builds classes/sections, subjects, periods, and the timetable. Bulk CSV import brings in students, teachers, and historical fees in minutes instead of days.

**Daily academics:** the timetable is defined once; from it, students and teachers automatically get personal weekly schedules, students' Academics pages populate themselves, and teacher dropdowns auto-filter to the right sections, with no manual list maintenance.

**Attendance:** teachers open Attendance, see only today's assigned sections, fetch the student list, mark Present/Absent (or Mark All), save a draft, lock it, and finalize. Corrections are possible via unlock; locked records finalize themselves after 48 hours. Admins see attendance rate trends and low-attendance alerts without chasing registers.

**Assignments:** teachers post an assignment with an optional file; it appears immediately to the right section; students download, complete, and submit once; teachers see the submission list and download files. No email threads, no lost attachments.

**Communication:** notices are written once and targeted precisely (Everyone or selected roles). They appear instantly on the right dashboards, carry the author and timestamp, and show an "Edited" label if updated. Notices remain visible until deleted.

**Fees, creation to collection:** Accounts generates a monthly invoice → the student sees it with status and due amount → the student can pay via UPI (QR/deep link), submit a UTR + screenshot → the payment lands in a Pending Verification queue → Accounts/Admin cross-checks and approves → status flips to Paid. Every step is logged, with a PDF invoice and receipt available at any time.

**Fee reporting and follow-up:** the Fee Insights tab shows expected vs collected, collection rate, payment-method mix, and a defaulters table with days overdue (colour-coded past 30 days), turning collections into a targeted follow-up list rather than a guess.

**Calendar and attendance alignment:** the school declares holidays, vacations, and special working days as exceptions to a Mon-Sat default. Attendance and working-day counts then reflect the real academic calendar, with overlap conflicts caught before they are saved.

**Scaling to more schools:** the Super Admin adds schools, assigns plans, sets per-school overrides and branding, and monitors schools, orders, and bug reports from one dashboard. Each school remains isolated in its own data and identity.

**Continuous improvement:** any school-level user can report an issue from the sidebar; the Super Admin triages it to closure, so feedback becomes a tracked workflow rather than an email that gets lost.

---

## 9. Plans & pricing

The product ships with four subscription tiers. Amounts are monthly / annual in Indian rupees (₹).

| Plan | Badge | Positioning (product's own words) | Monthly | Annual | Notes |
|---|---|---|---|---|---|
| **Free** | Starter | "Basic features for small schools." | ₹0 | ₹0 | Default plan. The "Starter" badge label is a config value and is distinct from the Starter plan below |
| **Starter** | Popular | "Essential modules for growing schools." | ₹999 | ₹9,999 | None |
| **Growth** | None | "Advanced modules and analytics." | ₹1,999 | ₹19,999 | None |
| **Enterprise** | Best Value | "All features, custom limits, priority support." | ₹4,999 | ₹49,999 | Configured price shown here for internal reference only; not publicly listed (contact-to-buy positioning) |

**How plans work (business view):** a plan defines *what* a school gets access to. Capabilities are mapped to plans, may be enabled or disabled, and can carry limits (for example, a student-count limit). A plan is activated by assigning it to a school from that school's detail page. A school's subscription validity date controls access: after expiry, non-admin users can no longer log in until the subscription is renewed or extended.

**Positioning read:** there is a free entry point, a clearly "Popular" mid-tier, an analytics-led step-up, and a high-touch enterprise tier, a classic land-and-expand ladder. The annual price equals roughly ten months of the monthly price, giving a clear annual-saving message.

---

## 10. Key differentiators at a glance

- **One platform, purpose-built roles** (four school-level roles plus a platform-level Super Admin), not a generic tool with everything exposed to everyone.
- **Built for multiple schools:** central management of schools, subscriptions, branding, and health by the platform operator.
- **Modular, plan-based entitlements:** schools pay for what they need; capabilities can be enabled, limited, overridden per school, or switched globally.
- **Guided onboarding and imports:** setup checklist, CSV templates, and an ambiguity-resolving fee import wizard.
- **Attendance integrity:** draft → lock → finalize with unlock corrections, unsaved-change warnings, and automatic finalization.
- **Protection by design:** double-booking prevention, uniqueness rules, conflict detection, and non-destructive disable/archive options.
- **Digital-first finances:** auto-numbered invoices, UPI QR/deep-link payments, UTR proof verification, and QR-coded PDF invoices/receipts.
- **Actionable insights:** low-attendance alerts, Top 10 rankings, collection rates, payment-mode mix, defaulters with overdue-day tracking.
- **Transparent communication:** targeted notices with role pills and edited indicators.
- **Built-in support loop:** in-app issue reporting with a tracked Open → In Progress → Closed workflow.
- **Self-documenting:** a full role-by-role User Guide is available from login and the sidebar.

---

## 11. Terminology

| Term | Meaning in SchoolChakra |
|---|---|
| **ERP ID** | The login identifier issued to each user by the school/platform (e.g., `STU001`, `TCH001`, `ACC001`, `ABC001` for a school's first Admin). |
| **Class / Section** | The academic unit (e.g., Class `10`) and its subdivisions (e.g., Sections `A`, `B`, `Science`). |
| **Period** | A named time slot in the school day (e.g., "Period 1: 8:00-8:45 AM", "Lunch Break"). |
| **Timetable entry** | One scheduled class: class + section + subject + teacher + period + day. |
| **Notice** | An announcement targeted to Everyone or selected roles (Students, Teachers, Accounts). |
| **Invoice** | A monthly/yearly fee charge with an auto-generated number and optional due date. |
| **Payment mode** | How a fee was paid (e.g., Cash, Online, Cheque), tracked in reports. |
| **Pending Verification** | A UPI payment proof submitted by a student awaiting staff approval. |
| **Fee status** | Paid, Pending, Partially Paid, Overdue, or No Fees. |
| **Override** | A school-specific change to a default (working days/calendar or feature entitlement). |
| **Valid Until** | The subscription expiry date; after it, non-admin users cannot log in. |

---

## 12. Positioning & copy building blocks

**Core tagline options**
- "One platform for your whole school: no paperwork, no confusion."
- "Academics, attendance, assignments and fees, in one place."
- "A clearer way to run a school."
- "Every role. Every process. One SchoolChakra."

**Headline angles**
- *For administrators:* "See your whole school in one dashboard."
- *For teachers:* "Attendance, assignments and notices, minus the paperwork."
- *For students:* "Your timetable, homework and fees, right where you are."
- *For accounts:* "From invoice to UPI to report: fee management made visible."
- *For school groups:* "Every campus, managed through SchoolChakra." (campuses are provisioned and overseen by the platform operator; see section 5)

**Objection-handling proof points**
- "Start free: a ₹0 plan for small schools."
- "Move your data, don't retype it: guided CSV import with error reports."
- "No more timetable clashes: double-booking is prevented automatically."
- "Pay any UPI app: scan, submit UTR, done."
- "Know who owes what: defaulters and low-attendance alerts built in."
- "Your branding, your school: name, logo and theme color per school."
- "Get help where you work: in-app issue reporting and a built-in user guide."

**Suggested brochure flow**
1. The one-line promise → 2. Who it's for (four school roles) → 3. The day-in-the-life workflows → 4. Module-by-module feature grid → 5. Reports and insights → 6. Plans table → 7. In-app support and guide → 8. Call to action ("Start with the Free plan / request an Enterprise walkthrough").

---

*End of knowledge base. All statements above are drawn from the last committed product documentation, configuration, and user-facing copy; no uncommitted or untracked material was used.*
