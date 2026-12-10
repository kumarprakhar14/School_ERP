import type { AuthUser, Role, SchoolSettings } from './auth';

export interface PaginationParams {
  page?: number;
  limit?: number;
  q?: string;
  search?: string;
  sortBy?: string;
  order?: 'asc' | 'desc';
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiMessageResponse {
  message: string;
}

export interface ApiSuccessEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
}

/** React Native FormData file tuple compatible with Multer endpoints. */
export interface NativeFilePart {
  uri: string;
  name: string;
  type: string;
}

export type UploadFileInput = NativeFilePart | Record<string, unknown>;

// ---------------------------------------------------------------------------
// Academics & Timetable
// ---------------------------------------------------------------------------

export type DayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY';

export interface SectionSummary {
  id: string;
  name: string;
  classId?: string;
  isArchived?: boolean;
  class?: {
    id?: string;
    name: string;
  };
}

export interface ClassSummary {
  id: string;
  name: string;
  schoolId?: string;
  isArchived?: boolean;
  sections?: SectionSummary[];
}

export interface SubjectItem {
  id: string;
  name: string;
  code?: string | null;
  schoolId?: string;
}

export interface PeriodItem {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  schoolId?: string;
}

export interface TimeTableEntryItem {
  id: string;
  classId: string;
  sectionId: string;
  subjectId: string;
  teacherId: string;
  periodId: string;
  dayOfWeek: DayOfWeek;
  class?: { id?: string; name: string };
  section?: { id?: string; name: string };
  subject?: SubjectItem;
  period?: PeriodItem;
  teacher?: {
    id: string;
    user?: { id?: string; name: string; erpId?: string };
  };
}

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LEAVE';

export interface AttendanceRecordItem {
  id?: string;
  sectionId: string;
  studentId: string;
  date: string;
  status: AttendanceStatus;
  isLocked?: boolean;
  isSaved?: boolean;
  lockedAt?: string | null;
  remarks?: string | null;
  student?: Pick<AuthUser, 'id' | 'name' | 'erpId'>;
  section?: SectionSummary;
}

export interface SaveAttendancePayload {
  sectionId: string;
  date: string;
  records: Array<{ studentId: string; status: AttendanceStatus; remarks?: string }>;
  isLocked?: boolean;
}

export interface AttendanceSectionDatePayload {
  sectionId: string;
  date: string;
}

// ---------------------------------------------------------------------------
// Notices & Assignments
// ---------------------------------------------------------------------------

