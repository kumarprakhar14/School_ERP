# Demo School Guide — VidyaVihar Public School (Code: `808`)

Reference guide for the standalone, seeded demo school created by [seedDemoSchool.js](../backend/prisma/seedDemoSchool.js). Use this document during live product demos to know **which account to log into**, **what data exists**, and **which records illustrate each feature**.

---

## 1. School Overview & Configuration

| Field | Value |
|---|---|
| **School Name** | VidyaVihar Public School |
| **School Code** | `808` |
| **School ID (DB)** | `16db542d-a1f7-4f0a-be1e-8d1e859908c9` |
| **Status / Valid Until** | `ACTIVE` · `2027-12-31` |
| **Academic Year** | `2026-27` (`2026-04-01` → `2027-03-31`, `isCurrent: true`) |
| **Theme Color** | `#1d4ed8` (Royal Blue) |
| **Logo URL** | `https://res.cloudinary.com/dkjxsipsx/image/upload/v1797758107/school_erp/vidyavihar_public_school_logo.jpg` |
| **Description** | CBSE-affiliated co-educational institution nurturing curious minds, strong values, and academic excellence since 1998. |
| **Contact Info** | Plot 42, Civil Lines, Gomti Nagar, Lucknow - 226010 \| +91 522 230 4488 \| `office@vidyavihar.edu.in` |
| **Merchant Name / UPI ID** | `VidyaVihar Public School` · `vidyavihar.fees@icici` |
| **Subscription Plan** | `Growth` (`ACTIVE`, Annual — ₹55,999/yr, `PaymentOrder` `PAID` + `PaymentTransaction` `SUCCESS`) |
| **Default Password** | **`Demo@1234`** (all 262 seeded users) |
| **Seed Reference Date** | Sunday, `2026-12-20` (last working day with attendance: Saturday, `2026-12-19`) |

---

## 2. What Was Seeded & Verified

| Module | Seeded Data |
|---|---|
| **Users (262 total)** | **2** Admins (`isPrimary` set on Principal), **1** Accounts, **9** Teachers (with designations & profiles), **250** Students (25/class across Classes `1-A`–`10-A` with unique Indian names, phone numbers & staggered admission dates) |
| **Academic Structure** | **1** Academic Year (`2026-27`), **10** Classes (`1`–`10`), **10** Sections (`A` each), **9** Subjects, **7** Periods (Periods 1–6 + `Lunch Break` 10:15–10:45), **90** `TeacherAssignment` mappings |
| **Fees & Transactions** | **2,095** monthly invoices (Apr–Dec 2026) & **1,943** payments (`1,920 SUCCESS`, `15 PENDING_VERIFICATION` UPI, `8 REJECTED` UPI retries). **Total Expected:** ₹63,16,100 · **Collected:** ₹57,51,350 (**91%**) · **Outstanding:** ₹5,64,750 · **Transaction History Entries:** `4,038` |
| **Fee Status Mix** | `PAID`: **150** · `PENDING`: **15** (Dec admissions) · `PARTIALLY_PAID`: **45** (incl. **15** awaiting UPI verification) · `OVERDUE`: **40** students (**95** overdue invoices) · `NO_FEES`: **0** |
| **Payment Modes** | `UPI` (₹25,46,350) · `CASH` (₹12,69,500) · `ONLINE` (₹12,26,350) · `CHEQUE` (₹7,09,150) — includes **3** payments recorded on `2026-12-20` and populated Dec weekly trend |
| **Fee Structures** | **3** active wing tiers (`Primary`, `Middle`, `High School`) with 4 itemized fee heads each (12 items total, stored in paise) |
| **Attendance** | **43,680** records across **188 working days** (Apr 1 – Dec 19, 2026): `38,424` PRESENT, `3,615` ABSENT, `1,641` LEAVE. **0** Sunday/holiday records. **28** students below 75% threshold. Past days locked (`43,430`); Dec 19 saved & unlocked (`250`) |
| **Academic Calendar** | **12** `AcademicCalendarOverride` entries (holidays & vacations across Apr 2026 – Mar 2027) |
| **Notices** | **16** realistic notices across `[]` (everyone), `STUDENT`, `TEACHER`, `ACCOUNTS`, `STUDENT+TEACHER`, and `STUDENT+ACCOUNTS` (**4** published in the last 7 days) |
| **Assignments & Submissions** | **18** assignments (**12** past-due, **6** upcoming active) and **278** student submissions with varied on-time and late timestamps |
| **Timetable** | **324** conflict-free Mon–Sat slots across Periods 1–6 covering all 10 sections and 9 teachers |
| **In-App Notifications** | **3** `NotificationLog` entries with read/unread `UserNotification` rows for the notification bell |

