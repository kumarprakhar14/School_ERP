import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import { ReportEngine } from '../src/services/reports/ReportEngine.js';
import { ReportDTOs } from '../src/services/reports/ReportDTOs.js';
import attendanceReportService from '../src/services/reports/AttendanceReportService.js';
import { AttendanceReportRepository } from '../src/repositories/AttendanceReportRepository.js';
import { getTimeTable } from '../src/controllers/timeTableController.js';
import { createTimeTableEntrySchema } from '../src/validators/timetableSchemas.js';

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(c) { this.statusCode = c; return this; },
  json(p) { this.body = p; return this; },
});

test('ReportEngine throws operational BadRequestError (400) on invalid dates or presets', async () => {
  await assert.rejects(
    () => ReportEngine.validateAndParseFilters('school-1', { startDate: 'not-a-date', endDate: '2026-01-01' }),
    (err) => err.isOperational === true && err.statusCode === 400
  );
  await assert.rejects(
    () => ReportEngine.validateAndParseFilters('school-1', { preset: 'UnknownPreset' }),
    (err) => err.isOperational === true && err.statusCode === 400
  );
});

test('ReportDTOs.formatAttendanceSummary computes rate across student-days without exceeding 100%', () => {
  const formatted = ReportDTOs.formatAttendanceSummary({
    workingDays: 10,
    presentCount: 450,
    absentCount: 40,
    leaveCount: 10,
    studentCount: 50,
  });
  assert.equal(formatted.attendancePercentage, 90);
});

test('AttendanceReportService passes classId/sectionId to ranking and low-attendance and handles threshold=0', async () => {
  const origQueryRawUnsafe = prisma.$queryRawUnsafe;
  const capturedCalls = [];
  prisma.$queryRawUnsafe = async (sql, ...args) => {
    capturedCalls.push({ sql, args });
    if (/SELECT COUNT\(\*\)::int as total/i.test(sql)) return [{ total: 0 }];
    return [];
  };

  try {
    await attendanceReportService.getRanking('school-1', {
      preset: 'This Month',
      classId: 'cls-1',
      sectionId: 'sec-1',
      page: 1,
      limit: 10,
    });
    const rankingCall = capturedCalls.find((c) => c.sql.includes('ORDER BY attendance_percentage DESC'));
    assert.ok(rankingCall.sql.includes('s."classId" = $4'));
    assert.ok(rankingCall.sql.includes('a."sectionId" = $5'));
    assert.equal(rankingCall.args[3], 'cls-1');
    assert.equal(rankingCall.args[4], 'sec-1');

    capturedCalls.length = 0;
    const lowRes = await attendanceReportService.getLowAttendance('school-1', {
      preset: 'This Month',
      classId: 'cls-1',
      threshold: 0,
      page: 1,
      limit: 10,
    });
    assert.match(lowRes.metadata.generatedFor, /Below 0%/);
    const lowCall = capturedCalls.find((c) => c.sql.includes('ORDER BY attendance_percentage ASC'));
    assert.equal(lowCall.args[3], 0);
    assert.equal(lowCall.args[4], 'cls-1');
  } finally {
    prisma.$queryRawUnsafe = origQueryRawUnsafe;
  }
});

test('getTimeTable enforces TEACHER self-scoping even when ?teacherId is passed and schema requires sectionId', async () => {
  assert.equal(createTimeTableEntrySchema.safeParse({
    classId: '11111111-1111-4111-8111-111111111111',
    sectionId: null,
    subjectId: '11111111-1111-4111-8111-111111111111',
    teacherId: '11111111-1111-4111-8111-111111111111',
    periodId: '11111111-1111-4111-8111-111111111111',
    dayOfWeek: 'MONDAY',
  }).success, false);

  const origTpFind = prisma.teacherProfile.findUnique;
  const origTtFindMany = prisma.timeTableEntry.findMany;
  let capturedWhere = null;

  try {
    prisma.teacherProfile.findUnique = async () => ({ id: 'tp-self' });
    prisma.timeTableEntry.findMany = async ({ where }) => {
      capturedWhere = where;
      return [];
    };

    await getTimeTable(
      { query: { teacherId: 'tp-other' }, user: { userId: 'u-teacher', role: 'TEACHER', schoolId: 'school-1' } },
      createMockRes(),
      () => {}
    );
    assert.equal(capturedWhere.teacherId, 'tp-self');
  } finally {
    prisma.teacherProfile.findUnique = origTpFind;
    prisma.timeTableEntry.findMany = origTtFindMany;
  }
});
