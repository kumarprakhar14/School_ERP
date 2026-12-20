import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import { createUser, updateUser } from '../src/controllers/userController.js';
import { markAttendance } from '../src/controllers/attendanceController.js';
import { getFeeSummary, getTransactionHistory } from '../src/controllers/feeController.js';
import { requireSchoolContext } from '../src/middlewares/schoolMiddleware.js';
import { findJobForSchool } from '../src/services/feeImportService.js';
import dashboardService from '../src/services/dashboardService.js';
import { getDashboardStats } from '../src/controllers/dashboardController.js';

const mockNextCapture = () => {
  let err = null;
  const next = (e) => { err = e || null; };
  return { next, getError: () => err };
};

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  headers: {},
  setHeader(k, v) { this.headers[k] = v; },
  status(c) { this.statusCode = c; return this; },
  json(p) { this.body = p; return this; },
});

test('createUser blocks school ADMIN from creating SUPER_ADMIN or cross-school user', async () => {
  const { next, getError } = mockNextCapture();
  await createUser(
    {
      user: { userId: 'admin-1', role: 'ADMIN', schoolId: 'school-a' },
      body: { name: 'Evil', role: 'SUPER_ADMIN' },
    },
    createMockRes(),
    next
  );
  assert.equal(getError()?.statusCode, 403);

  const { next: next2, getError: getErr2 } = mockNextCapture();
  await createUser(
    {
      user: { userId: 'admin-1', role: 'ADMIN', schoolId: 'school-a' },
      body: { name: 'Cross', role: 'STUDENT', schoolId: 'school-b' },
    },
    createMockRes(),
    next2
  );
  assert.equal(getErr2()?.statusCode, 403);
});

test('createUser restricts ADMIN creation to primary ADMIN', async () => {
  const origFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => ({ isPrimary: false });
  try {
    const { next, getError } = mockNextCapture();
    await createUser(
      {
        user: { userId: 'admin-2', role: 'ADMIN', schoolId: 'school-a' },
        body: { name: 'Another Admin', role: 'ADMIN' },
      },
      createMockRes(),
      next
    );
    assert.equal(getError()?.statusCode, 403);
  } finally {
    prisma.user.findUnique = origFindUnique;
  }
});

test('updateUser blocks self role mutation and cross-tenant isPrimary hijack before any transaction runs', async () => {
  const origFindFirst = prisma.user.findFirst;
  const origFindUnique = prisma.user.findUnique;
  const origTx = prisma.$transaction;
  let txCalled = false;

  prisma.$transaction = async () => {
    txCalled = true;
    throw new Error('Transaction should not run on invalid transfer');
  };

  try {
    // 1. Self role change
    prisma.user.findFirst = async () => ({
      id: 'admin-1',
      role: 'ADMIN',
      schoolId: 'school-a',
    });
    const cap1 = mockNextCapture();
    await updateUser(
      {
        params: { userId: 'admin-1' },
        user: { userId: 'admin-1', role: 'ADMIN', schoolId: 'school-a' },
        body: { role: 'SUPER_ADMIN' },
      },
      createMockRes(),
      cap1.next
    );
    assert.equal(cap1.getError()?.statusCode, 403);
    assert.equal(txCalled, false);

    // 2. Cross-tenant / non-admin isPrimary hijack
    prisma.user.findFirst = async () => ({
      id: 'teacher-1',
      role: 'TEACHER',
      schoolId: 'school-a',
    });
    prisma.user.findUnique = async () => ({ isPrimary: true });
    const cap2 = mockNextCapture();
    await updateUser(
      {
        params: { userId: 'teacher-1' },
        user: { userId: 'admin-1', role: 'ADMIN', schoolId: 'school-a' },
        body: { isPrimary: true },
      },
      createMockRes(),
      cap2.next
    );
    assert.equal(cap2.getError()?.statusCode, 403);
    assert.equal(txCalled, false);
  } finally {
    prisma.user.findFirst = origFindFirst;
    prisma.user.findUnique = origFindUnique;
    prisma.$transaction = origTx;
  }
});

test('createUser rejects student sectionId or teacher assignedSectionIds from another school', async () => {
  const origSectionFindFirst = prisma.section.findFirst;
  const origSectionFindMany = prisma.section.findMany;
  prisma.section.findFirst = async () => null;
  prisma.section.findMany = async () => [];

  try {
    const cap1 = mockNextCapture();
    await createUser(
      {
        user: { userId: 'admin-1', role: 'ADMIN', schoolId: 'school-a' },
        body: { name: 'Stu', role: 'STUDENT', profileData: { sectionId: 'sec-school-b' } },
      },
      createMockRes(),
      cap1.next
    );
    assert.equal(cap1.getError()?.statusCode, 403);

    const cap2 = mockNextCapture();
    await createUser(
      {
        user: { userId: 'admin-1', role: 'ADMIN', schoolId: 'school-a' },
        body: { name: 'Tch', role: 'TEACHER', profileData: { assignedSectionIds: ['sec-school-b'] } },
      },
      createMockRes(),
      cap2.next
    );
    assert.equal(cap2.getError()?.statusCode, 403);
  } finally {
    prisma.section.findFirst = origSectionFindFirst;
    prisma.section.findMany = origSectionFindMany;
  }
});

