# Admin Guide

*Last Modified:* 25 December 2026

The Admin is the school administrator — the person who runs the day-to-day digital operations of the school. You have full access to everything within your school: adding users, setting up classes, managing the timetable, viewing fees, publishing notices, and more.

When you log in for the first time, the Dashboard shows a **Setup Checklist** to guide you through the recommended steps to get your school ready. Once you have completed the initial setup, you will see the full operational dashboard instead.

---

## Your Sidebar at a Glance

| Sidebar Item | What it does |
|---|---|
| **Dashboard** | School-wide overview, stats, action items, and the notice board |
| **Users** | Add and manage all staff and student accounts |
| **Data Import** | Bulk-upload students, teachers, or fee records from CSV files |
| **Academics** | Manage classes and sections |
| **Time Table** | Set up subjects, periods, and the class schedule |
| **Fees** | View fee summaries, record payments, and verify UPI payments submitted by students |
| **Academic Calendar** | Manage school holidays, vacations, and special working days |
| **Reports** | View attendance insights and fee collection reports |

From the top-right **Profile** menu you can also reach **School Settings** (update your school's name, logo, theme color, description, and UPI payment details) and **My Profile**.

---

## Dashboard

The Admin Dashboard is your daily operational view. Here is what you will find:

- **Key Stats** — Total students, teachers, classes, today's attendance rate, total fees collected, and total pending fees — all at a glance.
- **School Operational Snapshot** — A quick health summary showing attendance status, fee collection rate, teacher activity, and recent import activity.
- **Today's Action Center** — A focused list of things that need your attention: how many classes have not marked attendance yet, how many fee invoices are still pending, recent notices, and the latest data import status.
- **Recent Campus Activities** — A live timeline of what has happened recently: new users added, payments received, attendance submitted, notices published, and bulk imports completed.
- **Student Class Distribution** — A chart showing how many students are enrolled in each class.
- **Attendance Trend** — A 7-day line chart showing how attendance has been tracking across the school.
- **Financial Snapshot** — Collected vs. pending fees with a collection rate percentage.
- **Notice Board** — All published announcements are shown here in reverse chronological order. Each notice shows the title, full message, the person who posted it, and when it was posted.

### Posting a Notice

You can publish an announcement directly from the Dashboard. Scroll down to the **Post a Notice** section (or click the "Post Notice" action in the Action Center) and fill in the form:

- **Title** — A short, clear headline for the announcement (e.g., "Parent-Teacher Meeting on June 10th").
- **Message** — The full content of the notice. You can write multiple lines.
- **Audience** — Choose who should see this notice using the checkboxes provided:
  - **Everyone** (default) — Visible to all users: students, teachers, and accounts staff. Select this checkbox to target the entire school.
  - **Students** — Only students will see this notice on their dashboard.
  - **Teachers** — Only teachers will see this notice.
  - **Accounts** — Only accounts staff will see this notice.
  - You can **select multiple roles at once** by checking multiple boxes (e.g., Students and Teachers but not Accounts).
  - If you select all roles individually, the system automatically treats it as **Everyone**.

Click **Publish Notice** and it will appear immediately on the dashboards of all users who match the selected audience.

> Notices stay visible until they are deleted. Users will only ever see notices that were addressed to their role (or to everyone) — they never see notices meant for other roles.

### Editing and Deleting a Notice

You can edit a published notice at any time by clicking the **Edit** button on a notice card. You can update the title, message, or audience. After saving, a subtle **Edited** label will appear on the notice to let readers know it was updated after its original publication.

To permanently remove a notice, click the **Delete** button on the notice card. This action cannot be undone.

---

## Users

This is where you manage everyone in your school — teachers, students, and accounts staff.

### Viewing Users

The Users page shows all accounts in your school. You can filter the list by role (Teacher, Student, Accounts, Admin) and search by name or ERP ID. Each user card shows their role, ERP ID, class/section (for students), and current status.

### Adding a New User

Click **Add User** and fill in the form:

- **Name** — the person's full name.
- **Role** — choose Teacher, Student, Accounts, or Admin.
- **Password** — set an initial password (minimum 6 characters). If left blank, the default password `password123` is used.
- **For Students** — you must also select which class section to enroll them in.
- **For Teachers** — you can optionally set a designation (e.g., "Mathematics Teacher"). To assign the teacher to sections, use the **checkbox-based section selector**: classes are shown as expandable groups, and you tick each section the teacher should be assigned to. You can assign a teacher to multiple sections across different classes at once.

The ERP ID is automatically generated by the system based on your school code. You do not need to set it manually.

### Editing a User

Click on any user to open their full profile page. From there you can:

- Update their name, ERP ID, password, contact details, and profile picture.
- Change their section enrollment (students) or designation and section assignments (teachers). Section assignments for teachers use the same **checkbox-based multi-select interface** — simply check or uncheck sections to update the assignment.
- Transfer the "primary admin" flag to another admin account.

### Managing User Status

Each user can be individually:

- **Disabled** — The user's account is deactivated. They cannot log in but their data is kept intact. You can re-enable them at any time.
- **Archived** — The user is soft-deleted. They disappear from default listings and cannot log in. You can restore them later.

> The **primary** admin account cannot be disabled or archived to prevent accidental lockout.

---

## Data Import

The Data Import page lets you bulk-upload multiple records at once instead of adding them one by one. This is ideal when onboarding a new school year.

### Downloading a Template

Before uploading, always download the correct template file first. The template shows you exactly which columns are required and in what format. Templates are available for:

- **Students** — columns: Student Name, Class, Section, Contact, Admission Date
- **Teachers** — columns: Teacher Name, Designation, Contact, Assigned Sections
- **Fees** — columns: ERP ID, Student Name, Father Name, Class Name, Section, Total Fee, Amount Paid, Month, Year, Payment Mode, Reference No, Remarks

### Importing Students or Teachers

1. Click **Import Students** (or Teachers).
2. Upload your filled CSV file.
3. The system processes it and shows you how many records were successfully imported.
4. If some rows fail, a CSV error report is automatically downloaded listing which rows had problems and why.

### Importing Fees (Multi-Step Wizard)

Fee import is a guided multi-step process to make sure records match correctly before anything is saved:

1. **Upload** — Upload your fees CSV file.
2. **Validate** — The system checks the data for format errors.
3. **Match** — The system tries to match each row to an existing student by ERP ID and name.
4. **Reconcile** — Additional automatic matching pass.
5. **Resolve Ambiguities** — If any rows could not be matched automatically, you are shown a list and asked to manually pick the correct student for each.
6. **Preview** — Review exactly what will be created (invoices and payments) before anything is saved.
7. **Confirm** — Commit the import. All matched fee records are created in the system.

---

## Academics

This page shows the full academic structure of your school — all classes and their sections.

### What you can do here

- **Add a Class** — Click "Add Class" and give it a name (e.g., `10`, `11`, `LKG`). Class names must be unique within your school.
- **Add a Section** — Inside any class card, click "Add Section" to create a section (e.g., `A`, `B`, `Science`). Section names must be unique within a class.
- **Edit a Class or Section** — Click the Edit button on any class or section to rename it.
- **Delete a Section** — Click the delete icon on a section to remove it. Note: a section can only be deleted if it has no students or timetable entries linked to it.

---

## Time Table

The Timetable section is where you build the weekly class schedule. It has three layers:

### Subjects

First, define the subjects taught in your school (e.g., Mathematics, English, Science). Each subject can optionally have a short code (e.g., MATH).

- Click **Add Subject** to create one.
- To remove a subject, click the delete icon next to it. Subjects with active timetable entries cannot be removed.

### Periods

Periods are the time slots in a school day (e.g., Period 1: 8:00 AM – 8:45 AM, Lunch Break: 1:00 PM – 1:30 PM).

- Click **Add Period** to create a time slot with a name, start time, and end time.
- You can edit or delete periods as needed.

### Timetable Entries

With classes, sections, subjects, teachers, and periods all set up, you can now create timetable entries — each entry connects:

- A **Class + Section** (e.g., Class 10 – Section A)
- A **Subject** (e.g., Mathematics)
- A **Teacher** (e.g., Mr. Rajesh Gupta)
- A **Period** (e.g., Period 1)
- A **Day of the Week** (e.g., Monday)

The system prevents double-booking: a teacher cannot be scheduled in two places at the same time, and a section cannot have two subjects in the same period on the same day.

You can filter the timetable view by class, section, or teacher.

---

## Attendance

Attendance lets you view, mark, save, lock, unlock, and finalize daily attendance for any class or section on any date up to today. You reach it from the Dashboard **Today's Action Center → "Mark Attendance →"** (when classes are pending) or directly via the Attendance page.

### How to mark attendance

1. Open **Attendance**.
2. Select the **Class**, **Section**, and **Date** (defaults to today; you cannot mark future dates).
3. Click **Fetch List**. The list of students in that section will appear.
4. For each student, choose **Present** or **Absent**. You can also click "Mark All Present" or "Mark All Absent" at the top to set everyone at once.

### Saving attendance

After marking, you have these options:

- **Save Temp** — Saves your work temporarily. You can still come back and make changes. The attendance is not finalized yet.
- **Lock Attendance** — Saves the attendance and locks it. Once locked, it cannot be accidentally overwritten. You can still unlock it if you need to make corrections.
- **Unlock** — Reopens a locked (but not yet final) record so you can make corrections.
- **Final Save** — Permanently finalizes the attendance. After final save, the record is locked permanently and cannot be edited.

> Locked attendance records are automatically finalized after **48 hours** by a nightly system job. You will be warned if you try to leave the page with unsaved changes.

---

## Assignments

This is where you create and manage assignments for your students.

### Creating an assignment

1. Click **New Assignment**.
2. Fill in the assignment details:
   - **Title** — A clear name for the assignment (e.g., "Chapter 5 Practice Problems").
   - **Description** — Instructions for the students.
   - **Due Date** — The deadline for submission.
   - **Class & Section** — Choose which class and section the assignment is for.
   - **File** *(optional)* — Attach a file such as a PDF question paper or reference document.
3. Click **Create**. The assignment will immediately appear for students in that section.

### Viewing submissions

Click on any assignment to see a list of all student submissions. You can see which students have submitted their work and download their files. Students who haven't submitted yet will not appear in the list.

> You can only create and view assignments for sections you are assigned to. Assignments cannot be edited or deleted after posting — verify title, section, due date, and attachment before clicking Post Assignment.

---

## Fees

As an Admin, you have visibility into the school's fee data and can also generate invoices, record payments, and verify UPI payments submitted by students.

### Fee Summary

When you open the Fees page, you see a **summary table** showing all students in the school with their fee status:

- **Student Name & ERP ID** — who the record belongs to.
- **Class/Section** — the student's current class.
- **Total Amount** — total fee charged to the student.
- **Amount Paid** — how much has been received so far.
- **Due Amount** — the remaining outstanding balance.
- **Status** — the current fee status:
  - **Paid** — all invoices have been fully paid.
  - **Pending** — an invoice exists but no payment has been recorded yet.
  - **Partially Paid** — some payment received, but balance remains.
  - **Overdue** — unpaid balance with a due date that has already passed.
  - **No Fees** — no invoices have been generated for this student yet.

You can search by student name or ERP ID and filter by status. For students with **No Fees**, you can click **Create Invoice** to bill them. For all other students, click **View History** to see their transactions.

### Generating a Fee Invoice

To charge a student's account for a particular month:

1. Click **Create Invoice**.
2. Fill in the details:
   - **Student** — Search for and select the student.
   - **Amount** — Enter the fee amount.
   - **Month** — The month the fee is for (1–12).
   - **Year** — The year the fee is for.
   - **Due Date** *(optional)* — Set a payment deadline.
   - **Remarks** *(optional)* — Any notes (e.g., "June Tuition Fee").
3. Click **Create**. An invoice number is automatically generated by the system (e.g., `INV-2026-6-XXXXX`).

> Each invoice is specific to a month and year. You can create multiple invoices for the same student for different months.

### Recording a Payment

Once you receive a fee payment from a student, record it here:

1. Click **Record Payment**.
2. Fill in the payment details:
   - **Invoice** — Select the invoice this payment is against.
   - **Amount** — The amount received.
   - **Payment Mode** *(optional)* — e.g., Cash, Online, Cheque, Card.
   - **Reference Number** *(optional)* — Transaction ID or cheque number.
   - **Remarks** *(optional)* — Any notes.
3. Click **Record Payment**. The payment is logged immediately and the student's fee status updates accordingly.

### Editing and Deleting Fee Records

If you need to correct a mistake, you can edit or delete existing invoices and payments:

- **Edit Invoice** — Update the amount, month, year, due date, or remarks on an invoice.
- **Delete Invoice** — Permanently removes the invoice and **all its associated payments**. Use this carefully — this action cannot be undone.
- **Edit Payment** — Update the amount, payment mode, reference number, or remarks on a recorded payment.
- **Delete Payment** — Removes a single payment record without affecting the invoice.

### Viewing and Downloading Invoices & Receipts

Every row in the Transaction History has a **document icon** (📄) on the right. Clicking it opens a formatted PDF document:

- For an **Invoice** row — opens the full fee invoice showing the student's name, class, invoice number, billing period, amount, balance due, and payment status watermark (PAID / PARTIALLY PAID / PENDING). The invoice includes the school logo and a QR code for authenticity verification.
- For a **Payment** row — opens the payment receipt with the same details plus the payment mode and reference number.

On desktop, the PDF is previewed directly in the browser. On mobile, a **Download PDF** button is provided instead. Both views include a **Download PDF** button to save or print the document.

### UPI Payment Verification

When a student submits a UPI payment proof (UTR number and optional screenshot) through the app, it appears in a **Pending Verification** queue.

To review and action it:

1. Open the **Fees** section from the sidebar.
2. Navigate to the **Verification** tab.
3. Each entry shows the student's name, invoice details, UTR number, amount, and any attached screenshot.
4. Cross-check the UTR with your bank/UPI records.
5. Click **Approve** to confirm — the invoice will be marked as paid and the student is notified. Or click **Reject** if the payment cannot be verified.

> Only payments with status **Pending Verification** appear in this queue. Approved and rejected payments move out of the queue automatically.

> For full day-to-day fee management (creating invoices, recording payments), the **Accounts** role has dedicated tools in their panel. Admins share these capabilities with Accounts.

---

## Academic Calendar

The Academic Calendar page lets you manage school-level overrides to the default working schedule. Every date that is not explicitly overridden follows a system default: **Monday to Saturday is a Working Day**, and **Sunday is a Holiday**.

You only need to add an override when you want to deviate from this default — for example, to mark a festival holiday, declare a vacation period, or designate a specific Sunday as a working day.

### Viewing the Calendar

The Academic Calendar page shows a table of all existing overrides for your school. Each entry shows:

- **Start Date** and **End Date** — the date range the override applies to.
- **Status** — the type of override (see below).
- **Reason / Occasion** — a description of why the override was created (e.g., "Summer Vacation", "Diwali").

You can filter the list by month using the **month picker** in the top-right corner of the page.

### Override Types

| Status | Description |
|---|---|
| **Working Day** | Marks a normally non-working day (e.g., a Sunday) as a working day. End date is automatically set to the same as Start Date. |
| **Holiday** | Marks a single day as a holiday. End date is automatically set to the same as Start Date. |
| **Vacation** | Marks a multi-day period (e.g., summer break) as non-working. You must set both a Start Date and an End Date. |

### Adding an Override

1. Click **Add Override**.
2. In the form that appears:
   - **Status Type** — choose whether this is a Working Day, Holiday, or Vacation.
   - **Start Date** — the first date of the override.
   - **End Date** — only editable when the status is **Vacation**. For Working Day and Holiday, the end date is automatically set to match the start date.
   - **Reason / Occasion** — Required for Holiday and Vacation types. Optional for Working Day.
3. Click **Save Override**.

> If the dates you enter overlap with an existing override, the system will show a conflict error. Resolve the conflict by deleting or editing the existing entry first.

### Editing and Deleting an Override

Click the **Edit** icon (pencil) on any override row to open the edit form with the current values pre-filled. Make your changes and click **Save Override**.

Click the **Delete** icon (trash) on any override row. A confirmation dialog will appear. Confirm to delete — the affected dates will revert to the system default status.

> Deleting an override does not affect past attendance records. It only changes how future dates are interpreted.

---

## Reports & Insights

The Reports page gives you a data-driven view of your school's attendance and financial performance. It is accessible from **Reports** in the sidebar.

### Tabs

As an Admin, you have access to two report tabs:

- **Attendance Insights** — data about student attendance.
- **Fee Insights** — data about fee collections and defaulters.

### Using the Filter Bar

Before viewing reports, use the **Filter Bar** at the top of the page to set the scope of data:

- **Date Range** — Choose a preset time window:
  - *Today*, *This Week*, *This Month*, *Last Month*, *This Year*, or *Custom Range*.
  - For **Custom Range**, you must also fill in a **Start Date** and **End Date**.
- **Class (Optional)** — Filter results to a specific class only.
- **Section (Optional)** — Further narrow results to a specific section within the chosen class. This field is only enabled after a class is selected.

Click **Apply Filters** to load the report data with your selected filters. Reports default to **This Month** when you first open the page.

### Attendance Insights

The Attendance tab displays four summary cards at the top followed by two detailed panels:

**Summary Cards:**
- **Working Days** — Total number of school working days in the selected period.
- **Total Present** — Cumulative count of student-present records across all days.
- **Total Absent** — Cumulative count of student-absent records across all days.
- **Avg. Attendance Rate** — The average attendance percentage across the school, shown as a progress bar.

**Detailed Panels:**
- **Top 10 Attendance** — A ranked list of the 10 students with the highest attendance percentage in the selected period. Each entry shows the student's name, ERP ID, attendance percentage, and total days present.
- **Low Attendance** — A list of students whose attendance falls below **75%** in the selected period. Each entry shows the student's name, ERP ID, and their current attendance percentage highlighted in red. If no students are below the threshold, a green "All Good!" message is shown.

### Fee Insights

The Fee tab displays four summary cards followed by two detailed panels:

**Summary Cards:**
- **Expected Amount** — Total fee amount billed (all invoices) within the selected period.
- **Collected Amount** — Total amount received through recorded payments.
- **Outstanding** — Remaining unpaid balance (Expected minus Collected).
- **Collection Rate** — The percentage of billed fees that have been collected, shown as a progress bar.

**Detailed Panels:**
- **Payment Methods** — A horizontal bar breakdown showing how much was collected through each payment mode (e.g., Cash, Online, Cheque). Bars are proportional to the total collected amount.
- **Fee Defaulters** — A table listing students with overdue, unpaid invoices. Each row shows the student's name, class and section, the pending amount, and how many days overdue the invoice is.

---

## School Settings

This page lets you customize how your school appears in the application and configure payment details. It is reached from the top-right **Profile menu → School Settings**.

- **School Name** (read-only) — Your school's official name. To change it, please contact your Super Admin.
- **Theme Color** — Choose a brand color that will be used as the accent color across the interface.
- **School Logo** — Upload your school's logo image (max 2MB). The logo will appear in the sidebar and on the login screen.
- **Description** — Add a short description of your school.
- **Merchant Name (UPI)** — The name that appears on UPI payment requests (e.g., your school's name).
- **School UPI ID** — Your school's UPI ID (e.g., `yourschool@okaxis`). This is required for students to pay fees via UPI.

Click **Save Changes** to apply your updates. Theme color and logo updates take effect immediately across the UI.

> Changes here only affect the visual appearance and payment configuration. No user data or academic records are impacted.

---

## Permissions & Role Boundaries

| Capability | Admin Access | Notes |
|---|---|---|
| Users (all roles in school) | Full CRUD-like management | Cannot disable/archive the primary admin account |
| Bulk Data Import | Full access | Students, Teachers, Fee Records |
| Academic Calendar | Create/Edit/Delete overrides | Mon–Sat working / Sun holiday by default |
| Academics (Classes/Sections) | Create/Edit/Delete | Foundation for Users, Attendance, Timetable |
| Time Table | Full editing | Prevents teacher/section double-booking |
| Daily Attendance | Mark, Save Temp, Lock, Unlock, Finalize | Auto-finalized after 48 hours |
| Assignments | Create & view submissions | Cannot edit/delete after posting |
| Fees & UPI Verification | Create/Edit/Delete invoices & payments; verify UPI | Shared with Accounts role |
| Reports & Insights | Attendance & Fee Insights | Filterable by date, class, section |
| School Settings | Theme, logo, description, UPI info | School name is read-only |
| Super Admin routes | Not accessible | Platform-level management is internal |

---

## Suggested First-Time Setup Sequence

1. **School Settings** — Set your theme color, upload your logo, and enter your UPI Merchant Name and UPI ID.
2. **Academics** — Add your classes and sections.
3. **Users or Data Import** — Add or import your teachers (with section assignments) and students.
4. **Time Table** — Add subjects, periods, and build the weekly schedule.
5. **Dashboard** — Post your first notice.
6. **Daily operations** — Mark attendance, record fees, and review reports.