---

## 3. Demo Login Credentials

**Password for every user below:** `Demo@1234`

### Staff Accounts

| Role | ERP ID | Name | Notes / Demo Use |
|---|---|---|---|
| **Principal (Primary Admin)** | `808001` | Dr. Rajeshwar Prasad | Full school admin dashboard, settings, users, notices, reports |
| **Vice Principal (Admin)** | `808002` | Mrs. Sunita Verma | Secondary admin (`isPrimary: false`) |
| **Accounts** | `808003` | Mr. Arvind Kulkarni | Accounts dashboard, invoices, payment recording, **15 pending UPI verifications** |

### Teachers (9)

| ERP ID | Name | Designation | Subject | Class Teacher |
|---|---|---|---|---|
| `808004` | Mr. Vikramaditya Sharma | Senior Mathematics Teacher | Mathematics (`MATH`) | Class 10-A |
| `808005` | Ms. Ananya Chatterjee | Head of Science Department | Science (`SCI`) | Class 9-A |
| `808006` | Mrs. Meenakshi Iyer | Senior English Teacher | English (`ENG`) | Class 8-A *(co-manages 1-A)* |
| `808007` | Mr. Santosh Tiwari | Hindi Sahitya Teacher | Hindi (`HIN`) | Class 7-A |
| `808008` | Dr. Kavita Deshmukh | Social Studies Faculty | Social Studies (`SST`) | Class 6-A |
| `808009` | Mr. Rohan Malhotra | Computer Science & IT Coordinator | Computer Science (`CS`) | Class 5-A |
| `808010` | Mrs. Gayatri Joshi | Sanskrit & Moral Science Teacher | Sanskrit (`SKT`) | Class 4-A |
| `808011` | Mr. Harpreet Singh | Physical Education Coach | Physical Education (`PE`) | Class 3-A |
| `808012` | Ms. Nandini Nair | Art, Craft & Cultural Coordinator | Art & Craft (`ART`) | Class 2-A |

### Curated Student Personas

| Persona / What to Show | ERP ID | Name | Class | Key Data Highlights |
|---|---|---|---|---|
| **Ideal Regular Student** | `808240` | Zoya Iyer | `10-A` | `PAID` (all 9 months), **95.2%** attendance, **1** pending upcoming assignment |
| **All-Caught-Up Student** | `808257` | Darsh Saxena | `10-A` | `PAID`, **96.3%** attendance, **0** pending assignments |
| **Multiple Pending Assignments** | `808238` | Bhavna Sinha | `10-A` | **2** upcoming pending assignments on dashboard |
| **Pending Fee (New Admission)** | `808024` | Priya Agarwal | `1-A` | Admitted Dec 1, 2026; only Dec invoice due `2026-12-28`, ₹0 paid (`PENDING` filter) |
| **Partially Paid Fee** | `808018` | Ira Shukla | `1-A` | Apr–Nov paid; Dec invoice balance remaining (`PARTIALLY_PAID` filter) |
| **UPI Pending Verification** | `808032` | Avni Dubey | `1-A` | Invoice `VV-2026-12-020`, UTR `610000000076`, ₹2,500 awaiting Accounts verification |
| **Rejected UPI Retry History** | `808013` | Aarav Sharma | `1-A` | Invoice `VV-2026-11-001`, UTR `610000000005` (`REJECTED` mismatch + later `SUCCESS` payment); also `<75%` attendance |
| **Moderate Defaulter** | `808019` | Shaurya Sodhi | `1-A` | Oct–Nov overdue + Dec pending |
| **Top Severe Defaulter** | `808256` | Kavya Khanna | `10-A` | **₹24,000 due**, 5 overdue invoices |
| **#2 Severe Defaulter** | `808229` | Devansh Srivastava | `9-A` | **₹23,000 due**, 5 overdue invoices |
| **Lowest Attendance Student** | `808116` | Pari Jain | `5-A` | **52.7%** attendance (top of Low Attendance report) |

