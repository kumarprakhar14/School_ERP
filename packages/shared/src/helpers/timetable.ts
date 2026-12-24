import type { DayOfWeek, PeriodItem, TimeTableEntryItem } from '../types/domain';

export const SCHOOL_DAYS: readonly DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

export const DAY_SHORT_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
  SUNDAY: 'Sun',
};

export function parseHHMMToMinutes(timeStr: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return Number.MAX_SAFE_INTEGER;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function sortPeriodsByStartTime(periods: PeriodItem[]): PeriodItem[] {
  return [...periods].sort(
    (a, b) => parseHHMMToMinutes(a.startTime) - parseHHMMToMinutes(b.startTime)
  );
}

export interface TimetableGrid {
  days: readonly DayOfWeek[];
  periods: PeriodItem[];
  getCell: (day: DayOfWeek, periodId: string) => TimeTableEntryItem | null;
}

export function buildTimetableGrid(
  periods: PeriodItem[],
  entries: TimeTableEntryItem[],
  days: readonly DayOfWeek[] = SCHOOL_DAYS
): TimetableGrid {
  const sortedPeriods = sortPeriodsByStartTime(periods);
  const lookup = new Map<string, TimeTableEntryItem>();

  for (const entry of entries) {
    const key = `${entry.dayOfWeek}::${entry.periodId}`;
    if (!lookup.has(key)) {
      lookup.set(key, entry);
    }
  }

  return {
    days,
    periods: sortedPeriods,
    getCell: (day, periodId) => lookup.get(`${day}::${periodId}`) ?? null,
  };
}

export function formatTimetableConflictMessage(params: {
  statusCode?: number;
  serverMessage?: string;
  day: DayOfWeek;
  periodName?: string;
  teacherName?: string;
}): string {
  const { statusCode, serverMessage = '', day, periodName = 'this period', teacherName = 'This teacher' } = params;
  if (statusCode !== 409) {
    return serverMessage || 'Failed to save entry';
  }
  const dayLabel = day.charAt(0) + day.slice(1).toLowerCase();
  if (serverMessage.toLowerCase().includes('teacher')) {
    return `${teacherName} is already assigned to another class during ${periodName} on ${dayLabel}.`;
  }
  return `This slot already has an entry for ${periodName} on ${dayLabel}. Remove it first.`;
}
