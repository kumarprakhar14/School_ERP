# TODO

## User Database
### Current Schema
```sql
model User {
  id             String   @id @default(uuid())
  schoolId       String? // Nullable for SUPER_ADMIN
  school         School?  @relation(fields: [schoolId], references: [id])
  erpId          String
  passwordHash   String
  role           UserRole
  name           String
  profilePicUrl  String?
  contactDetails String?
  isActive       Boolean  @default(true)
  isArchived     Boolean  @default(false)
  isPrimary      Boolean  @default(false)
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  studentProfile StudentProfile?
  teacherProfile TeacherProfile?

  authoredNotices Notice[]
  feeInvoices     FeeInvoice[]           @relation("FeeInvoiceStudent")
  createdInvoices FeeInvoice[]           @relation("FeeInvoiceCreator")
  receivedPayments Payment[]             @relation("PaymentReceiver")
  attendances     Attendance[]
  submissions     AssignmentSubmission[]
  reportedBugs    BugReport[]
  pushSubscriptions       PushSubscription[]
  notificationPreferences Json?
  userNotifications       UserNotification[]
  activatedSubscriptions  SchoolSubscription[] @relation("SubscriptionActivator")
  updatedOverrides        SchoolFeatureOverride[] @relation("OverrideUpdater")
  updatedGlobalFlags      GlobalFeatureFlag[] @relation("GlobalFlagUpdater")
  createdCalendarOverrides AcademicCalendarOverride[] @relation("OverrideCreator")

  @@unique([schoolId, erpId]) // Unique per school
  @@index([schoolId, name])
  @@index([schoolId, role])
}
```

### Ideation
1. name
2. role
3. class/section
4. erpId
5. school
6. primaryPhoneNo
7. secondaryPhoneNo?
8. email address?
9. aadhar no.
10. correspondance address
11. 

### Proposed Schema
```sql
model User {
  id                 String   @id @default(uuid())
  schoolId           String? // Nullable for SUPER_ADMIN
  school             School?  @relation(fields: [schoolId], references: [id])
  erpId              String
  passwordHash       String
  role               UserRole
  name               String
  profilePicUrl      String?
  primaryPhoneNumber String //Cannot be nullable
  secondaryPhoneNumber String?
  isActive       Boolean  @default(true)
  isArchived     Boolean  @default(false)
  isPrimary      Boolean  @default(false)
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  studentProfile StudentProfile?
  teacherProfile TeacherProfile?

  authoredNotices Notice[]
  feeInvoices     FeeInvoice[]           @relation("FeeInvoiceStudent")
  createdInvoices FeeInvoice[]           @relation("FeeInvoiceCreator")
  receivedPayments Payment[]             @relation("PaymentReceiver")
  attendances     Attendance[]
  submissions     AssignmentSubmission[]
  reportedBugs    BugReport[]
  pushSubscriptions       PushSubscription[]
  notificationPreferences Json?
  userNotifications       UserNotification[]
  activatedSubscriptions  SchoolSubscription[] @relation("SubscriptionActivator")
  updatedOverrides        SchoolFeatureOverride[] @relation("OverrideUpdater")
  updatedGlobalFlags      GlobalFeatureFlag[] @relation("GlobalFlagUpdater")
  createdCalendarOverrides AcademicCalendarOverride[] @relation("OverrideCreator")

  @@unique([schoolId, erpId]) // Unique per school
  @@index([schoolId, name])
  @@index([schoolId, role])
}
```