---

## 4. What to Demonstrate Against What You Want to Show

Use this mapping when running a live walkthrough:

| Demo Goal | Log In As | Screen / Feature | Exact Insight to Point Out |
|---|---|---|---|
| **Executive School Overview** | `808001` (Principal) | Admin Dashboard | Shows **250** students, **9** teachers, **10** classes, **91%** fee collection rate, **₹57,51,350** collected vs **₹5,64,750** pending, *4 notices published this week*, and a populated 15-item activity feed |
| **School Branding & White-Labeling** | `808001` (Principal) | Settings | Custom royal blue theme (`#1d4ed8`), Cloudinary-hosted VidyaVihar crest logo, school bio, merchant name, and UPI ID (`vidyavihar.fees@icici`) carried onto invoices & receipts |
| **Accounts Health & Collection Trends** | `808003` (Accounts) | Accounts Dashboard | Collection Rate **Healthy (91%)**, Outstanding Invoices **Critical (95 overdue)**, Recent Activity **Active (165 payments this month, 3 today)**, plus Dec weekly trend (W1: ₹1,45,450 · W2: ₹1,70,450 · W3: ₹1,56,500) |
| **Fee Status Filtering & Search** | `808003` (Accounts) | Fees Summary | Every tab populated: `PAID` (**150**), `PENDING` (**15**), `PARTIALLY_PAID` (**45**), `OVERDUE` (**40**). Filter to `OVERDUE` and sort by due amount to surface **Kavya Khanna (₹24,000)** and **Devansh Srivastava (₹23,000)** |
| **UPI Payment Verification Workflow** | `808003` (Accounts) | Pending UPI Queue | **15** student-submitted UPI payments waiting with 12-digit UTRs (e.g., `808032` Avni Dubey, UTR `610000000076`, ₹2,500). `receivedBy` is `null` so Accounts can **approve/reject live** without self-verification errors |
| **Audit Trail & Rejected Payment Retry** | `808003` (Accounts) | Transaction History | **4,038** merged Invoice + Payment entries. Search `808013` (Aarav Sharma) or filter `REJECTED` to show rejected UTR mismatch remarks followed by a successful payment |
| **Fee Reports & Payment Mix** | `808001` or `808003` | Reports → Fees | Collection Summary (Expected ₹63.16L / Collected ₹57.51L / Outstanding ₹5.65L), Payment Methods (`UPI` 44.3%, `CASH` 22.1%, `ONLINE` 21.3%, `CHEQUE` 12.3%), and **95** defaulter invoices |
| **Attendance Marking, Lock & Unlock** | `808004` (Math Teacher) or `808001` | Attendance | Historical registers (Apr 1 – Dec 18, **43,430** rows) are locked; **Dec 19 (250 rows)** is saved & unlocked so you can demonstrate locking/unlocking or editing |
| **Attendance Reports & Low Attendance** | `808001` (Principal) | Reports → Attendance | Across **188 working days** (0 Sunday/holiday records): **38,424** PRESENT, **3,615** ABSENT, **1,641** LEAVE. **28 students below 75%**, led by `808116` Pari Jain (**52.7%**), `808146` Shreya Pawar (**54.8%**), `808176` Vidhi Pandey (**55.3%**) |
| **Academic Calendar Awareness** | `808001` (Principal) | Academic Calendar | **12** Indian school holidays/vacations (Summer Vacation, Diwali Break, Dussehra Break, Winter Vacation Dec 25–31, Republic Day, Holi) driving working-day math in reports |
| **Clash-Free Timetable** | `808001` or `808004` | Timetable | **324** Mon–Sat slots across Periods 1–6 (+ `Lunch Break` 10:15–10:45). Switch between Class view (1-A..10-A) and Teacher view (`808004`–`808012`) — zero double-bookings |
| **Role-Targeted Notices** | `808001` / `808003` / `808240` | Notices | **16** notices across roles. Notice how `808003` sees Accounts audit notices, `808004` sees Staff Meeting notices, and `808240` sees Student Council/Club notices (while hidden from unrelated roles) |
| **Assignments & Submissions Tracking** | `808004` (Teacher) & `808238` (Student) | Assignments | **18** assignments (**12** past-due with high submission rates, **6** upcoming active) & **278** submissions (on-time + late). Login as `808238` (Bhavna Sinha) to show **2** pending assignments on the student dashboard |
| **Student Fee & UPI Self-Service** | `808024` (Pending) or `808032` (UPI Pending) | Student Fees | `808024` can pay a clean Dec 2026 invoice via the school's UPI QR/URI; `808032` shows a payment already submitted and awaiting verification |
| **In-App Notifications** | `808001`, `808003`, `808240` | Notification Bell | Populated unread/read notifications linking to recent notices, pending UPI queue, and Class 10-A assignments |
| **Super Admin SaaS & Billing** | Existing `SA001` / `SA002` | Schools / Billing | VidyaVihar appears alongside the 6 existing schools on the `Growth` plan with an `ACTIVE` annual subscription and a `PAID` Razorpay billing order/transaction |

