export interface GuideModuleMeta {
  id: 'home' | 'super-admin' | 'admin' | 'teacher' | 'student' | 'accounts';
  title: string;
  markdown: string;
}

const HOME_MD = `# Welcome to the SchoolChakra User Guide

SchoolChakra is an all-in-one school management platform that helps administrators, teachers, students, and accounts staff manage their daily school operations from a single place — with no paperwork and no confusion.

This guide covers everything you need to know to use the application confidently, from your very first login to day-to-day operations. Pick a module below that matches your role to get started.

---

## What is SchoolChakra?

SchoolChakra is a role-based platform. This means that what you see and what you can do in the application depends entirely on your role. There are five roles in the system:

- **Super Admin** — The platform owner who manages all schools registered on the system.
- **Admin** — The school administrator who runs day-to-day operations of a specific school.
- **Teacher** — Teaching staff who mark attendance, manage assignments, and post notices.
- **Student** — Students who can view their timetable, assignments, fees, and notices.
- **Accounts** — Finance staff who manage fee invoices and record payments.

---

## How Do I Log In?

1. Open the app and you will see the **Login** screen.
2. Enter the **ERP ID** and **Password** given to you by your school administrator or the platform team.
3. Tap **Sign In**. You will be taken directly to your role-specific dashboard.

> If you forget your password or do not have credentials, please contact your school administrator.

---

## Navigating the Application

Once logged in, open the **navigation drawer** from the top-left menu button. Every section in the menu is a module of the application. Tap any item to open that module.

The drawer header also shows your **school's name and logo**, so you always know which school's data you are viewing.

At the bottom of the drawer, you will find two helpful items:
- **Report an Issue** — Use this to report any bugs or problems you notice in the app.
- **User Guide** — Opens this guide, which you are currently reading.

---

## Your Profile

You can access your profile by tapping your name or avatar in the **top navigation bar**. From there you can view your account details, update your contact information, and change your profile picture.

---

## Select a Guide Module

Each guide module explains exactly what that role can do — screen by screen, feature by feature. Select the module that matches your role to continue.`;

const SUPER_ADMIN_MD = `# Super Admin Guide

The Super Admin is the platform-level owner of SchoolChakra. You are responsible for registering schools on the platform, managing their subscription, and overseeing the health of the entire system. You are not tied to any single school — you see everything.

When you log in, you land on the **Super Admin Dashboard** which gives you a bird's-eye view of all schools registered on the platform.

---

## Your Sidebar at a Glance

| Sidebar Item | What it does |
|---|---|
| **Dashboard** | Overview of all schools and platform health |
| **Schools** | Register, manage, and control all school accounts |
| **Administrators** | Create and manage other Super Admin accounts |
| **Plans** | Define and manage subscription plans and their pricing tiers |
| **Features** | Manage platform feature keys and add-ons |
| **Catalog** | Review plans with pricing tiers and feature entitlements |
| **Billing** | View and manage school subscription orders |
| **Bug Reports** | View and action bug reports submitted by users |
| **Global Flags** | Manage emergency platform kill switches |

---

## Dashboard

The Super Admin Dashboard is your command center. It shows you a summary of all schools on the platform, including how many are active, inactive, or archived. From here you can quickly inspect any school's status.

---

## Schools

This is the most important section for a Super Admin. Here you can see every school registered on the platform with its name, status, and subscription details.

### What you can do here

**Register a new school**
Tap **Add School** and fill in the school details:
- School Name — the full name of the school.
- School Code — a short unique code (e.g., "660") used to generate ERP IDs for that school's users.
- Valid Until — the subscription expiry date. After this date, non-admin users of that school will not be able to log in.
- Theme Color — choose a brand color for the school's interface.
- Description — an optional short description.
- Admin Name & Password — if you fill these in, the system automatically creates the school's first Admin account with the ERP ID \`{code}001\` (e.g., \`660001\`). This is the easiest way to set up a new school.

**View a school's details**
Tap any school row to open its full detail page. From there you can manage the school's settings, administrators, subscription plan, feature overrides, and billing orders.

**Control a school's status**
Each school has three independent controls:
- **Disable / Enable** — Disabling a school marks it as INACTIVE. All users except the admin can no longer log in. Enabling it restores access.
- **Archive / Restore** — Archiving soft-deletes the school and hides it from default listings. No one can log in to an archived school. You can restore it later.
- **Delete** — This permanently and irreversibly deletes the school along with all its data (users, classes, attendance records, fees, etc.). Use this only as a last resort and only when you are absolutely sure.

**Edit a school's details**
You can update the school's name, subscription expiry date, and appearance settings at any time.

---

## Administrators

This section shows all Super Admin accounts on the platform. You can create additional Super Admin users here if you need more than one person to manage the platform.

- Each Super Admin has a system-wide ERP ID and can log in without being tied to any school.
- You can view your own profile, update your information, and manage platform super admin accounts.
- The **primary** Super Admin account cannot be disabled or deleted. To transfer the primary status to another account, tap **Make Primary** next to that administrator.

---

## Bug Reports

All users — regardless of their school — can submit bug reports directly from the drawer using the **Report an Issue** button. Those reports all land here.

### What you can do here

- View all submitted bug reports, including who reported it, which school they belong to, and any screenshots they attached.
- Change the **status** of a bug report:
  - **Open** — newly submitted, not yet reviewed.
  - **In Progress** — acknowledged and being worked on.
  - **Closed** — resolved.
- Filter reports by status or search across titles, users, and schools.

---

## Plans

The Plans section is where you manage the subscription tiers available on the platform.

### What you can do here

- **Create a Plan** — Define a new subscription plan with a name and description.
- **Add Pricing Tiers** — Each plan can have multiple pricing options (e.g., Monthly at ₹999/month, Yearly at ₹9,999/year). Add as many tiers as you need.
- **Edit or Delete Plans and Pricing** — Update plan details or remove outdated pricing options at any time.
- **Assign Features to Plans** — Open **Manage Features** on a plan to toggle modules and set limits.

> Plans define *what* a school gets access to. To activate a plan for a specific school, go to that school's detail page (in the **Schools** section) and assign the plan from there.

---

## Billing

The Billing section gives you a full view of subscription orders across all schools on the platform.

### What you can do here

- **View All Orders** — See every billing order ever placed across all schools, including the plan, pricing tier, and status.
- **View a School's Orders** — Open a school's **Billing** tab to see a specific school's purchase history.
- **Create an Order** — Manually generate a test billing order for a school.
- **Simulate Payment** — In testing or staging environments, use the Simulate option to confirm a pending payment without going through a real payment provider. This is used for internal testing only.`;

