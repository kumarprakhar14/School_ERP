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
  class?: { id?: string; name?: string } | null;
  teacher?: { id?: string; name?: string } | null;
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
  student?: Pick<AuthUser, 'id' | 'name' | 'erpId' | 'studentProfile' | 'email' | 'phoneNo'>;
  payments?: FeePaymentItem[];
  school?: {
    id?: string;
    name?: string;
    code?: string;
    settings?: (SchoolSettings & { contactInfo?: string | null }) | null;
  };
}

export type FeeSummaryStatus = 'NO_FEES' | 'PAID' | 'PARTIALLY_PAID' | 'PENDING' | 'OVERDUE';

export interface FeeSummaryItem {
  student: {
    id: string;
    name: string;
    erpId: string;
    classDetails?: string;
  };
  totalAmount: number; // paise
  dueAmount: number; // paise
  dueDate?: string | null;
  status: FeeSummaryStatus;
}

export interface FeeHistoryItem {
  id: string;
  type: 'Invoice' | 'Payment';
  invoiceNumber: string;
  amount: number; // paise
  date: string;
  dueDate?: string | null;
  remarks?: string | null;
  month?: number | null;
  year?: number | null;
  paymentMode?: string | null;
  referenceNo?: string | null;
  status?: PaymentStatus | FeeStatus | string | null;
  student?: {
    id: string;
    name: string;
    erpId: string;
    studentProfile?: Record<string, unknown> | null;
  } | null;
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
  createdAt?: string;
  receiptNumber?: string;
  invoice?: FeeInvoiceItem;
  school?: {
    id?: string;
    name?: string;
    code?: string;
    settings?: (SchoolSettings & { contactInfo?: string | null }) | null;
  };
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

export interface DashboardActivityItem {
  id: string;
  type: string;
  description: string;
  timestamp: string;
}

export interface AttendanceTrendPoint {
  date: string;
  rate: number | null;
}

export interface AcademicSnapshotItem {
  className: string;
  studentCount: number;
}

export interface AdminDashboardStats {
  isNewSchool?: boolean;
  studentCount: number;
  teacherCount: number;
  classCount: number;
  attendanceTodayRate: number;
  feesCollected: number; // paise from backend
  pendingFees: number; // paise from backend
  schoolHealth: {
    attendance: string;
    fees: string;
    teacherActivity?: string;
    pendingActionsCount: number;
  };
  actionCenter: {
    attendancePendingCount: number;
    pendingFeeRecordsCount: number;
    recentNoticesText: string;
    recentImportsText: string;
  };
  academicSnapshot: AcademicSnapshotItem[];
  attendanceSnapshot: AttendanceTrendPoint[];
  financialSnapshot: {
    feesCollected: number; // paise from backend
    pendingFees: number; // paise from backend
    collectionRate: number;
  };
  activities: DashboardActivityItem[];
  attendanceStatus?: string | null;
  pendingAssignments?: number;
}

export interface StudentDashboardStats {
  attendanceStatus: string;
  pendingAssignments: number;
}

export type DashboardStatsResponse = Partial<AdminDashboardStats> & {
  attendanceStatus?: string | null;
  pendingAssignments?: number;
  [key: string]: unknown;
};

export interface AccountsPendingInvoiceSummary {
  id: string;
  invoiceNumber: string;
  studentId: string;
  studentName?: string | null;
  erpId?: string | null;
  totalAmount: number; // paise
  paidAmount: number; // paise
  outstandingAmount: number; // paise
  dueDate?: string | null;
  isOverdue: boolean;
}

export interface AccountsDashboardResponse {
  kpis: {
    totalCollected: number; // paise
    totalOutstanding: number; // paise
    overdueCount: number;
    paymentsThisMonthCount: number;
  };
  health: {
    collectionRateStatus: string;
    collectionRate: number;
    outstandingInvoicesStatus: string;
    recentActivityStatus: string;
  };
  priorities: {
    overdueInvoices: number;
    invoicesDueToday: number;
    paymentsReceivedToday: number;
  };
  pendingInvoices: AccountsPendingInvoiceSummary[];
  recentActivity: DashboardActivityItem[];
  notices: Array<{ id: string; title: string; createdAt: string }>;
  collectionSnapshot: {
    paidAmount: number; // paise
    outstandingAmount: number; // paise
    overdueAmount: number; // paise
  };
  collectionTrend: Array<{ name: string; amount: number }>; // amount in paise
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
  email?: string | null;
  phoneNo?: string | null;
  profileData?: Record<string, unknown>;
}

export interface UpdateUserPayload {
  name?: string;
  erpId?: string;
  password?: string;
  role?: Role;
  email?: string | null;
  phoneNo?: string | null;
  isPrimary?: boolean;
  profileData?: Record<string, unknown>;
  profilePic?: UploadFileInput | null;
}

export interface RequestEmailOtpPayload {
  email: string;
}

export interface RequestEmailOtpResponse {
  message: string;
  email: string;
  issuedAt: string;
  expiresAt: string;
  expiresInMinutes: number;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}

export interface VerifyEmailOtpPayload {
  otp: string;
  email?: string;
}

export interface VerifyEmailOtpResponse {
  message: string;
  email: string;
  verifiedAt: string;
  user: Pick<AuthUser, 'id' | 'erpId' | 'name' | 'role' | 'email' | 'phoneNo' | 'isPrimary'>;
}

export interface TriggerPasswordResetResponse {
  message: string;
  email: string;
  issuedAt: string;
  expiresAt: string;
  expiresInMinutes: number;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}

export type EmailChangeStage = 'PENDING_OLD_OTP' | 'PENDING_NEW_OTP' | 'COMPLETED';

export interface StartEmailChangePayload {
  currentPassword: string;
  newEmail: string;
}

export interface EmailChangeOtpStepResponse {
  message: string;
  requestId: string;
  stage: EmailChangeStage;
  otpTarget: 'old' | 'new';
  oldEmailMasked: string | null;
  newEmail: string;
  issuedAt: string;
  expiresAt: string;
  expiresInMinutes: number;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}

export interface VerifyEmailChangeOtpPayload {
  requestId: string;
  otp: string;
}

export interface ResendEmailChangeOtpPayload {
  requestId: string;
}

export interface CompleteEmailChangeResponse {
  message: string;
  email: string;
  emailVerifiedAt: string;
  revokeLinkSent: boolean;
  user: Pick<AuthUser, 'id' | 'erpId' | 'name' | 'role' | 'email' | 'emailVerifiedAt' | 'phoneNo' | 'isPrimary'>;
}

export interface SendEmailVerificationResponse {
  sent: boolean;
  message: string;
  email: string;
  issuedAt: string;
  expiresAt: string;
  expiryHours: number;
}

// ---------------------------------------------------------------------------
// Notifications, Search, Bugs & Imports
// ---------------------------------------------------------------------------

export interface UserNotificationItem {
  id: string;
  title: string;
  body: string;
  entityType?: string | null;
  entityId?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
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
  reportedBy?: {
    id: string;
    name: string;
    erpId?: string;
    role: Role;
    school?: { name?: string } | null;
  };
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
  studentName?: string | null;
  erpId?: string | null;
  className?: string | null;
  section?: string | null;
  raw?: Record<string, unknown>;
  candidates?: Array<Pick<AuthUser, 'id' | 'name' | 'erpId'>>;
  [key: string]: unknown;
}

export interface FeeImportPreviewSummary {
  totalInvoiceAmount?: number;
  invoiceCount?: number;
  totalPaymentAmount?: number;
  paymentCount?: number;
  outstanding?: number;
  totalInvoices?: number;
  totalAmount?: number;
  rows?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Subscriptions, Plans, Features & Billing
// ---------------------------------------------------------------------------

export interface FeatureItem {
  id: string;
  key: string;
  name: string;
  category: string;
  description?: string | null;
  icon?: string | null;
  displayOrder?: number;
  isCore?: boolean;
  isActive?: boolean;
}

export interface PlanFeatureMappingItem {
  id: string;
  planId: string;
  featureId: string;
  isEnabled: boolean;
  limitValue?: number | null;
  limitUnit?: string | null;
  feature: FeatureItem;
}

export interface SubscriptionPlanItem {
  id: string;
  name: string;
  description?: string | null;
  badge?: string | null;
  isDefault?: boolean;
  isPublic?: boolean;
  isActive?: boolean;
  displayOrder?: number;
  pricing?: Array<{
    id: string;
    interval: string;
    price: number;
    currency: string;
    isActive: boolean;
  }>;
  features?: PlanFeatureMappingItem[];
}

export interface SchoolSubscriptionItem {
  id: string;
  planId: string;
  status: string;
  startsAt: string;
  expiresAt?: string | null;
  notes?: string | null;
  plan: { id?: string; name: string };
  activatedBy?: { name: string } | null;
}

export interface FeatureOverrideItem {
  id: string;
  featureId: string;
  isEnabled: boolean;
  limitValue?: number | null;
  reason?: string | null;
  isActive: boolean;
  feature: FeatureItem;
}

export interface GlobalFeatureFlagItem {
  id: string;
  featureId: string;
  isEnabled: boolean;
  reason?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedBy?: { name?: string } | null;
  feature: FeatureItem;
}

export interface FeatureEvaluationEntry {
  enabled: boolean;
  source: string;
  code: string;
  message?: string;
  limit?: { value: number; unit: string } | null;
}

export interface FeatureDiagnosticsResponse {
  evaluations: Record<string, FeatureEvaluationEntry>;
}

export interface BillingOrderItem {
  id: string;
  schoolId: string;
  planPricingId: string;
  purpose: string;
  provider?: string | null;
  amount: number | string;
  currency: string;
  status: string;
  createdAt: string;
  school?: { id?: string; name: string; code?: string } | null;
  planPricing?: {
    interval?: string;
    plan?: { name?: string } | null;
  } | null;
}