---

## 5. Deeper Data Insights

### Fee Cohort Distribution (250 Students)

Cohorts are spread across Classes `1-A`–`10-A` using a deterministic permutation so every class contains a realistic mix:

| Cohort | Students | Billing Months | Payment Behavior |
|---|---:|---|---|
| **Paid (Regular)** | 150 | Apr–Dec (9) | Fully paid via `SUCCESS` (`UPI`/`ONLINE`/`CASH`/`CHEQUE`). 8 students also have a `REJECTED` Nov UPI attempt before succeeding |
| **Pending (New Dec Admission)** | 15 | Dec only (1) | Admitted `2026-12-01`; Dec invoice due `2026-12-28`, ₹0 paid (appears strictly as `PENDING`) |
| **Partially Paid** | 30 | Apr–Dec (9) | Apr–Nov paid; Dec unpaid (15 students) or 50% paid (15 students) |
| **UPI Pending Verification** | 15 | Apr–Dec (9) | Apr–Nov paid; Dec has a `PENDING_VERIFICATION` UPI submission (`receivedBy: null`) |
| **Newly Overdue** | 10 | Apr–Dec (9) | Apr–Oct paid; Nov overdue (due `2026-11-10`) + Dec pending |
| **Moderate Defaulter** | 15 | Apr–Dec (9) | Apr–Sep paid; Oct–Nov overdue + Dec pending |
| **Severe Defaulter** | 10 | Apr–Dec (9) | Apr–Jun paid; Jul–Dec unpaid (5 have a 25% partial payment on Jul) |
| **Zero-Paid Defaulter** | 5 | Nov–Dec (2) | Admitted `2026-11-01`; ₹0 paid, overdue |

### Fee Structures (Monthly, per Student)

| Tier | Classes | Monthly Total | Itemized Breakdown |
|---|---|---:|---|
| **Primary Wing** | 1–5 | ₹2,500 | Tuition ₹1,800 · Smart Class & Activity Lab ₹300 · Sports ₹200 · Library ₹200 |
| **Middle Wing** | 6–8 | ₹3,200 | Tuition ₹2,200 · Computer & Science Lab ₹500 · Sports ₹300 · Library ₹200 |
| **High School** | 9–10 | ₹4,000 | Tuition ₹2,800 · Science & IT Lab ₹600 · Board Exam Prep ₹400 · Library ₹200 |

### Notices Breakdown (16 Notices)