const ADMIN_MD = `# Admin Guide

The Admin is the school administrator — the person who runs the day-to-day digital operations of the school. You have full access to everything within your school: adding users, setting up classes, managing the timetable, viewing fees, publishing notices, and more.

When you log in for the first time, the Dashboard shows a **Setup Checklist** to guide you through the recommended steps to get your school ready. Once you have completed the initial setup, you will see the full operational dashboard instead.

---

## Your Sidebar at a Glance

| Sidebar Item | What it does |
|---|---|
| **Dashboard** | School-wide overview, stats, action items, and the notice board |
| **Users** | Add and manage all staff and student accounts |
| **Data Import** | Bulk-upload students, teachers, or fee records from CSV/Excel files |
| **Academic Calendar** | Manage school holidays, vacations, and special working days |
| **Academics** | Manage classes and sections |
| **Time Table** | Set up subjects, periods, and the class schedule |
| **Fees** | View fee summaries and verify UPI payments submitted by students |
| **Reports** | View attendance insights and fee collection reports |
| **School Settings** | Update your school's theme color, logo, UPI merchant info, and description |

---

## Dashboard

The Admin Dashboard is your daily operational view. Here is what you will find:

- **Key Stats** — Total students, teachers, classes, today's attendance rate, total fees collected, and total pending fees — all at a glance.
- **School Operational Snapshot** — A quick health summary showing attendance status, fee collection rate, teacher activity, and recent import activity.
- **Today's Action Center** — A focused list of things that need your attention: how many classes have not marked attendance yet, how many fee invoices are still pending, recent notices, and the latest data import status.
- **Recent Campus Activities** — A live timeline of what has happened recently.
- **Attendance Trend** — A 7-day line chart showing how attendance has been tracking across the school.
- **Financial Snapshot** — Collected vs. pending fees with a collection rate percentage.
- **Notice Board** — All published announcements are shown here in reverse chronological order.

### Posting a Notice

You can publish an announcement directly from the Dashboard:

- **Title** — A short, clear headline for the announcement.
- **Message** — The full content of the notice.
- **Audience** — Choose Everyone, or select any combination of Students, Teachers, and Accounts. If you select all individual roles, the system automatically treats it as Everyone.

### Editing or Deleting a Notice

Tap **Edit** on any notice card to update the title, message, or audience. Edited notices display an **Edited** badge. Tap **Delete** to permanently remove a notice.

---

## Users

This is where you manage everyone in your school — teachers, students, and accounts staff.

### Viewing Users
The Users screen shows all accounts in your school. You can filter the list by role (Teacher, Student, Accounts, Admin) and search by name or ERP ID.

### Adding a New User
Tap **Add User** and fill in the form:
- **Name** — the person's full name.
- **Role** — choose Teacher, Student, Accounts, or Admin.
- **Password** — set an initial password. If left blank, the default password \`password123\` is used.
- **For Students** — select which class section to enroll them in, and optionally set an admission date.
- **For Teachers** — set an optional designation and tick the class sections assigned to them.

The ERP ID is automatically generated by the system based on your school code.

### Editing a User
Tap any user card to open their full profile page where you can update their name, ERP ID, password, email, phone number, profile picture, class/section assignments, or transfer the Primary Admin flag.

### Managing User Status
- **Disable / Enable** — Deactivate login without removing records.
- **Archive / Restore** — Soft-delete from active listings or restore later.

> The **primary** admin account cannot be disabled or archived to prevent accidental lockout.

---

## Data Import

The Data Import screen lets you bulk-upload multiple records at once instead of adding them one by one.

### Downloading a Template
Always download and inspect the template first:
- **Students** — Student Name, Class, Section, Contact, Admission Date
- **Teachers** — Teacher Name, Designation, Contact, Assigned Sections
- **Fees** — ERP ID, Student Name, Father Name, Class Name, Section, Total Fee, Amount Paid, Month, Year, Payment Mode, Reference No, Remarks

### Importing Students or Teachers
1. Select **Students** or **Teachers**.
2. Share/download the template if needed, then pick your filled \`.xlsx\`, \`.xls\`, or \`.csv\` file.
3. Tap **Start Import**. If any rows fail validation, a CSV error report can be shared/saved immediately.

### Importing Fees (Multi-Step Wizard)
1. **Upload** — Pick your fees spreadsheet.
2. **Validate & Match** — System validates format and matches rows to students.
3. **Resolve Ambiguities** — Pick the matching student manually for any ambiguous rows.
4. **Preview & Confirm** — Review invoice/payment totals and confirm commit.

---

## Academics & Time Table

- **Academics** — Add/rename classes, add/rename sections, delete unused sections, and inspect section student rosters.
- **Time Table** — Define Subjects and Periods, then build the weekly timetable grid without teacher or section double-booking.

---

## School Settings

Customize your school's brand color (which updates the entire mobile app theme immediately), description, logo image, and UPI Merchant Name / UPI ID for fee collection.

---

## Fees & Verification

Admins can track student fee summaries, transaction history, edit or delete fee records, view/print PDFs, and **Approve / Reject** student-submitted UPI payment proofs in the **Verification** tab.

---

## Academic Calendar

Manage overrides to the default schedule (Mon–Sat Working, Sun Holiday):
- **Working Day** — Mark a Sunday or special day as working.
- **Holiday** — Single-day holiday (requires reason).
- **Vacation** — Multi-day break (requires start/end date and reason).

---

## Reports & Insights

Analyze school **Attendance Insights** (working days, top/low attendance students) and **Fee Insights** (expected, collected, outstanding, collection rate, payment methods breakdown, and overdue defaulters).`;

