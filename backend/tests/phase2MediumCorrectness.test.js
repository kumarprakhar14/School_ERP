import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import searchController from '../src/controllers/searchController.js';
import searchService from '../src/services/searchService.js';
import { getNotifications } from '../src/controllers/notificationController.js';
import { TransactionHistoryRepository } from '../src/repositories/TransactionHistoryRepository.js';
import { FeeReportRepository } from '../src/repositories/FeeReportRepository.js';
import { evaluateAccess } from '../src/services/featureEvaluator.js';
import academicCalendarService from '../src/services/academicCalendarService.js';

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(c) { this.statusCode = c; return this; },
  json(p) { this.body = p; return this; },
});

test('searchController handles HPP array ?q= without crashing', async () => {
  const origGlobalSearch = searchService.globalSearch;
  const origLogCreate = prisma.searchLog.create;
  let capturedQ = null;

  searchService.globalSearch = async (_user, q) => {
    capturedQ = q;
    return { students: [] };
  };
  prisma.searchLog.create = async () => ({});

  try {
    const res = createMockRes();
    await searchController.search(
      { query: { q: ['alice', 'bob'] }, user: { role: 'ADMIN', schoolId: 'sch-1' } },
      res,
      (err) => { throw err; }
    );
    assert.equal(res.statusCode, 200);
    assert.equal(capturedQ, 'alice');
  } finally {
    searchService.globalSearch = origGlobalSearch;
    prisma.searchLog.create = origLogCreate;
  }
});

test('searchService excludes archived/disabled records and includes public notices for TEACHER/STUDENT', async () => {
  const origUserFind = prisma.user.findMany;
  const origNoticeFind = prisma.notice.findMany;
  const origAssignFind = prisma.assignment.findMany;
  let capturedNoticeWhere = null;
  let capturedUserWhere = null;

  prisma.user.findMany = async ({ where }) => { capturedUserWhere = where; return []; };
  prisma.notice.findMany = async ({ where }) => { capturedNoticeWhere = where; return []; };
  prisma.assignment.findMany = async () => [];

  try {
    await searchService.globalSearch({ role: 'TEACHER', schoolId: 'sch-1', userId: 't-1' }, 'holiday');
    assert.equal(capturedUserWhere.isActive, true);
    assert.equal(capturedUserWhere.isArchived, false);
    assert.equal(capturedNoticeWhere.isArchived, false);
    assert.deepEqual(capturedNoticeWhere.OR, [
      { targetRoles: { has: 'TEACHER' } },
      { targetRoles: { isEmpty: true } },
    ]);
  } finally {
    prisma.user.findMany = origUserFind;
    prisma.notice.findMany = origNoticeFind;
    prisma.assignment.findMany = origAssignFind;
  }
});

test('notificationController clamps negative/oversized pagination', async () => {
  const origFindMany = prisma.userNotification.findMany;
  const origCount = prisma.userNotification.count;
  let capturedArgs = null;

  prisma.userNotification.findMany = async (args) => { capturedArgs = args; return []; };
  prisma.userNotification.count = async () => 0;

  try {
    const res = createMockRes();
    await getNotifications(
      { user: { userId: 'u-1' }, query: { page: '-5', limit: '9999' } },
      res,
      (err) => { throw err; }
    );
    assert.equal(capturedArgs.skip, 0);
    assert.equal(capturedArgs.take, 100);
    assert.equal(res.body.pagination.page, 1);
    assert.equal(res.body.pagination.limit, 100);
  } finally {
    prisma.userNotification.findMany = origFindMany;
    prisma.userNotification.count = origCount;
  }
});