| `targetRoles` | Count | Examples |
|---|---:|---|
| `[]` (Everyone) | 3 | Winter Vacation Schedule, Guru Nanak Jayanti Holiday, Diwali Break |
| `['STUDENT']` | 6 | Student Council Charity Drive, Science/Robotics Workshop, Eco Club, Debate Selection, Coding Club, Art Exhibition |
| `['STUDENT', 'TEACHER']` | 3 | Class 10 Pre-Board Datesheet, Term-II PTM, Annual Sports Day Practice |
| `['TEACHER']` | 2 | Term-II Assessment Moderation Meeting, Attendance Locking Policy Update |
| `['STUDENT', 'ACCOUNTS']` | 1 | December Fee Reminder & UPI Verification Timeline |
| `['ACCOUNTS']` | 1 | Accounts Audit & Pending Cheque Reconciliation |

### Academic Calendar Overrides (12 Entries)

| Start Date | End Date | Status | Reason |
|---|---|---|---|
| `2026-04-14` | `2026-04-14` | `HOLIDAY` | Dr. Ambedkar Jayanti |
| `2026-05-18` | `2026-06-15` | `VACATION` | Summer Vacation |
| `2026-08-15` | `2026-08-15` | `HOLIDAY` | Independence Day |
| `2026-08-28` | `2026-08-28` | `HOLIDAY` | Raksha Bandhan |
| `2026-09-04` | `2026-09-04` | `HOLIDAY` | Janmashtami |
| `2026-10-02` | `2026-10-02` | `HOLIDAY` | Gandhi Jayanti |
| `2026-10-19` | `2026-10-21` | `VACATION` | Dussehra Break |
| `2026-11-08` | `2026-11-12` | `VACATION` | Diwali Break |
| `2026-11-24` | `2026-11-24` | `HOLIDAY` | Guru Nanak Jayanti |
| `2026-12-25` | `2026-12-31` | `VACATION` | Winter Vacation *(upcoming)* |
| `2027-01-26` | `2027-01-26` | `HOLIDAY` | Republic Day *(upcoming)* |
| `2027-03-23` | `2027-03-23` | `HOLIDAY` | Holi *(upcoming)* |

---

## 6. Important Notes & Caveats

1. **Notices RBAC:** The backend ([notice.routes.js](../backend/src/routes/notice.routes.js)) only allows `ADMIN` and `TEACHER` roles to create, edit, or delete notices — students can only read them. The 6 student-council/club notices are therefore authored by their faculty coordinators.
2. **How `PENDING` vs `PARTIALLY_PAID` Works in Fee Summary:** [FeeSummaryRepository.js](../backend/src/repositories/FeeSummaryRepository.js) classifies a student as `PARTIALLY_PAID` whenever total historical payments exceed `₹0` across *all* invoices. That is why the 15 `PENDING` students are modeled as new December admissions with a single unpaid Dec 2026 invoice (due `2026-12-28`).
3. **Today's Attendance:** The seed reference date (`2026-12-20`) is a **Sunday**, so students show `NOT_MARKED` for today and the latest attendance day is Saturday, `2026-12-19` (unlocked for demo editing).
4. **Top Defaulters / Attendance After Live Demos:** If you approve/reject pending UPI payments or edit attendance during a demo, counts will naturally change until you reset school `808`.
5. **Not Seeded (Optional):** `BugReport` entries, `ImportJob` history, and browser-specific `PushSubscription` records were intentionally omitted.
6. **Assignment Submission URLs:** Submissions use safe public PDF URLs (`w3.org` / `pdfobject.com`) so clicking them in the browser previews a real PDF.

---

## 7. Safely Resetting the Demo School

To reset and re-seed **only** VidyaVihar Public School (`808`) without affecting any of the other 6 schools (`660`, `661`, `2004`, `321`, `333`, `1421`), plans, features, or `SUPER_ADMIN` accounts:

```powershell
cd backend
node prisma/seedDemoSchool.js --reset
```

> **Warning:** Do **not** run `prisma/seed.js` against the shared database — it calls `deleteMany()` across all tables.
