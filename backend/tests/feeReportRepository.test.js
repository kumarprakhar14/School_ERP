import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import { FeeReportRepository } from '../src/repositories/FeeReportRepository.js';

function withMockedQueryRawUnsafe(fn) {
  const calls = [];
  const original = prisma.$queryRawUnsafe;
  prisma.$queryRawUnsafe = async (sql, ...args) => {
    calls.push({ sql, args });
    if (/SELECT COUNT\(\*\)::int as total/i.test(sql)) {
      return [{ total: 1 }];
    }
    return [
      {
        id: 'inv-1',
        studentId: 'stu-1',
        studentName: 'Aarav',
        studentErpId: 'ERP-1',
        className: 'Class 1',
        sectionName: 'A',
        dueDate: new Date('2026-12-01T00:00:00.000Z'),
        pendingAmount: 50000n,
        daysOverdue: 14,
      },
    ];
  };

  return fn(calls).finally(() => {
    prisma.$queryRawUnsafe = original;
  });
}

test('getDefaulters paginated casts dueDate to date before subtracting from CURRENT_DATE', async () => {
  await withMockedQueryRawUnsafe(async (calls) => {
    const start = new Date('2026-12-01T00:00:00.000Z');
    const end = new Date('2026-12-31T23:59:59.999Z');

    const res = await FeeReportRepository.getDefaulters(
      'school-1',
      start,
      end,
      {},
      { page: 1, limit: 10 }
    );

    assert.equal(res.total, 1);
    assert.equal(res.data.length, 1);
    assert.equal(calls.length, 2);

    for (const call of calls) {
      assert.match(call.sql, /\(CURRENT_DATE - f\."dueDate"::date\)::int as "daysOverdue"/);
      assert.doesNotMatch(call.sql, /\(CURRENT_DATE - f\."dueDate"\)::int/);
    }

    const countCall = calls.find((c) => /SELECT COUNT/i.test(c.sql));
    const dataCall = calls.find((c) => /ORDER BY/i.test(c.sql));
    assert.deepEqual(countCall.args, ['school-1', start, end]);
    assert.match(dataCall.sql, /LIMIT \$4 OFFSET \$5$/);
    assert.deepEqual(dataCall.args, ['school-1', start, end, 10, 0]);
  });
});

test('getDefaulters non-paginated with classId and search uses ::date cast and aligned params', async () => {
  await withMockedQueryRawUnsafe(async (calls) => {
    const start = new Date('2026-12-01T00:00:00.000Z');
    const end = new Date('2026-12-31T23:59:59.999Z');

    const rows = await FeeReportRepository.getDefaulters('school-1', start, end, {
      classId: 'cls-1',
      q: 'Aarav',
    });

    assert.equal(rows.length, 1);
    assert.equal(calls.length, 1);
    assert.match(calls[0].sql, /\(CURRENT_DATE - f\."dueDate"::date\)::int as "daysOverdue"/);
    assert.doesNotMatch(calls[0].sql, /\(CURRENT_DATE - f\."dueDate"\)::int/);
    assert.match(calls[0].sql, /AND sec\."classId" = \$4/);
    assert.match(calls[0].sql, /AND \(u\.name ILIKE \$5 OR u\."erpId" ILIKE \$5 OR cls\.name ILIKE \$5 OR sec\.name ILIKE \$5\)/);
    assert.deepEqual(calls[0].args, ['school-1', start, end, 'cls-1', '%Aarav%']);
  });
});