const TEACHER_MD = `# Teacher Guide

As a Teacher, the application gives you the tools you need to manage attendance, post assignments, publish announcements, and keep track of your teaching schedule — all in one place. You only see data that is relevant to the classes and sections you are assigned to.

---

## Your Sidebar at a Glance

| Sidebar Item | What it does |
|---|---|
| **Dashboard** | Notice board, quick shortcuts, and a form to post announcements |
| **Attendance** | Mark daily attendance for your assigned classes |
| **Time Table** | View your personal teaching schedule |
| **Academics** | See the classes and sections you are assigned to |
| **Assignments** | Create assignments for your sections and view student submissions |

---

## Dashboard

- **Notice Board** — Active announcements published for your school.
- **Teacher Shortcuts** — Quick actions to jump to Attendance or Assignments.
- **Post an Announcement** — Publish notices to Everyone or selected roles, and edit or delete your posted notices.

---

## Attendance

1. Open **Attendance** from the drawer.
2. Choose one of your **assigned sections** for the selected IST date.
3. Mark students Present or Absent (or use Mark All Present / Absent).
4. **Save Temp** to save a draft, **Lock Attendance** to prevent accidental changes, **Unlock** if edits are needed, or **Final Save** to finalize permanently.

> You will be warned before leaving with unsaved attendance changes.

---

## Time Table & Academics

- **Time Table** — Switch between Day View cards and the Week Grid for your personal teaching schedule.
- **Academics** — View the classes and sections you are assigned to along with student counts and rosters.

---

## Assignments

- Tap **New Assignment** to create assignments with title, instructions, section, due date, and optional file attachment.
- Expand any assignment to view student submissions and open submitted attachments.`;

