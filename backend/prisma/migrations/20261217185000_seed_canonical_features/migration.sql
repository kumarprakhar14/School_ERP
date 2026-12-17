-- Seed canonical feature keys idempotently so requireFeature routes never fail with FEATURE_NOT_FOUND
INSERT INTO "Feature" ("id", "key", "name", "category", "description", "displayOrder", "isCore", "isActive", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid()::text, 'students', 'Student Management', 'Core', 'Manage student profiles and enrollments', 1, true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'teachers', 'Teacher Management', 'Core', 'Manage teacher profiles and section assignments', 2, true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'notices', 'Notices & Announcements', 'Core', 'Publish school-wide and role-targeted notices', 3, true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'attendance', 'Attendance Tracking', 'Academics', 'Daily section attendance marking and locking', 4, false, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'assignments', 'Assignments', 'Academics', 'Create and collect student assignments', 5, false, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'timetable', 'Timetable', 'Academics', 'Manage subjects, periods, and class timetables', 6, false, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'academic_calendar', 'Academic Calendar', 'Academics', 'Manage working days, holidays, and vacation overrides', 7, false, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'fees', 'Fee & UPI Management', 'Finance', 'Fee invoices, payments, and UPI verification', 8, false, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'reports', 'Analytics & Reports', 'Analytics', 'Attendance and fee collection reports', 9, false, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'bulk_import', 'Bulk Excel Import', 'Operations', 'Import students, teachers, and fees from spreadsheets', 10, false, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- Backfill PlanFeature mappings for any existing active plans missing feature rows
INSERT INTO "PlanFeature" ("id", "planId", "featureId", "isEnabled", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, p."id", f."id", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "SubscriptionPlan" p
CROSS JOIN "Feature" f
WHERE p."isActive" = true
ON CONFLICT ("planId", "featureId") DO NOTHING;

-- Ensure any existing school without an active/trial/grace subscription receives the default plan if configured
INSERT INTO "SchoolSubscription" ("id", "schoolId", "planId", "status", "startsAt", "expiresAt", "notes", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, s."id", dp."id", 'ACTIVE', CURRENT_TIMESTAMP, s."validUntil", 'Backfilled default plan on feature gating migration', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "School" s
CROSS JOIN LATERAL (
  SELECT "id" FROM "SubscriptionPlan" WHERE "isDefault" = true AND "isActive" = true ORDER BY "displayOrder" ASC LIMIT 1
) dp
WHERE NOT EXISTS (
  SELECT 1 FROM "SchoolSubscription" ss WHERE ss."schoolId" = s."id"
);