test('TransactionHistoryRepository excludes invoice leg on status/paymentMode and uses end-of-day UTC for toDate', async () => {
  const origQueryRawUnsafe = prisma.$queryRawUnsafe;
  const queries = [];
  prisma.$queryRawUnsafe = async (sql, ...args) => {
    queries.push({ sql, args });
    if (/SELECT COUNT\(\*\)::int as total/i.test(sql)) return [{ total: 0 }];
    return [];
  };

  try {
    await TransactionHistoryRepository.getPaginated('sch-1', {
      status: 'SUCCESS',
      fromDate: '2026-12-01',
      toDate: '2026-12-18',
    });
    const dataQuery = queries.find((q) => /SELECT t\.\*/i.test(q.sql));
    assert.doesNotMatch(dataQuery.sql, /UNION ALL/i);
    assert.doesNotMatch(dataQuery.sql, /'Invoice'::text as type/i);
    const toDateArg = dataQuery.args.find((a) => a instanceof Date && a.toISOString() === '2026-12-18T23:59:59.999Z');
    assert.ok(toDateArg, 'Expected toDate to be normalized to 23:59:59.999Z');
  } finally {
    prisma.$queryRawUnsafe = origQueryRawUnsafe;
  }
});

test('FeeReportRepository.getCollectionSummary includes invoices with null dueDate via createdAt fallback', async () => {
  const origInvAgg = prisma.feeInvoice.aggregate;
  const origPayAgg = prisma.payment.aggregate;
  let capturedWhere = null;
  prisma.feeInvoice.aggregate = async ({ where }) => { capturedWhere = where; return { _sum: { totalAmount: 0 } }; };
  prisma.payment.aggregate = async () => ({ _sum: { amount: 0 } });

  try {
    const s = new Date('2026-12-01T00:00:00.000Z');
    const e = new Date('2026-12-31T23:59:59.999Z');
    await FeeReportRepository.getCollectionSummary('sch-1', s, e);
    assert.ok(Array.isArray(capturedWhere.OR));
    assert.deepEqual(capturedWhere.OR[1], { dueDate: null, createdAt: { gte: s, lte: e } });
  } finally {
    prisma.feeInvoice.aggregate = origInvAgg;
    prisma.payment.aggregate = origPayAgg;
  }
});

test('featureEvaluator guards core features, ignores disabled core override limit, and checks subscription expiry at eval time', () => {
  const now = new Date('2026-12-18T00:00:00.000Z');
  const ctx = {
    schoolId: 'sch-1',
    activeSubscription: {
      id: 'sub-1',
      status: 'ACTIVE',
      startsAt: new Date('2026-01-01T00:00:00.000Z'),
      expiresAt: new Date('2026-12-01T00:00:00.000Z'), // expired vs now
      plan: { id: 'p-1', name: 'Pro' },
    },
    planFeatures: [{ featureId: 'f-att', isEnabled: true, limitValue: 500, limitUnit: 'STUDENTS' }],
    schoolOverrides: [{ featureId: 'f-core', isEnabled: false, isActive: true, limitValue: 1, limitUnit: 'USERS' }],
    globalFlags: [{ featureId: 'f-core', isEnabled: false, isActive: true }],
    allSystemFeatures: [
      { id: 'f-att', key: 'attendance', name: 'Attendance', isCore: false, isActive: true },
      { id: 'f-core', key: 'students', name: 'Students', isCore: true, isActive: true },
    ],
  };

  const attRes = evaluateAccess(ctx, 'attendance', now);
  assert.equal(attRes.enabled, false);
  assert.equal(attRes.code, 'NO_ACTIVE_SUBSCRIPTION');

  const coreRes = evaluateAccess(ctx, 'students', now);
  assert.equal(coreRes.enabled, true);
  assert.equal(coreRes.limit, null);
});

test('academicCalendarService parses YYYY-MM-DD in UTC without day shift', async () => {
  const origFindFirst = prisma.academicCalendarOverride.findFirst;
  let capturedDate = null;
  prisma.academicCalendarOverride.findFirst = async ({ where }) => {
    capturedDate = where.startDate.lte;
    return null;
  };

  try {
    const res = await academicCalendarService.getEffectiveStatus('sch-1', '2026-12-18');
    assert.equal(capturedDate.toISOString(), '2026-12-18T00:00:00.000Z');
    assert.equal(res.date, '2026-12-18');
  } finally {
    prisma.academicCalendarOverride.findFirst = origFindFirst;
  }
});
