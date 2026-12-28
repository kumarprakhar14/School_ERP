# Teacher Guide

*Last Modified:* 25 December 2026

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

From the top-right **Profile** menu you can reach **My Profile** (read-only), **Notification History**, and **Log out**.

---

## Dashboard

When you open the Dashboard, you will see:

- **Notice Board** — All active announcements published for your school that are visible to you (targeted to Teachers or Everyone). Each notice shows the title, message, the person who posted it, and when. Notices you authored can be edited or deleted by you.
- **Teacher Shortcuts** — Quick-access buttons to jump directly to **Mark Attendance** or **Post Assignment**.
- **Post an Announcement** — A simple form to publish a notice. Fill in a title, write the message, and choose who should see it using the **audience checkboxes**: you can select Everyone, or any combination of Students, Teachers, and Accounts. If you tick all individual roles, the system automatically treats it as Everyone. Click **Publish Notice** and it will appear on the relevant dashboards immediately.
- **Edit or Delete a Notice** — You can click the **Edit** button on any notice you posted to update its title, message, or audience. Edited notices show a subtle **Edited** label. Use the **Delete** button to permanently remove a notice.

---

## Attendance

This is where you mark and manage daily student attendance for your classes.

### How to mark attendance

1. Open **Attendance** from the sidebar.
2. You will see a dropdown showing your **assigned sections for today**. The sections you teach (based on the timetable for the current day) are listed here automatically. If you are also a class teacher for a section, it will appear with a "Class Teacher" label.
3. Select the section you want to mark attendance for.
4. The date is set to today by default. You can change it to mark attendance for a past date (you cannot mark future dates).
5. Click **Fetch List**. The list of students in that section will appear.
6. For each student, choose **Present** or **Absent**. You can also click "Mark All Present" or "Mark All Absent" at the top to set everyone at once.

### Saving attendance

After marking, you have these options:

- **Save Temp** — Saves your work temporarily. You can still come back and make changes. The attendance is not finalized yet. A reminder will prompt you to lock it before leaving.
- **Lock Attendance** — Saves the attendance and locks it. Once locked, it cannot be accidentally overwritten. You can still unlock it if you need to make corrections.
- **Unlock** — Unlocks a locked record so you can make changes.
- **Final Save** — Permanently finalizes the attendance. After final save, the record is locked permanently and cannot be edited.

> Locked attendance records are automatically finalized after **48 hours** by a nightly system job. You will be warned if you try to leave the page with unsaved changes.

> Note: Although the system supports a "Leave" attendance status, the Teacher UI only offers Present and Absent toggles.

---

## Time Table

The Time Table page shows your personal weekly schedule — every class you are assigned to teach, on which day, during which period, and in which section.

You can view the full week at a glance. This helps you quickly check what classes you have for the day or the week ahead. The timetable is built and managed by the school Admin — you can only view it here.

---

## Academics

The Academics page shows all the classes and sections that are assigned to you. You can see how many students are enrolled in each of your sections.

This page is useful to get a quick overview of your student distribution without going through each class individually.

> Note: Adding, editing, or deleting classes and sections is handled by the school Admin. Teachers can only view this information.

---

## Assignments

This is where you create and manage assignments for your students.

### Creating an assignment

1. Click **New Assignment**.
2. Fill in the assignment details:
   - **Title** — A clear name for the assignment (e.g., "Chapter 5 Practice Problems").
   - **Description** — Instructions for the students.
   - **Due Date** — The deadline for submission.
   - **Section** — Choose which section the assignment is for.
   - **File** *(optional)* — Attach a file such as a PDF question paper or reference document.
3. Click **Create**. The assignment will immediately appear for students in that section.

### Viewing submissions

Click on any assignment to see a list of all student submissions. You can see which students have submitted their work and download their files. Students who haven't submitted yet will not appear in the list.

> You can only create and view assignments for sections you are assigned to. Assignments cannot be edited or deleted after posting — verify title, section, due date, and attachment before clicking Post Assignment.

---

## Permissions & Role Boundaries

| Capability | Teacher Access | Notes |
|---|---|---|
| Notices | View Teacher & Everyone notices; Create, Edit & Delete **your own** notices only | Cannot edit/delete notices posted by other teachers or the Admin |
| Daily Attendance | Mark, Save Temp, Lock, Unlock, Finalize for your assigned sections | Auto-finalized after 48 hours |
| Time Table | Read-only personal weekly schedule | Built and managed by the Admin |
| Academics | Read-only view of your assigned classes/sections + students | Mutations require Admin |
| Assignments | View, create, view submissions | Cannot submit as a teacher; cannot edit/delete after posting |
| Fees & Reports | Not accessible | Restricted to Admin and Accounts roles |
| Admin modules (/admin/*) | Not accessible | "Access Denied" |
| Profile | Self-service Email OTP | You can update your own email via OTP verification; contact your school Admin for other profile changes |
