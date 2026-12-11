import { formatDateIST, toISTDateParts, type DateInput } from '../formatters/date';
import { formatINR, paiseToINR } from '../formatters/money';
import type { Role } from '../types/auth';
import type { AttendanceTrendPoint, NoticeItem } from '../types/domain';

const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const DAYS_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const DASHBOARD_TARGET_ROLES: Role[] = ['TEACHER', 'STUDENT', 'ACCOUNTS'];

/**
 * Deterministic time-of-day greeting evaluated in Asia/Kolkata (IST).
 */
export function getGreeting(now: DateInput = new Date(), eveningHour = 18): string {
  const parts = toISTDateParts(now);
  const hour = parts?.hours24 ?? 12;
  if (hour < 12) return 'Good Morning';
  if (hour < eveningHour) return 'Good Afternoon';
  return 'Good Evening';
}

/**
 * Deterministic full human-readable current date in IST (e.g., "Thursday, 12 June 2025").
 */
export function getCurrentDateText(now: DateInput = new Date()): string {
  const parts = toISTDateParts(now);
  if (!parts) return '';
  const weekday = DAYS_FULL[parts.dayOfWeek] ?? '';
  const month = MONTHS_FULL[parts.month - 1] ?? '';
  return `${weekday}, ${parts.day} ${month} ${parts.year}`;
}

/**
 * Compact relative time formatter matching web `AdminDashboard` activity feed rules.
 */
export function formatActivityTime(timestamp: DateInput, now: DateInput = new Date()): string {
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  const base = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(date.getTime()) || Number.isNaN(base.getTime())) return '';

  const diffMs = base.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return 'Yesterday';
  return formatDateIST(date, 'short');
}

export interface CompactINROptions {
  fromPaise?: boolean;
  includeThousands?: boolean;
  showSymbol?: boolean;
}

/**
 * Compact INR formatting matching AdminDashboard (lakhs >= 100k) and AccountsDashboard (lakhs + thousands).
 */
export function formatINRCompact(amount: number, options: CompactINROptions = {}): string {
  const { fromPaise = false, includeThousands = false, showSymbol = true } = options;
  const rupees = Number.isFinite(amount) ? (fromPaise ? paiseToINR(amount) : amount) : 0;
  const prefix = showSymbol ? '₹' : '';

  if (Math.abs(rupees) >= 100000) {
    return `${prefix}${(rupees / 100000).toFixed(2)}L`;
  }
  if (includeThousands && Math.abs(rupees) >= 1000) {
    return `${prefix}${(rupees / 1000).toFixed(1)}K`;
  }
  return formatINR(rupees, { fromPaise: false, showSymbol, decimals: 0 });
}

export interface AttendanceChartPoint {
  x: number;
  y: number;
  date: string;
  shortDate: string;
  rate: number;
}

export interface AttendanceChartGeometry {
  points: AttendanceChartPoint[];
  linePath: string;
  areaPath: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

/**
 * Pure geometry builder for AttendanceTrendChart (SVG line + area fill).
 */
export function buildAttendanceChartGeometry(
  data: AttendanceTrendPoint[] = [],
  width = 500,
  height = 150,
  padding = 20
): AttendanceChartGeometry {
  const activeDays = data.filter(
    (d): d is { date: string; rate: number } => typeof d.rate === 'number' && Number.isFinite(d.rate)
  );

  const xMin = padding;
  const xMax = width - padding;
  const yMin = padding;
  const yMax = height - padding;

  const points: AttendanceChartPoint[] = activeDays.map((d, index) => {
    const x =
      activeDays.length > 1
        ? xMin + (index / (activeDays.length - 1)) * (xMax - xMin)
        : (xMin + xMax) / 2;
    const clampedRate = Math.max(0, Math.min(100, d.rate));
    const y = yMax - (clampedRate / 100) * (yMax - yMin);
    return {
      x,
      y,
      date: d.date,
      shortDate: d.date.split(',')[0] ?? d.date,
      rate: clampedRate,
    };
  });

  const linePath = points.reduce(
    (acc, p, index) => acc + (index === 0 ? `M ${p.x} ${p.y}` : ` L ${p.x} ${p.y}`),
    ''
  );

  const first = points[0];
  const last = points[points.length - 1];
  const areaPath =
    first && last ? `${linePath} L ${last.x} ${yMax} L ${first.x} ${yMax} Z` : '';

  return { points, linePath, areaPath, xMin, xMax, yMin, yMax };
}

export interface CollectionSnapshotSegments {
  total: number;
  paidPct: number;
  outstandingPct: number;
  overduePct: number;
}

export function buildCollectionSnapshotSegments(snap?: {
  paidAmount: number;
  outstandingAmount: number;
  overdueAmount: number;
} | null): CollectionSnapshotSegments {
  if (!snap) {
    return { total: 0, paidPct: 0, outstandingPct: 0, overduePct: 0 };
  }
  const paid = Math.max(0, snap.paidAmount || 0);
  const outstanding = Math.max(0, snap.outstandingAmount || 0);
  const overdue = Math.max(0, snap.overdueAmount || 0);
  const total = paid + outstanding + overdue;
  if (total <= 0) {
    return { total: 0, paidPct: 0, outstandingPct: 0, overduePct: 0 };
  }
  return {
    total,
    paidPct: (paid / total) * 100,
    outstandingPct: (outstanding / total) * 100,
    overduePct: (overdue / total) * 100,
  };
}

/**
 * Matches web notice audience rule: selecting all 3 sub-roles normalizes to [] (Everyone).
 */
export function resolveDashboardNoticeAudiencePayload(selectedRoles: Role[]): Role[] {
  const isAllSelected = DASHBOARD_TARGET_ROLES.every((role) => selectedRoles.includes(role));
  return isAllSelected ? [] : selectedRoles;
}

export function isNoticeEdited(notice: Pick<NoticeItem, 'createdAt' | 'updatedAt'>): boolean {
  if (!notice.updatedAt) return false;
  const created = new Date(notice.createdAt).getTime();
  const updated = new Date(notice.updatedAt).getTime();
  return Number.isFinite(created) && Number.isFinite(updated) && updated - created > 1000;
}
