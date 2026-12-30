/**
 * Shared date helpers for the SchoolChakra webapp.
 *
 * Date values are ISO calendar strings ('YYYY-MM-DD'). The backend stores
 * academic-calendar dates as UTC midnight, so all display formatting parses
 * with `T00:00:00Z` and formats in the UTC timezone — the displayed calendar
 * day always matches the stored string, with no local-timezone drift.
 *
 * Week convention: Monday-first (Indian school week; Sunday is the default
 * holiday unless overridden in the Academic Calendar).
 */

/** Local-today as 'YYYY-MM-DD' (matches the browser's calendar day). */
export const getLocalTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 'YYYY-MM-DD' -> { year, month (0-based), day } */
export const parseYMD = (ymd) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return { year: y, month: m - 1, day: d };
};

/** (year, 0-based month, day) -> 'YYYY-MM-DD' */
export const formatYMD = (year, month0, day) =>
  `${year}-${String(month0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/** 'YYYY-MM' slice of a 'YYYY-MM-DD' string. */
export const getMonthStr = (ymd) => ymd.slice(0, 7);

/** 'YYYY-MM-DD' -> '5 Mar 2026' (or '5 Mar' without the year). UTC-safe. */
export const formatDisplayDate = (ymd, { includeYear = true } = {}) =>
  new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });

/** (year, 0-based month) -> 'March 2026'. */
export const getMonthLabel = (year, month0) =>
  new Date(Date.UTC(year, month0, 1)).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** 'YYYY-MM' -> 'March 2026' ('' for empty input). */
export const formatMonthLabel = (monthStr) => {
  if (!monthStr) return '';
  const [y, m] = monthStr.split('-');
  return getMonthLabel(Number(y), Number(m) - 1);
};

/** Number of days in a (year, 0-based month), UTC-safe. */
export const daysInMonth = (year, month0) =>
  new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();

/** Shift a (year, 0-based month) pair by whole months. */
export const addMonths = (year, month0, delta) => {
  const d = new Date(Date.UTC(year, month0 + delta, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
};

/** Shift a 'YYYY-MM-DD' string by whole days, UTC-safe. */
export const shiftYMD = (ymd, days) => {
  const { year, month, day } = parseYMD(ymd);
  const d = new Date(Date.UTC(year, month, day + days));
  return formatYMD(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

/** Monday-first weekday labels for calendar headers. */
export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Build a 6-week-or-less Monday-first grid of day cells for a month.
 * Leading/trailing cells belong to the neighbouring months (`inMonth: false`).
 * Each cell: { ymd, day, inMonth, isToday }.
 */
export const buildMonthGrid = (year, month0, todayStr = getLocalTodayStr()) => {
  const firstWeekday = (new Date(Date.UTC(year, month0, 1)).getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  const currentTotal = daysInMonth(year, month0);
  const cells = [];

  // Leading days from the previous month
  const prevYear = month0 === 0 ? year - 1 : year;
  const prevMonth = month0 === 0 ? 11 : month0 - 1;
  const prevTotal = daysInMonth(prevYear, prevMonth);
  for (let i = firstWeekday - 1; i >= 0; i--) {
    const day = prevTotal - i;
    cells.push({ ymd: formatYMD(prevYear, prevMonth, day), day, inMonth: false });
  }

  // Days of the displayed month
  for (let day = 1; day <= currentTotal; day++) {
    cells.push({ ymd: formatYMD(year, month0, day), day, inMonth: true });
  }

  // Trailing days of the next month to complete the last row
  const nextYear = month0 === 11 ? year + 1 : year;
  const nextMonth = month0 === 11 ? 0 : month0 + 1;
  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    cells.push({ ymd: formatYMD(nextYear, nextMonth, nextDay), day: nextDay, inMonth: false });
    nextDay++;
  }

  return cells.map((c) => ({ ...c, isToday: c.ymd === todayStr }));
};

/** True when 'YYYY-MM-DD' falls between min/max inclusive (either may be empty). */
export const isWithinRange = (ymd, min, max) =>
  (!min || ymd >= min) && (!max || ymd <= max);