export interface NoticeItem {
  id: string;
  title: string;
  content: string;
  targetRoles?: Role[];
  attachmentUrl?: string | null;
  createdBy?: string | null;
  author?: { id?: string; name: string; role?: Role } | null;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateNoticePayload {
  title: string;
  content: string;
  targetRoles?: Role[];
}

export interface UpdateNoticePayload {
  title?: string;
  content?: string;
  targetRoles?: Role[];
}

export interface AssignmentSubmissionItem {
  id: string;
  assignmentId: string;
  studentId: string;
  fileUrl: string;
  submittedAt: string;
  student?: Pick<AuthUser, 'id' | 'name' | 'erpId'>;
}

export interface AssignmentItem {
  id: string;
  title: string;
  description?: string | null;
  fileUrl?: string | null;
  dueDate: string;
  sectionId: string;
  section?: SectionSummary;
  createdAt?: string;
  submissions?: AssignmentSubmissionItem[];
  _count?: { submissions: number };
}

export interface CreateAssignmentPayload {
  title: string;
  description?: string;
  dueDate: string;
  sectionId: string;
  file?: UploadFileInput | null;
}

// ---------------------------------------------------------------------------
// Fees, Invoices, Payments & UPI
// ---------------------------------------------------------------------------

export type FeeStatus = 'PENDING' | 'PAID' | 'OVERDUE';
export type PaymentStatus = 'SUCCESS' | 'PENDING_VERIFICATION' | 'REJECTED';

export interface FeeInvoiceItem {
  id: string;
  invoiceNumber: string;
  studentId: string;
  schoolId?: string;
  month: number;
  year: number;
  totalAmount: number; // paise
  paidAmount?: number; // paise
  dueAmount?: number; // paise
  dueDate?: string | null;
  remarks?: string | null;
  status?: FeeStatus | string;
  createdAt?: string;
  student?: Pick<AuthUser, 'id' | 'name' | 'erpId' | 'studentProfile'>;
  payments?: FeePaymentItem[];
  school?: SchoolSettings & { name?: string; code?: string };
}

export interface FeePaymentItem {
  id: string;
  invoiceId: string;
  amount: number; // paise
  paymentMode?: string | null;
  referenceNo?: string | null;
  utr?: string | null;
  screenshotUrl?: string | null;
  remarks?: string | null;
  status: PaymentStatus;
  paidAt: string;
  receiptNumber?: string;
  invoice?: FeeInvoiceItem;
  school?: SchoolSettings & { name?: string; code?: string };
}

export interface CreateInvoicePayload {
  studentId: string;
  amount: number | string; // INR float/string (converted to paise on backend)
  month: number;
  year: number;
  dueDate?: string | null;
  remarks?: string | null;
}

export interface RecordPaymentPayload {
  invoiceId: string;
  amount: number | string; // INR float/string
  paymentMode?: string;
  referenceNo?: string;
  remarks?: string | null;
}

export interface UpiUriResponse {
  uri: string;
  amount: number; // paise
  upiId?: string | null;
  merchantName?: string | null;
  invoiceNumber?: string;
}

// ---------------------------------------------------------------------------
// Dashboard & Academic Calendar
// ---------------------------------------------------------------------------

export type CalendarDayStatus = 'WORKING' | 'HOLIDAY' | 'VACATION';

export interface AcademicCalendarStatusResponse {
  date?: string;
  status: CalendarDayStatus;
  isWorkingDay?: boolean;
  reason?: string | null;
  source?: string;
}

export interface AcademicCalendarOverrideItem {
  id: string;
  schoolId: string;
  startDate: string;
  endDate: string;
  status: CalendarDayStatus;
  reason?: string | null;
  createdAt?: string;
}

export interface DashboardStatsResponse {
  totalStudents?: number;
  totalTeachers?: number;
  todayAttendanceRate?: number;
  feesCollected?: number; // paise
  pendingFees?: number; // paise
  attendanceTrend?: Array<{ date: string; rate: number }>;
  attendanceStatus?: string | null;
  pendingAssignments?: number;
  [key: string]: unknown;
}

export interface AccountsDashboardResponse {
  kpis?: Record<string, number>;
  collectionHealth?: Record<string, unknown>;
  priorities?: Array<Record<string, unknown>>;
  pendingInvoices?: FeeInvoiceItem[];
  collectionSnapshot?: Array<{ name: string; amount: number }>;
  recentActivity?: Array<Record<string, unknown>>;
  notices?: NoticeItem[];
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export interface ReportFilterParams extends PaginationParams {
  preset?: string;
  startDate?: string;
  endDate?: string;
  classId?: string;
  sectionId?: string;
  threshold?: number;
}

export interface ReportEnvelope<T> {
  metadata?: Record<string, unknown>;
  data: T;
  pagination?: PaginationMeta;
}

// ---------------------------------------------------------------------------
// Users, Schools & Super Admin Platform
// ---------------------------------------------------------------------------

export interface SchoolItem {
  id: string;
  code: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
  validUntil: string;
  isArchived: boolean;
  createdAt?: string;
  settings?: SchoolSettings | null;
  _count?: Record<string, number>;
}

export interface CreateSchoolPayload {
  name: string;
  code: string;
  validUntil: string;
  themeColor?: string;
  description?: string;
  adminName?: string;
  adminEmail?: string;
  adminPassword?: string;
}

export interface UpdateSchoolPayload {
  name?: string;
  validUntil?: string;
  themeColor?: string;
  description?: string;
}

export interface UpdateSchoolSettingsPayload {
  themeColor?: string;
  description?: string;
  logoUrl?: string | null;
  merchantName?: string;
  upiId?: string;
  logo?: UploadFileInput | null;
}

export interface CreateUserPayload {
  name: string;
  role: Role;
  password?: string;
  schoolId?: string;
  contactDetails?: string;
  profileData?: Record<string, unknown>;
}

export interface UpdateUserPayload {
  name?: string;
  erpId?: string;
  password?: string;
  role?: Role;
  contactDetails?: string;
  isPrimary?: boolean;
  profileData?: Record<string, unknown>;
  profilePic?: UploadFileInput | null;
}

// ---------------------------------------------------------------------------
// Notifications, Search, Bugs & Imports
// ---------------------------------------------------------------------------

export interface UserNotificationItem {
  id: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
  notificationLog: {
    id: string;
    title: string;
    body: string;
    entityType?: string | null;
    entityId?: string | null;
    createdAt: string;
  };
}

export interface NotificationsListResponse {
  notifications: UserNotificationItem[];
  pagination: PaginationMeta;
  unreadCount: number;
}

export interface SearchResultItem {
  id: string;
  type: string;
  title: string;
  subtitle?: string;
}

export type BugStatus = 'OPEN' | 'IN_PROGRESS' | 'CLOSED';

export interface BugReportItem {
  id: string;
  title: string;
  description: string;
  screenshots: string[];
  status: BugStatus;
  createdAt: string;
  reportedBy?: Pick<AuthUser, 'id' | 'name' | 'erpId' | 'role'>;
}

export type FeeImportStatus =
  | 'UPLOADED'
  | 'VALIDATED'
  | 'MATCHED'
  | 'AWAITING_RESOLUTION'
  | 'READY_FOR_PREVIEW'
  | 'CONFIRMED'
  | 'FAILED';

export interface FeeImportAmbiguousRow {
  rowNumber: number;
  raw?: Record<string, unknown>;
  candidates?: Array<Pick<AuthUser, 'id' | 'name' | 'erpId'>>;
  [key: string]: unknown;
}

export interface FeeImportPreviewSummary {
  totalInvoices?: number;
  totalAmount?: number;
  rows?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Subscriptions, Plans, Features & Billing
// ---------------------------------------------------------------------------

export interface SubscriptionPlanItem {
  id: string;
  name: string;
  description?: string | null;
  badge?: string | null;
  isDefault?: boolean;
  isPublic?: boolean;
  isActive?: boolean;
  pricing?: Array<{
    id: string;
    interval: string;
    price: number;
    currency: string;
    isActive: boolean;
  }>;
}

export interface FeatureItem {
  id: string;
  key: string;
  name: string;
  category: string;
  description?: string | null;
  isCore?: boolean;
  isActive?: boolean;
}

export interface BillingOrderItem {
  id: string;
  schoolId: string;
  planPricingId: string;
  purpose: string;
  amount: number | string;
  currency: string;
  status: string;
  createdAt: string;
}
