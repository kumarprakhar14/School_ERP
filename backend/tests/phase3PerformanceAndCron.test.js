import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import https from 'https';

import prisma from '../src/utils/db.js';
import dashboardService from '../src/services/dashboardService.js';
import { pingServer } from '../src/utils/cron.js';

test('pingServer picks http vs https client matching URL protocol and attaches timeout', () => {
  const origHttpGet = http.get;
  const origHttpsGet = https.get;
  const called = [];

  const mockReq = () => ({
    events: {},
    on(evt, fn) { this.events[evt] = fn; return this; },
    destroy() {}
  });

  http.get = (url, opts) => {
    called.push({ client: 'http', protocol: url.protocol, timeout: opts.timeout });
    return mockReq();
  };
  https.get = (url, opts) => {
    called.push({ client: 'https', protocol: url.protocol, timeout: opts.timeout });
    return mockReq();
  };

  try {
    pingServer('http://localhost:5000/health');
    pingServer('https://api.schoolchakra.example/health');
    assert.equal(pingServer('not-a-valid-url'), null);
    assert.equal(pingServer('ftp://files.example.com'), null);

    assert.deepEqual(called, [
      { client: 'http', protocol: 'http:', timeout: 10000 },
      { client: 'https', protocol: 'https:', timeout: 10000 }
    ]);
  } finally {
    http.get = origHttpGet;
    https.get = origHttpsGet;
  }
});

test('getAdminDashboardStats uses grouped attendance query, DB pending count, and entity-ID activity keys', async () => {
  const origCount = prisma.user.count;
  const origAttendanceFindMany = prisma.attendance.findMany;
  const origAttendanceGroupBy = prisma.attendance.groupBy;
  const origFeeAgg = prisma.feeInvoice.aggregate;
  const origFeeFindMany = prisma.feeInvoice.findMany;
  const origPayAgg = prisma.payment.aggregate;
  const origSectionFindMany = prisma.section.findMany;
  const origNoticeFindMany = prisma.notice.findMany;
  const origClassFindMany = prisma.class.findMany;
  const origUserFindMany = prisma.user.findMany;
  const origPayFindMany = prisma.payment.findMany;
  const origQueryRaw = prisma.$queryRaw;
  const origSubFindFirst = prisma.schoolSubscription.findFirst;
  const origOverrideFindMany = prisma.schoolFeatureOverride.findMany;
  const origGlobalFindMany = prisma.globalFeatureFlag.findMany;
  const origFeatureFindMany = prisma.feature.findMany;

  let groupByCalls = 0;
  let attendanceFindManyCalls = 0;
  let feeFindManyCalls = 0;

  prisma.schoolSubscription.findFirst = async () => ({
    startsAt: new Date('2025-01-01T00:00:00Z'),
    expiresAt: new Date('2099-01-01T00:00:00Z'),
    status: 'ACTIVE',
    plan: {
      name: 'Pro',
      features: [
        { featureId: 'f-att', isEnabled: true },
        { featureId: 'f-fee', isEnabled: true },
        { featureId: 'f-not', isEnabled: true },
      ],
    },
  });
  prisma.schoolFeatureOverride.findMany = async () => [];
  prisma.globalFeatureFlag.findMany = async () => [];
  prisma.feature.findMany = async () => [
    { id: 'f-att', key: 'attendance', isCore: false, isActive: true },
    { id: 'f-fee', key: 'fees', isCore: false, isActive: true },
    { id: 'f-not', key: 'notices', isCore: true, isActive: true },
  ];

  prisma.user.count = async () => 5;
  prisma.attendance.findMany = async (args) => {
    attendanceFindManyCalls += 1;
    // Today's stats query or recent activity feed only
    if (args?.take === 60) return [];
    return [{ status: 'PRESENT' }];
  };
  prisma.attendance.groupBy = async (args) => {
    groupByCalls += 1;
    if (args?.by?.includes('sectionId')) return [{ sectionId: 'sec-1' }];
    return [{ date: new Date(), status: 'PRESENT', _count: { _all: 4 } }];
  };
  prisma.feeInvoice.aggregate = async () => ({ _sum: { totalAmount: 10000 } });
  prisma.feeInvoice.findMany = async () => {
    feeFindManyCalls += 1;
    return [];
  };
  prisma.payment.aggregate = async () => ({ _sum: { amount: 4000 } });
  prisma.section.findMany = async () => [{ id: 'sec-1', class: { name: '1' } }];
  prisma.notice.findMany = async () => [{ id: 'n-123', title: 'Holiday', targetRoles: [], createdAt: new Date() }];
  prisma.class.findMany = async () => [];
  prisma.user.findMany = async () => [];
  prisma.payment.findMany = async () => [
    {
      id: 'p-456',
      status: 'SUCCESS',
      amount: 4000,
      paidAt: new Date(),
      invoice: { month: 1, year: 2026, student: { name: 'Student A', erpId: 'S1' } }
    }
  ];
  prisma.$queryRaw = async () => [{ count: 3 }];

  try {
    const res = await dashboardService.getAdminDashboardStats('sch-1');
    assert.equal(res.actionCenter.pendingFeeRecordsCount, 3);
    assert.equal(feeFindManyCalls, 0);
    assert.equal(groupByCalls, 2); // 1 for markedSectionsToday + 1 for 7-day snapshot
    assert.equal(attendanceFindManyCalls, 2); // today + activity feed only (no 7-loop)
    assert.equal(res.attendanceSnapshot.length, 7);
    assert.ok(res.activities.some((a) => a.id === 'notice-n-123'));
    assert.ok(res.activities.some((a) => a.id === 'payment-p-456'));
  } finally {
    prisma.user.count = origCount;
    prisma.attendance.findMany = origAttendanceFindMany;
    prisma.attendance.groupBy = origAttendanceGroupBy;
    prisma.feeInvoice.aggregate = origFeeAgg;
    prisma.feeInvoice.findMany = origFeeFindMany;
    prisma.payment.aggregate = origPayAgg;
    prisma.section.findMany = origSectionFindMany;
    prisma.notice.findMany = origNoticeFindMany;
    prisma.class.findMany = origClassFindMany;
    prisma.user.findMany = origUserFindMany;
    prisma.payment.findMany = origPayFindMany;
    prisma.$queryRaw = origQueryRaw;
    prisma.schoolSubscription.findFirst = origSubFindFirst;
    prisma.schoolFeatureOverride.findMany = origOverrideFindMany;
    prisma.globalFeatureFlag.findMany = origGlobalFindMany;
    prisma.feature.findMany = origFeatureFindMany;
  }
});

