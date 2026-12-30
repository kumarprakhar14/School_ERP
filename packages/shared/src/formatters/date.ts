const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export type DateInput = Date | string | number;

export interface ISTDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  dayOfWeek: number; // 0 (Sun) - 6 (Sat)
  hours24: number; // 0-23
  minutes: number; // 0-59
  seconds: number; // 0-59
}

export type ISTDateFormat = 'short' | 'medium' | 'long' | 'dd-mm-yyyy' | 'datetime';

function parseDate(input: DateInput): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === 'number') {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;
    // Interpret bare YYYY-MM-DD as midnight IST so date strings never shift backward.
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-').map(Number);
      const utcMs = Date.UTC(y!, m! - 1, d!, 0, 0, 0) - IST_OFFSET_MS;
      return new Date(utcMs);
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/**
 * Deterministic wall-clock components in Asia/Kolkata (UTC+05:30) regardless of device TZ/ICU.
 */
export function toISTDateParts(input: DateInput): ISTDateParts | null {
  const date = parseDate(input);
  if (!date) return null;

  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    dayOfWeek: shifted.getUTCDay(),
    hours24: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
    seconds: shifted.getUTCSeconds(),
  };
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata (IST), replacing `.toISOString().split('T')[0]`.
 */
export function toISTDateString(input: DateInput = new Date()): string {
  const parts = toISTDateParts(input);
  if (!parts) return '';
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${parts.year}-${m}-${d}`;
}

/**
 * Deterministic pure-JS date/time formatter in IST (independent of device Intl/ICU).
 */
export function formatDateIST(input: DateInput, format: ISTDateFormat = 'medium'): string {
  const parts = toISTDateParts(input);
  if (!parts) return '';

  const dd = String(parts.day).padStart(2, '0');
  const mm = String(parts.month).padStart(2, '0');
  const monthName = MONTHS_SHORT[parts.month - 1] ?? '';
  const dayName = DAYS_SHORT[parts.dayOfWeek] ?? '';

  switch (format) {
    case 'dd-mm-yyyy':
      return `${dd}/${mm}/${parts.year}`;
    case 'short':
      return `${parts.day} ${monthName}`;
    case 'medium':
      return `${parts.day} ${monthName} ${parts.year}`;
    case 'long':
      return `${dayName}, ${parts.day} ${monthName} ${parts.year}`;
    case 'datetime': {
      const period = parts.hours24 >= 12 ? 'PM' : 'AM';
      const h12 = parts.hours24 % 12 || 12;
      const min = String(parts.minutes).padStart(2, '0');
      return `${parts.day} ${monthName} ${parts.year}, ${h12}:${min} ${period}`;
    }
  }
}

/**
 * Shift a bare 'YYYY-MM-DD' calendar string by whole days.
 * Pure UTC arithmetic — never touches device timezone or Intl, so the
 * returned calendar day always matches the input string's day (no drift).
 * Returns the input unchanged when it is not a valid bare date string.
 */
export function shiftYMD(ymd: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return ymd;
  const [, y, m, d] = match;
  const shifted = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d) + days));
  const yy = String(shifted.getUTCFullYear()).padStart(4, '0');
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export interface MonthGridCell {
  /** 'YYYY-MM-DD' for the cell. */
  ymd: string;
  /** Day-of-month number (1-31). */
  day: number;
  /** True when the cell belongs to the displayed month (false = neighbour-month padding). */
  inMonth: boolean;
}

/**
 * Monday-first calendar grid for a month, including leading/trailing
 * neighbour-month padding cells (flagged via `inMonth: false`). Always a
 * whole number of weeks. Monday-first matches the SchoolChakra school week
 * convention (Mon-Sat working, Sun holiday by default).
 *
 * @param year - Full year, e.g. 2026.
 * @param month - 1-12.
 */
export function buildMonthGrid(year: number, month: number): MonthGridCell[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const firstWeekday = (first.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const startMs = first.getTime() - firstWeekday * 86_400_000;
  const totalCells = Math.ceil((firstWeekday + totalDays) / 7) * 7;
  const cells: MonthGridCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const d = new Date(startMs + i * 86_400_000);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    cells.push({
      ymd: `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      day,
      inMonth: y === year && m === month,
    });
  }
  return cells;
}

/**
 * Deterministic relative time formatter mirroring web Navbar behavior without Intl.RelativeTimeFormat.
 */
export function formatRelativeTime(input: DateInput, now: DateInput = new Date()): string {
  const target = parseDate(input);
  const base = parseDate(now);
  if (!target || !base) return '';

  const diffSeconds = Math.floor((base.getTime() - target.getTime()) / 1000);
  if (diffSeconds < 60) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return diffMinutes === 1 ? '1 minute ago' : `${diffMinutes} minutes ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;

  return formatDateIST(target, 'medium');
}
