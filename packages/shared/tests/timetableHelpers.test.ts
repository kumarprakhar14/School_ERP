import { describe, expect, it } from 'vitest';
import {
  buildTimetableGrid,
  formatTimetableConflictMessage,
  parseHHMMToMinutes,
  sortPeriodsByStartTime,
} from '../src/helpers/timetable';

describe('timetable helpers', () => {
  it('sorts periods chronologically by startTime', () => {
    const sorted = sortPeriodsByStartTime([
      { id: 'p2', name: 'Period 2', startTime: '09:30', endTime: '10:15' },
      { id: 'p1', name: 'Period 1', startTime: '8:00', endTime: '08:45' },
    ]);

    expect(parseHHMMToMinutes('invalid')).toBe(Number.MAX_SAFE_INTEGER);
    expect(sorted.map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('builds matrix grid with O(1) lookup', () => {
    const grid = buildTimetableGrid(
      [
        { id: 'p2', name: 'Period 2', startTime: '10:00', endTime: '10:45' },
        { id: 'p1', name: 'Period 1', startTime: '08:00', endTime: '08:45' },
      ],
      [
        {
          id: 'entry-1',
          classId: 'c1',
          sectionId: 's1',
          subjectId: 'sub1',
          teacherId: 't1',
          periodId: 'p1',
          dayOfWeek: 'MONDAY',
        },
      ]
    );

    expect(grid.periods.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(grid.getCell('MONDAY', 'p1')?.id).toBe('entry-1');
    expect(grid.getCell('TUESDAY', 'p1')).toBeNull();
  });

  it('formats 409 conflict messages accurately for teacher vs slot collision', () => {
    expect(
      formatTimetableConflictMessage({
        statusCode: 409,
        serverMessage: 'Teacher busy',
        day: 'WEDNESDAY',
        periodName: 'Period 3',
        teacherName: 'Ms. Verma',
      })
    ).toBe('Ms. Verma is already assigned to another class during Period 3 on Wednesday.');

    expect(
      formatTimetableConflictMessage({
        statusCode: 409,
        serverMessage: 'Slot occupied',
        day: 'FRIDAY',
        periodName: 'Period 1',
      })
    ).toBe('This slot already has an entry for Period 1 on Friday. Remove it first.');
  });
});