test('getAccountsDashboardStats aggregates via SQL without loading all invoices or N+1 user lookups', async () => {
  const origQueryRaw = prisma.$queryRaw;
  const origPayAgg = prisma.payment.aggregate;
  const origPayCount = prisma.payment.count;
  const origPayFindMany = prisma.payment.findMany;
  const origFeeFindMany = prisma.feeInvoice.findMany;
  const origFeeStructFindMany = prisma.feeStructure.findMany;
  const origNoticeFindMany = prisma.notice.findMany;
  const origUserFindUnique = prisma.user.findUnique;

  let userFindUniqueCalls = 0;
  let queryRawCall = 0;

  prisma.$queryRaw = async () => {
    queryRawCall += 1;
    if (queryRawCall === 1) {
      return [{ totalInvoiced: 20000n, totalOutstanding: 12000n, totalOverdue: 5000n, overdueCount: 2, invoicesDueTodayCount: 1 }];
    }
    if (queryRawCall === 2) {
      return [{
        id: 'inv-9',
        invoiceNumber: 'INV-009',
        studentId: 'stu-9',
        totalAmount: 5000n,
        paidAmount: 0n,
        outstandingAmount: 5000n,
        dueDate: new Date('2025-01-01T00:00:00Z'),
        isOverdue: true,
        studentName: 'Ravi',
        erpId: 'ERP-9'
      }];
    }
    return [{ count: 4, week1: 3000n, week2: 2000n, week3: 1000n, week4: 2000n }];
  };
  prisma.payment.aggregate = async () => ({ _sum: { amount: 8000 } });
  prisma.payment.count = async () => 1;
  prisma.payment.findMany = async () => [{ id: 'pay-1', status: 'SUCCESS', amount: 1000, paidAt: new Date(), invoice: { invoiceNumber: 'INV-1', student: { name: 'Ravi' } } }];
  prisma.feeInvoice.findMany = async () => [{ id: 'inv-1', invoiceNumber: 'INV-1', createdAt: new Date(), student: { name: 'Ravi' } }];
  prisma.feeStructure.findMany = async () => [{ id: 'fs-1', name: 'Tuition', createdAt: new Date() }];
  prisma.notice.findMany = async () => [];
  prisma.user.findUnique = async () => {
    userFindUniqueCalls += 1;
    return null;
  };

  try {
    const res = await dashboardService.getAccountsDashboardStats('sch-1');
    assert.equal(userFindUniqueCalls, 0);
    assert.equal(res.kpis.totalCollected, 8000);
    assert.equal(res.kpis.totalOutstanding, 12000);
    assert.equal(res.kpis.overdueCount, 2);
    assert.equal(res.kpis.paymentsThisMonthCount, 4);
    assert.equal(res.health.collectionRate, 40);
    assert.equal(res.pendingInvoices[0].studentName, 'Ravi');
    assert.equal(res.collectionTrend[0].amount, 3000);
    assert.ok(res.recentActivity.some((a) => a.id === 'payment-pay-1'));
    assert.ok(res.recentActivity.some((a) => a.id === 'invoice-inv-1'));
    assert.ok(res.recentActivity.some((a) => a.id === 'feestructure-fs-1'));
  } finally {
    prisma.$queryRaw = origQueryRaw;
    prisma.payment.aggregate = origPayAgg;
    prisma.payment.count = origPayCount;
    prisma.payment.findMany = origPayFindMany;
    prisma.feeInvoice.findMany = origFeeFindMany;
    prisma.feeStructure.findMany = origFeeStructFindMany;
    prisma.notice.findMany = origNoticeFindMany;
    prisma.user.findUnique = origUserFindUnique;
  }
});

