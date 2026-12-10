import { toISTDateParts } from '../formatters/date';
import type {
  AttendanceRecordItem,
  AttendanceStatus,
  ClassSummary,
  DayOfWeek,
  SaveAttendancePayload,
  TimeTableEntryItem,
} from '../types/domain';

const DAY_NAMES: readonly DayOfWeek[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

export interface AttendanceStats {
  total: number;
  present: number;
  absent: number;
  leave: number;
  presentPercentage: number;
}

export interface AttendanceDraftInitResult {
  records: Record<string, AttendanceStatus>;
  isLocked: boolean;
  isSaved: boolean;
  canEdit: boolean;
}

export interface EligibleTeacherSection {
  sectionId: string;
  classId: string;
  label: string;
  source: 'CLASS_TEACHER' | 'TIMETABLE';
}

export function getISTDayOfWeek(dateString: string): DayOfWeek | null {
  const parts = toISTDateParts(dateString);
  if (!parts) return null;
  return DAY_NAMES[parts.dayOfWeek] ?? null;
}

export function computeAttendanceStats(
  records: Record<string, AttendanceStatus>
): AttendanceStats {
  const values = Object.values(records);
  const total = values.length;
  let present = 0;
  let absent = 0;
  let leave = 0;

  for (const status of values) {
    if (status === 'PRESENT') present += 1;
    else if (status === 'ABSENT') absent += 1;
    else if (status === 'LEAVE') leave += 1;
  }

  const presentPercentage = total === 0 ? 0 : Math.round((present / total) * 1000) / 10;
  return { total, present, absent, leave, presentPercentage };
}

export function buildInitialAttendanceRecords(
  students: Array<{ userId: string }>,
  existingRecords: AttendanceRecordItem[]
): AttendanceDraftInitResult {
  const existingMap: Record<string, AttendanceStatus> = {};
  let isLocked = false;
  let isSaved = false;

  for (const record of existingRecords) {
    existingMap[record.studentId] = record.status;
    if (record.isLocked) isLocked = true;
    if (record.isSaved) isSaved = true;
  }

  const records: Record<string, AttendanceStatus> = {};
  for (const student of students) {
    records[student.userId] = existingMap[student.userId] ?? 'PRESENT';
  }

  return {
    records,
    isLocked,
    isSaved,
    canEdit: !isLocked && !isSaved,
  };
}

export function getTeacherAttendanceSections(params: {
  classes: ClassSummary[];
  teacherTimetable: TimeTableEntryItem[];
  teacherUserId: string;
  date: string;
}): EligibleTeacherSection[] {
  const { classes, teacherTimetable, teacherUserId, date } = params;
  const dayName = getISTDayOfWeek(date);
  const resultMap = new Map<string, EligibleTeacherSection>();

  // 1) Direct Class Teacher assignments
  for (const cls of classes) {
    for (const section of cls.sections ?? []) {
      const assignments = (
        section as unknown as {
          teacherAssignments?: Array<{ teacher?: { user?: { id?: string } } }>;
        }
      ).teacherAssignments;

      const isClassTeacher = assignments?.some((ta) => ta.teacher?.user?.id === teacherUserId);
      if (isClassTeacher) {
        resultMap.set(section.id, {
          sectionId: section.id,
          classId: cls.id,
          label: `${cls.name} - Section ${section.name} (Class Teacher)`,
          source: 'CLASS_TEACHER',
        });
      }
    }
  }

  // 2) Timetable slots scheduled on that weekday
  if (dayName) {
    for (const entry of teacherTimetable) {
      if (entry.dayOfWeek !== dayName) continue;
      if (resultMap.has(entry.sectionId)) continue;
      const clsName = entry.class?.name ?? '';
      const secName = entry.section?.name ?? '';
      const clsMatch = classes.find((c) => c.sections?.some((s) => s.id === entry.sectionId));
      resultMap.set(entry.sectionId, {
        sectionId: entry.sectionId,
        classId: entry.classId || clsMatch?.id || '',
        label: clsName && secName ? `${clsName} - Section ${secName}` : entry.sectionId,
        source: 'TIMETABLE',
      });
    }
  }

  return Array.from(resultMap.values());
}

export function toAttendanceSubmitPayload(
  sectionId: string,
  date: string,
  recordsMap: Record<string, AttendanceStatus>
): SaveAttendancePayload {
  return {
    sectionId,
    date,
    records: Object.entries(recordsMap).map(([studentId, status]) => ({
      studentId,
      status,
    })),
    isLocked: false,
  };
}
