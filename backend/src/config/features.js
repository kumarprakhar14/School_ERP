export const FEATURES = {
  ATTENDANCE: 'attendance',
  FEES: 'fees',
  ASSIGNMENTS: 'assignments',
  TIMETABLE: 'timetable',
  BULK_IMPORT: 'bulk_import',
  REPORTS: 'reports',
  ACADEMIC_CALENDAR: 'academic_calendar',
  NOTICES: 'notices',
  STUDENTS: 'students',
  TEACHERS: 'teachers',
};

export const FEATURE_CATALOG = [
  { key: FEATURES.STUDENTS, name: 'Student Management', category: 'Core', isCore: true, displayOrder: 1, description: 'Manage student profiles and enrollments' },
  { key: FEATURES.TEACHERS, name: 'Teacher Management', category: 'Core', isCore: true, displayOrder: 2, description: 'Manage teacher profiles and section assignments' },
  { key: FEATURES.NOTICES, name: 'Notices & Announcements', category: 'Core', isCore: true, displayOrder: 3, description: 'Publish school-wide and role-targeted notices' },
  { key: FEATURES.ATTENDANCE, name: 'Attendance Tracking', category: 'Academics', isCore: false, displayOrder: 4, description: 'Daily section attendance marking and locking' },
  { key: FEATURES.ASSIGNMENTS, name: 'Assignments', category: 'Academics', isCore: false, displayOrder: 5, description: 'Create and collect student assignments' },
  { key: FEATURES.TIMETABLE, name: 'Timetable', category: 'Academics', isCore: false, displayOrder: 6, description: 'Manage subjects, periods, and class timetables' },
  { key: FEATURES.ACADEMIC_CALENDAR, name: 'Academic Calendar', category: 'Academics', isCore: false, displayOrder: 7, description: 'Manage working days, holidays, and vacation overrides' },
  { key: FEATURES.FEES, name: 'Fee & UPI Management', category: 'Finance', isCore: false, displayOrder: 8, description: 'Fee invoices, payments, and UPI verification' },
  { key: FEATURES.REPORTS, name: 'Analytics & Reports', category: 'Analytics', isCore: false, displayOrder: 9, description: 'Attendance and fee collection reports' },
  { key: FEATURES.BULK_IMPORT, name: 'Bulk Excel Import', category: 'Operations', isCore: false, displayOrder: 10, description: 'Import students, teachers, and fees from spreadsheets' },
];