const STUDENT_MD = `# Student Guide

As a Student, the application is your personal school portal. You can check your timetable, view and submit assignments, see your fees, and stay updated with notices from your school — all from one place.

---

## Your Sidebar at a Glance

| Sidebar Item | What it does |
|---|---|
| **Dashboard** | See today's attendance status, pending assignments, and school notices |
| **Academics** | View the subjects you study and their assigned teachers |
| **Time Table** | View your class schedule for the week |
| **Assignments** | View assignments given to your class and submit your work |
| **Fees** | Check your fee invoices, payment history, and outstanding balance |

---

## Dashboard

- **My Status** — Shows **Today's Attendance** and count of **Pending Assignments**.
- **Notice Board** — School announcements addressed to Students or Everyone.

---

## Academics, Time Table & Assignments

- **Academics** — Lists subjects and assigned teachers from your section timetable.
- **Time Table** — View daily schedule cards or the full weekly grid.
- **Assignments** — Review due dates, download resource attachments, and submit your completed file or link once per assignment.

---

## Fees, PDFs & UPI Payment

- **Fee Summary & History** — Check Total, Paid, Due amounts, status badges, and chronological transactions.
- **Invoice & Receipt PDFs** — Tap any invoice or payment document icon to preview details and print/share an A4 PDF.
- **Pay via UPI** — Open an unpaid invoice, scan the QR code or tap **Open UPI App**, complete the payment, then submit your 12-digit **UTR number** and optional screenshot proof for verification.`;

const ACCOUNTS_MD = `# Accounts Guide

The Accounts role is responsible for managing all financial records for the school — generating fee invoices for students, recording payments, and keeping an eye on the overall fee collection status.

---

## Your Sidebar at a Glance

| Sidebar Item | What it does |
|---|---|
| **Dashboard** | Financial KPIs, collection snapshot, pending invoices, and notice board |
| **Fees** | Generate invoices, record payments, verify UPI proofs, and view fee summaries |
| **Reports** | View fee collection reports, payment method breakdowns, and defaulter lists |

---

## Fees Workspace

- **Fee Summary** — Search students, filter by Paid / Partially Paid / Pending / Overdue, and review dues.
- **Create Invoice & Record Payment** — Select a student, enter fee amounts in INR (stored accurately in paise), set month/year/due date, or log Cash/Online/Cheque receipts.
- **Edit & Delete** — Correct existing invoices or payments with confirmation prompts when deleting invoices linked to payments.
- **Invoices & Receipts PDF** — Generate and share formatted A4 PDF documents for any invoice or payment.
- **UPI Verification** — Review student-submitted UTR references and payment screenshots, then **Approve** or **Reject**.

---

## Fee Insights Reports

- Filter by Today, This Week, This Month, Last Month, This Year, or Custom Date Range, plus optional Class & Section filters.
- Inspect **Expected Amount**, **Collected Amount**, **Outstanding**, **Collection Rate**, **Payment Methods**, and **Fee Defaulters**.`;

export const GUIDE_MODULES: GuideModuleMeta[] = [
  { id: 'home', title: 'Introduction', markdown: HOME_MD },
  { id: 'super-admin', title: 'Super Admin Guide', markdown: SUPER_ADMIN_MD },
  { id: 'admin', title: 'Admin Guide', markdown: ADMIN_MD },
  { id: 'teacher', title: 'Teacher Guide', markdown: TEACHER_MD },
  { id: 'student', title: 'Student Guide', markdown: STUDENT_MD },
  { id: 'accounts', title: 'Accounts Guide', markdown: ACCOUNTS_MD },
];