test('getDashboardActivities paginates merged admin activities cleanly', async () => {
  const origUserFindMany = prisma.user.findMany;
  const origNoticeFindMany = prisma.notice.findMany;
  const origPayFindMany = prisma.payment.findMany;
  const origAttFindMany = prisma.attendance.findMany;
  const origSubFindFirst = prisma.schoolSubscription.findFirst;
  const origOverrideFindMany = prisma.schoolFeatureOverride.findMany;
  const origGlobalFindMany = prisma.globalFeatureFlag.findMany;
  const origFeatureFindMany = prisma.feature.findMany;

  prisma.schoolSubscription.findFirst = async () => ({
    startsAt: new Date('2025-01-01T00:00:00Z'),
    expiresAt: new Date('2099-01-01T00:00:00Z'),
    status: 'ACTIVE',
    plan: { name: 'Pro', features: [{ featureId: 'f-not', isEnabled: true }] },
  });
  prisma.schoolFeatureOverride.findMany = async () => [];
  prisma.globalFeatureFlag.findMany = async () => [];
  prisma.feature.findMany = async () => [{ id: 'f-not', key: 'notices', isCore: true, isActive: true }];

  prisma.user.findMany = async () => [
    { name: 'User 1', role: 'STUDENT', erpId: 'E1', createdAt: new Date('2026-01-05T10:00:00Z') },
    { name: 'User 2', role: 'TEACHER', erpId: 'E2', createdAt: new Date('2026-01-04T10:00:00Z') },
  ];
  prisma.notice.findMany = async () => [
    { id: 'n-1', title: 'Notice 1', targetRoles: [], createdAt: new Date('2026-01-06T10:00:00Z') },
  ];
  prisma.payment.findMany = async () => [];
  prisma.attendance.findMany = async () => [];

  try {
    const page1 = await dashboardService.getDashboardActivities('sch-1', 'ADMIN', { page: 1, limit: 2 });
    assert.equal(page1.data.length, 2);
    assert.equal(page1.pagination.total, 3);
    assert.equal(page1.pagination.totalPages, 2);
    assert.equal(page1.data[0].id, 'notice-n-1');

    const page2 = await dashboardService.getDashboardActivities('sch-1', 'ADMIN', { page: 2, limit: 2 });
    assert.equal(page2.data.length, 1);
    assert.equal(page2.data[0].id, 'user-E2');
  } finally {
    prisma.user.findMany = origUserFindMany;
    prisma.notice.findMany = origNoticeFindMany;
    prisma.payment.findMany = origPayFindMany;
    prisma.attendance.findMany = origAttFindMany;
    prisma.schoolSubscription.findFirst = origSubFindFirst;
    prisma.schoolFeatureOverride.findMany = origOverrideFindMany;
    prisma.globalFeatureFlag.findMany = origGlobalFindMany;
    prisma.feature.findMany = origFeatureFindMany;
  }
});
