import { describe, expect, it } from 'vitest';
import {
  buildInitialAttendanceRecords,
  computeAttendanceStats,
  getISTDayOfWeek,
  getTeacherAttendanceSections,
  toAttendanceSubmitPayload,
} from '../src/helpers/attendance';

describe('attendance helpers', () => {
  it('resolves IST weekday deterministically from YYYY-MM-DD', () => {
    expect(getISTDayOfWeek('2026-12-11')).toBe('FRIDAY');
    expect(getISTDayOfWeek('2026-12-13')).toBe('SUNDAY');
    // 2026-12-11T00:15:00+05:30 = 2026-12-10T18:45:00Z -> still FRIDAY in IST
    expect(getISTDayOfWeek('2026-12-10T18:45:00.000Z')).toBe('FRIDAY');
  });

  it('pre-fills PRESENT for students without records and locks editing when locked or saved', () => {
    const draft = buildInitialAttendanceRecords(
      [{ userId: 's1' }, { userId: 's2' }],
      [{ sectionId: 'sec1', studentId: 's2', date: '2026-12-11', status: 'ABSENT', isLocked: true }]
    );

    expect(draft.records).toEqual({ s1: 'PRESENT', s2: 'ABSENT' });
    expect(draft.isLocked).toBe(true);
    expect(draft.isSaved).toBe(false);
    expect(draft.canEdit).toBe(false);
  });

  it('computes accurate attendance stats including empty case', () => {
    expect(computeAttendanceStats({})).toEqual({
      total: 0,
      present: 0,
      absent: 0,
      leave: 0,
      presentPercentage: 0,
    });

    expect(
      computeAttendanceStats({
        s1: 'PRESENT',
        s2: 'PRESENT',
        s3: 'ABSENT',
        s4: 'LEAVE',
      })
    ).toEqual({
      total: 4,
      present: 2,
      absent: 1,
      leave: 1,
      presentPercentage: 50,
    });
  });

  it('combines Class Teacher assignments and scheduled weekday slots without duplicating sections', () => {
    const classes = [
      {
        id: 'c10',
        name: 'Class 10',
        sections: [
          {
            id: 'secA',
            name: 'A',
            teacherAssignments: [{ teacher: { user: { id: 'teacher-u1' } } }],
          },
          { id: 'secB', name: 'B', teacherAssignments: [] },
        ],
      },
    ];

    const timetable = [
      {
        id: 'tt1',
        classId: 'c10',
        sectionId: 'secA',
        subjectId: 'sub1',
        teacherId: 'tp1',
        periodId: 'p1',
        dayOfWeek: 'FRIDAY' as const,
        class: { name: 'Class 10' },
        section: { name: 'A' },
      },
      {
        id: 'tt2',
        classId: 'c10',
        sectionId: 'secB',
        subjectId: 'sub1',
        teacherId: 'tp1',
        periodId: 'p2',
        dayOfWeek: 'FRIDAY' as const,
        class: { name: 'Class 10' },
        section: { name: 'B' },
      },
      {
        id: 'tt3',
        classId: 'c10',
        sectionId: 'secB',
        subjectId: 'sub1',
        teacherId: 'tp1',
        periodId: 'p1',
        dayOfWeek: 'MONDAY' as const,
      },
    ];

    const sections = getTeacherAttendanceSections({
      classes,
      teacherTimetable: timetable,
      teacherUserId: 'teacher-u1',
      date: '2026-12-11', // FRIDAY
    });

    expect(sections).toEqual([
      {
        sectionId: 'secA',
        classId: 'c10',
        label: 'Class 10 - Section A (Class Teacher)',
        source: 'CLASS_TEACHER',
      },
      {
        sectionId: 'secB',
        classId: 'c10',
        label: 'Class 10 - Section B',
        source: 'TIMETABLE',
      },
    ]);
  });

  it('formats attendance submission payload', () => {
    expect(toAttendanceSubmitPayload('secA', '2026-12-11', { s1: 'PRESENT', s2: 'LEAVE' })).toEqual({
      sectionId: 'secA',
      date: '2026-12-11',
      records: [
        { studentId: 's1', status: 'PRESENT' },
        { studentId: 's2', status: 'LEAVE' },
      ],
      isLocked: false,
    });
  });
});