test('markAttendance rejects studentIds not belonging to section/school before starting transaction', async () => {
  const origSectionFindFirst = prisma.section.findFirst;
  const origTeacherProfileFind = prisma.teacherProfile.findUnique;
  const origTeacherAssignFind = prisma.teacherAssignment.findFirst;
  const origTimetableFind = prisma.timeTableEntry.findFirst;
  const origUserFindMany = prisma.user.findMany;
  const origTx = prisma.$transaction;
  let txCalled = false;

  prisma.section.findFirst = async () => ({ id: 'sec-a' });
  prisma.teacherProfile.findUnique = async () => ({ id: 'tp-1' });
  prisma.teacherAssignment.findFirst = async () => ({ id: 'ta-1' });
  prisma.timeTableEntry.findFirst = async () => null;
  prisma.user.findMany = async () => [{ id: 'stu-1' }]; // missing stu-foreign
  prisma.$transaction = async () => { txCalled = true; };

  try {
    const cap = mockNextCapture();
    await markAttendance(
      {
        user: { userId: 'tch-1', role: 'TEACHER', schoolId: 'school-a' },
        body: {
          sectionId: 'sec-a',
          date: '2026-12-17',
          records: [
            { studentId: 'stu-1', status: 'PRESENT' },
            { studentId: 'stu-foreign', status: 'ABSENT' },
          ],
        },
      },
      createMockRes(),
      cap.next
    );
    assert.equal(cap.getError()?.statusCode, 403);
    assert.equal(txCalled, false);
  } finally {
    prisma.section.findFirst = origSectionFindFirst;
    prisma.teacherProfile.findUnique = origTeacherProfileFind;
    prisma.teacherAssignment.findFirst = origTeacherAssignFind;
    prisma.timeTableEntry.findFirst = origTimetableFind;
    prisma.user.findMany = origUserFindMany;
    prisma.$transaction = origTx;
  }
});

test('getStudentDashboardStats scopes attendance query by schoolId', async () => {
  const origAttFindFirst = prisma.attendance.findFirst;
  const origStuProfileFind = prisma.studentProfile.findUnique;
  const origSubFindFirst = prisma.schoolSubscription.findFirst;
  const origOverrideFindMany = prisma.schoolFeatureOverride.findMany;
  const origGlobalFindMany = prisma.globalFeatureFlag.findMany;
  const origFeatureFindMany = prisma.feature.findMany;
  let capturedWhere = null;

  prisma.schoolSubscription.findFirst = async () => ({
    startsAt: new Date('2025-01-01T00:00:00Z'),
    expiresAt: new Date('2099-01-01T00:00:00Z'),
    status: 'ACTIVE',
    plan: { name: 'Pro', features: [{ featureId: 'f-att', isEnabled: true }] },
  });
  prisma.schoolFeatureOverride.findMany = async () => [];
  prisma.globalFeatureFlag.findMany = async () => [];
  prisma.feature.findMany = async () => [{ id: 'f-att', key: 'attendance', isCore: false, isActive: true }];
  prisma.attendance.findFirst = async ({ where }) => {
    capturedWhere = where;
    return null;
  };
  prisma.studentProfile.findUnique = async () => null;

  try {
    await dashboardService.getStudentDashboardStats('stu-1', 'school-a');
    assert.deepEqual(capturedWhere.section, { class: { schoolId: 'school-a' } });
  } finally {
    prisma.attendance.findFirst = origAttFindFirst;
    prisma.studentProfile.findUnique = origStuProfileFind;
    prisma.schoolSubscription.findFirst = origSubFindFirst;
    prisma.schoolFeatureOverride.findMany = origOverrideFindMany;
    prisma.globalFeatureFlag.findMany = origGlobalFindMany;
    prisma.feature.findMany = origFeatureFindMany;
  }
});

test('requireSchoolContext, dashboardController, and findJobForSchool fail closed when schoolId is missing', async () => {
  const res = createMockRes();
  let nextCalled = false;
  requireSchoolContext({ user: { role: 'SUPER_ADMIN', schoolId: null } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 400);

  const origGetAdmin = dashboardService.getAdminDashboardStats;
  let adminStatsCalled = false;
  dashboardService.getAdminDashboardStats = async () => { adminStatsCalled = true; return {}; };
  try {
    const dashRes = createMockRes();
    await getDashboardStats({ user: { role: 'SUPER_ADMIN', schoolId: null } }, dashRes, () => {});
    assert.equal(adminStatsCalled, false);
    assert.deepEqual(dashRes.body, {});
  } finally {
    dashboardService.getAdminDashboardStats = origGetAdmin;
  }

  await assert.rejects(() => findJobForSchool('job-1', null), (err) => err.statusCode === 400);
  await assert.rejects(() => findJobForSchool('job-1', undefined), (err) => err.statusCode === 400);
});

test('getFeeSummary and getTransactionHistory reject TEACHER role with 403', async () => {
  const cap1 = mockNextCapture();
  await getFeeSummary({ user: { role: 'TEACHER', schoolId: 'school-a' }, query: {} }, createMockRes(), cap1.next);
  assert.equal(cap1.getError()?.statusCode, 403);

  const cap2 = mockNextCapture();
  await getTransactionHistory({ user: { role: 'TEACHER', schoolId: 'school-a' }, query: {} }, createMockRes(), cap2.next);
  assert.equal(cap2.getError()?.statusCode, 403);
});
