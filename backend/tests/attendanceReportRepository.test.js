import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import { AttendanceReportRepository } from '../src/repositories/AttendanceReportRepository.js';

function withMockedQueryRawUnsafe(fn) {
  const calls = [];
  const original = prisma.$queryRawUnsafe;
  prisma.$queryRawUnsafe = async (sql, ...args) => {
    calls.push({ sql, args });
    if (/SELECT COUNT\(\*\)::int as total/i.test(sql)) {
      return [{ total: 1 }];
    }
    return [{ id: 'stu-1', name: 'Aarav', erpId: 'ERP-1', attendance_percentage: 60, present_count: 6, total_days: 10 }];
  };

  return fn(calls).finally(() => {
    prisma.$queryRawUnsafe = original;
  });
}

test('getLowAttendance paginated queries use outer subquery alias t.id in ORDER BY', async () => {
  await withMockedQueryRawUnsafe(async (calls) => {
    const start = new Date('2026-12-01T00:00:00.000Z');
    const end = new Date('2026-12-31T23:59:59.999Z');

    const res = await AttendanceReportRepository.getLowAttendance('school-1', start, end, {
      threshold: 75,
      pagination: { page: 1, limit: 10, q: '' },
    });

    assert.equal(res.total, 1);
    assert.equal(res.data.length, 1);
    assert.equal(calls.length, 2);

    const dataCall = calls.find((c) => /ORDER BY/i.test(c.sql));
    assert.ok(dataCall, 'expected a paginated data query with ORDER BY');
    assert.match(dataCall.sql, /FROM \([\s\S]+\) t\s+ORDER BY attendance_percentage ASC, t\.id ASC LIMIT \$5 OFFSET \$6/);
    assert.doesNotMatch(dataCall.sql, /ORDER BY[^;]*\bu\.id\b/);
    assert.deepEqual(dataCall.args, ['school-1', start, end, 75, 10, 0]);
  });
});

test('getLowAttendance paginated search includes search parameter and keeps valid outer ORDER BY', async () => {
  await withMockedQueryRawUnsafe(async (calls) => {
    const start = new Date('2026-12-01T00:00:00.000Z');
    const end = new Date('2026-12-31T23:59:59.999Z');

    await AttendanceReportRepository.getLowAttendance('school-1', start, end, {
      threshold: 75,
      pagination: { page: 2, limit: 5, q: 'Aarav' },
    });

    assert.equal(calls.length, 2);
    const countCall = calls.find((c) => /SELECT COUNT/i.test(c.sql));
    const dataCall = calls.find((c) => /ORDER BY/i.test(c.sql));

    assert.deepEqual(countCall.args, ['school-1', start, end, 75, '%Aarav%']);
    assert.match(dataCall.sql, /AND \(u\.name ILIKE \$5 OR u\."erpId" ILIKE \$5\)/);
    assert.match(dataCall.sql, /ORDER BY attendance_percentage ASC, t\.id ASC LIMIT \$6 OFFSET \$7/);
    assert.deepEqual(dataCall.args, ['school-1', start, end, 75, '%Aarav%', 5, 5]);
  });
});

test('getRanking paginated query uses outer subquery alias t.id in ORDER BY', async () => {
  await withMockedQueryRawUnsafe(async (calls) => {
    const start = new Date('2026-12-01T00:00:00.000Z');
    const end = new Date('2026-12-31T23:59:59.999Z');

    const res = await AttendanceReportRepository.getRanking('school-1', start, end, {
      page: 1,
      limit: 10,
    });

    assert.equal(res.total, 1);
    assert.equal(res.data.length, 1);
    assert.equal(calls.length, 2);

    const dataCall = calls.find((c) => /ORDER BY/i.test(c.sql));
    assert.ok(dataCall, 'expected a paginated ranking query with ORDER BY');
    assert.match(dataCall.sql, /FROM \([\s\S]+\) t\s+ORDER BY attendance_percentage DESC, present_count DESC, t\.id ASC LIMIT \$4 OFFSET \$5/);
    assert.doesNotMatch(dataCall.sql, /ORDER BY[^;]*\bu\.id\b/);
    assert.deepEqual(dataCall.args, ['school-1', start, end, 10, 0]);
  });
});
