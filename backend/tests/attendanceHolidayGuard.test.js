import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import {
  markAttendance,
  lockAttendance,
  unlockAttendance,
  saveAttendance,
} from '../src/controllers/attendanceController.js';

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(c) { this.statusCode = c; return this; },
  json(p) { this.body = p; return this; },
});

const withMockedDb = async ({ override = null, onTx = null, onUpdateMany = null }, fn) => {
  const orig = {
    sectionFindFirst: prisma.section.findFirst,
    teacherProfileFind: prisma.teacherProfile.findUnique,
    teacherAssignFind: prisma.teacherAssignment.findFirst,
    timetableFind: prisma.timeTableEntry.findFirst,
    userFindMany: prisma.user.findMany,
    overrideFindFirst: prisma.academicCalendarOverride.findFirst,
    tx: prisma.$transaction,
    updateMany: prisma.attendance.updateMany,
  };

  prisma.section.findFirst = async () => ({ id: 'sec-1' });
  prisma.teacherProfile.findUnique = async () => ({ id: 'tp-1' });
  prisma.teacherAssignment.findFirst = async () => ({ id: 'ta-1' });
  prisma.timeTableEntry.findFirst = async () => null;
  prisma.user.findMany = async () => [{ id: 'stu-1' }];
  prisma.academicCalendarOverride.findFirst = async () => override;
  prisma.$transaction = async (cb) => {
    if (onTx) onTx();
    const tx = {
      attendance: {
        findMany: async () => [],
        deleteMany: async () => ({ count: 0 }),
        createMany: async () => ({ count: 1 }),
      },
    };
    return cb(tx);
  };
  prisma.attendance.updateMany = async (args) => {
    if (onUpdateMany) onUpdateMany(args);
    return { count: 1 };
  };

  try {
    await fn();
  } finally {
    prisma.section.findFirst = orig.sectionFindFirst;
    prisma.teacherProfile.findUnique = orig.teacherProfileFind;
    prisma.teacherAssignment.findFirst = orig.teacherAssignFind;
    prisma.timeTableEntry.findFirst = orig.timetableFind;
    prisma.user.findMany = orig.userFindMany;
    prisma.academicCalendarOverride.findFirst = orig.overrideFindFirst;
    prisma.$transaction = orig.tx;
    prisma.attendance.updateMany = orig.updateMany;
  }
};

test('markAttendance rejects default Sunday holiday with 400 before transaction', async () => {
  let txCalled = false;
  await withMockedDb({ override: null, onTx: () => { txCalled = true; } }, async () => {
    let err = null;
    await markAttendance(
      {
        user: { userId: 'tch-1', role: 'TEACHER', schoolId: 'sch-1' },
        body: {
          sectionId: 'sec-1',
          date: '2026-12-20', // Sunday
          records: [{ studentId: 'stu-1', status: 'PRESENT' }],
        },
      },
      createMockRes(),
      (e) => { err = e; }
    );
    assert.equal(err?.statusCode, 400);
    assert.equal(err?.message, 'Cannot mark attendance on a holiday.');
    assert.equal(txCalled, false);
  });
});

test('markAttendance rejects weekday with HOLIDAY override and includes reason', async () => {
  let txCalled = false;
  await withMockedDb(
    { override: { status: 'HOLIDAY', reason: 'Diwali' }, onTx: () => { txCalled = true; } },
    async () => {
      let err = null;
      await markAttendance(
        {
          user: { userId: 'tch-1', role: 'TEACHER', schoolId: 'sch-1' },
          body: {
            sectionId: 'sec-1',
            date: '2026-12-21', // Monday
            records: [{ studentId: 'stu-1', status: 'PRESENT' }],
          },
        },
        createMockRes(),
        (e) => { err = e; }
      );
      assert.equal(err?.statusCode, 400);
      assert.equal(err?.message, 'Cannot mark attendance on a holiday (Diwali).');
      assert.equal(txCalled, false);
    }
  );
});

test('markAttendance rejects weekday with VACATION override and includes reason', async () => {
  let txCalled = false;
  await withMockedDb(
    { override: { status: 'VACATION', reason: 'Winter Vacation' }, onTx: () => { txCalled = true; } },
    async () => {
      let err = null;
      await markAttendance(
        {
          user: { userId: 'adm-1', role: 'ADMIN', schoolId: 'sch-1' },
          body: {
            sectionId: 'sec-1',
            date: '2026-12-28',
            records: [{ studentId: 'stu-1', status: 'PRESENT' }],
          },
        },
        createMockRes(),
        (e) => { err = e; }
      );
      assert.equal(err?.statusCode, 400);
      assert.equal(err?.message, 'Cannot mark attendance during vacation (Winter Vacation).');
      assert.equal(txCalled, false);
    }
  );
});

test('markAttendance allows Sunday overridden to WORKING', async () => {
  let txCalled = false;
  await withMockedDb(
    { override: { status: 'WORKING', reason: 'Makeup class' }, onTx: () => { txCalled = true; } },
    async () => {
      const res = createMockRes();
      let err = null;
      await markAttendance(
        {
          user: { userId: 'tch-1', role: 'TEACHER', schoolId: 'sch-1' },
          body: {
            sectionId: 'sec-1',
            date: '2026-12-20', // Sunday
            records: [{ studentId: 'stu-1', status: 'PRESENT' }],
          },
        },
        res,
        (e) => { err = e; }
      );
      assert.equal(err, null);
      assert.equal(txCalled, true);
      assert.equal(res.statusCode, 201);
    }
  );
});

test('lockAttendance and saveAttendance reject holidays while unlockAttendance stays allowed', async () => {
  let updateCalled = 0;
  await withMockedDb(
    { override: { status: 'HOLIDAY', reason: 'Republic Day' }, onUpdateMany: () => { updateCalled += 1; } },
    async () => {
      const req = {
        user: { userId: 'tch-1', role: 'TEACHER', schoolId: 'sch-1' },
        body: { sectionId: 'sec-1', date: '2026-01-26' },
      };

      let lockErr = null;
      await lockAttendance(req, createMockRes(), (e) => { lockErr = e; });
      assert.equal(lockErr?.statusCode, 400);
      assert.equal(lockErr?.message, 'Cannot lock attendance on a holiday (Republic Day).');

      let saveErr = null;
      await saveAttendance(req, createMockRes(), (e) => { saveErr = e; });
      assert.equal(saveErr?.statusCode, 400);
      assert.equal(saveErr?.message, 'Cannot finalize attendance on a holiday (Republic Day).');
      assert.equal(updateCalled, 0);

      let unlockErr = null;
      const unlockRes = createMockRes();
      await unlockAttendance(req, unlockRes, (e) => { unlockErr = e; });
      assert.equal(unlockErr, null);
      assert.equal(unlockRes.statusCode, 200);
      assert.equal(updateCalled, 1);
    }
  );
});
