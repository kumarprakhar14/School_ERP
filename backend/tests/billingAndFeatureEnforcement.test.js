import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import billingOrderService from '../src/services/billing/billingOrder.service.js';
import { createOrder } from '../src/controllers/billing.controller.js';
import paymentProcessingService from '../src/services/billing/paymentProcessing.service.js';
import attendanceRoutes from '../src/routes/attendance.routes.js';
import feeRoutes from '../src/routes/fee.routes.js';
import assignmentRoutes from '../src/routes/assignment.routes.js';
import timetableRoutes from '../src/routes/timetable.routes.js';
import importRoutes from '../src/routes/import.routes.js';
import reportsRoutes from '../src/routes/reports.routes.js';
import academicCalendarRoutes from '../src/routes/academicCalendar.routes.js';
import noticeRoutes from '../src/routes/notice.routes.js';
import userRoutes from '../src/routes/user.routes.js';

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(c) { this.statusCode = c; return this; },
  json(p) { this.body = p; return this; },
});

test('BillingOrderService.createOrder accepts free plans (amount = 0) and rejects null/negative', async () => {
  const origCreate = prisma.paymentOrder.create;
  let createdData = null;
  prisma.paymentOrder.create = async ({ data }) => {
    createdData = data;
    return { id: 'ord-free', ...data };
  };

  try {
    const freeOrder = await billingOrderService.createOrder({
      schoolId: 'sch-1',
      planPricingId: 'pp-free',
      purpose: 'SUBSCRIPTION_PURCHASE',
      amount: 0,
      currency: 'INR',
    });
    assert.equal(freeOrder.amount, 0);
    assert.equal(createdData.amount, 0);

    await assert.rejects(() => billingOrderService.createOrder({
      schoolId: 'sch-1',
      planPricingId: 'pp-1',
      purpose: 'SUBSCRIPTION_PURCHASE',
      amount: null,
      currency: 'INR',
    }));

    await assert.rejects(() => billingOrderService.createOrder({
      schoolId: 'sch-1',
      planPricingId: 'pp-1',
      purpose: 'SUBSCRIPTION_PURCHASE',
      amount: -5,
      currency: 'INR',
    }));
  } finally {
    prisma.paymentOrder.create = origCreate;
  }
});

test('billing.controller.createOrder rejects inactive pricing/plan and non-public plans for school ADMIN', async () => {
  const origSchoolFind = prisma.school.findUnique;
  const origPricingFind = prisma.planPricing.findUnique;
  prisma.school.findUnique = async () => ({ id: 'sch-1' });

  try {
    // 1. Inactive pricing
    prisma.planPricing.findUnique = async () => ({
      id: 'pp-1',
      isActive: false,
      plan: { id: 'p-1', isActive: true, isPublic: true },
    });
    const res1 = createMockRes();
    await createOrder(
      { user: { role: 'ADMIN', schoolId: 'sch-1' }, body: { planPricingId: 'pp-1' } },
      res1
    );
    assert.equal(res1.statusCode, 404);

    // 2. Non-public plan requested by school ADMIN
    prisma.planPricing.findUnique = async () => ({
      id: 'pp-ent',
      isActive: true,
      plan: { id: 'p-ent', isActive: true, isPublic: false },
    });
    const res2 = createMockRes();
    await createOrder(
      { user: { role: 'ADMIN', schoolId: 'sch-1' }, body: { planPricingId: 'pp-ent' } },
      res2
    );
    assert.equal(res2.statusCode, 403);
  } finally {
    prisma.school.findUnique = origSchoolFind;
    prisma.planPricing.findUnique = origPricingFind;
  }
});

test('PaymentProcessingService rejects expired orders and ignores lost race claims', async () => {
  const origFindOrder = prisma.paymentOrder.findUnique;
  const origUpdateMany = prisma.paymentOrder.updateMany;
  const origTx = prisma.$transaction;

  try {
    // 1. Expired order rejected
    prisma.paymentOrder.findUnique = async () => ({
      id: 'ord-exp',
      schoolId: 'sch-1',
      status: 'AWAITING_PAYMENT',
      amount: '999.00',
      currency: 'INR',
      expiresAt: new Date(Date.now() - 60_000),
      planPricing: { interval: 'MONTHLY', planId: 'p-1', plan: { id: 'p-1' } },
    });
    prisma.paymentOrder.updateMany = async () => ({ count: 1 });

    await assert.rejects(
      () => paymentProcessingService.processVerifiedPayment({
        paymentOrderId: 'ord-exp',
        provider: 'DUMMY',
        providerPaymentId: 'pay-1',
        amount: 999,
        currency: 'INR',
        status: 'SUCCESS',
      }),
      /expired/i
    );

    // 2. Concurrent claim lost (already PAID)
    prisma.paymentOrder.findUnique = async () => ({
      id: 'ord-race',
      schoolId: 'sch-1',
      status: 'AWAITING_PAYMENT',
      amount: '999.00',
      currency: 'INR',
      expiresAt: new Date(Date.now() + 60_000),
      planPricing: { interval: 'MONTHLY', planId: 'p-1', plan: { id: 'p-1' } },
    });
    prisma.$transaction = async (fn) => fn({
      paymentOrder: {
        updateMany: async () => ({ count: 0 }),
        findUnique: async () => ({ status: 'PAID', expiresAt: new Date(Date.now() + 60_000) }),
      },
    });

    const raceRes = await paymentProcessingService.processVerifiedPayment({
      paymentOrderId: 'ord-race',
      provider: 'DUMMY',
      providerPaymentId: 'pay-2',
      amount: 999,
      currency: 'INR',
      status: 'SUCCESS',
    });
    assert.deepEqual(raceRes, { status: 'IGNORED', reason: 'ALREADY_PAID' });
  } finally {
    prisma.paymentOrder.findUnique = origFindOrder;
    prisma.paymentOrder.updateMany = origUpdateMany;
    prisma.$transaction = origTx;
  }
});

test('PaymentProcessingService extends active subscription without rollover drift and syncs ONCE validity', async () => {
  const origFindOrder = prisma.paymentOrder.findUnique;
  const origTx = prisma.$transaction;

  try {
    // Early renewal on Jan 31 expiry -> MONTHLY should land on Feb 28 (clamped, not Mar 3)
    const activeExpiry = new Date('2027-01-31T12:00:00.000Z');
    let createdSubData = null;

    prisma.paymentOrder.findUnique = async () => ({
      id: 'ord-renew',
      schoolId: 'sch-1',
      planPricingId: 'pp-m',
      status: 'AWAITING_PAYMENT',
      amount: '999.00',
      currency: 'INR',
      expiresAt: new Date('2099-01-01T00:00:00.000Z'),
      planPricing: { interval: 'MONTHLY', planId: 'p-1', plan: { id: 'p-1' } },
    });
    prisma.$transaction = async (fn) => fn({
      paymentOrder: { updateMany: async () => ({ count: 1 }) },
      schoolSubscription: {
        findMany: async () => [{ id: 'sub-old', expiresAt: activeExpiry }],
        updateMany: async () => ({ count: 1 }),
        create: async ({ data }) => { createdSubData = data; return { id: 'sub-new', ...data }; },
      },
      school: {
        findUnique: async () => ({ validUntil: new Date('2026-12-01T00:00:00.000Z'), status: 'ACTIVE', isArchived: false }),
        update: async () => ({}),
      },
      paymentTransaction: {
        create: async ({ data }) => ({ id: 'txn-1', ...data }),
      },
    });

    await paymentProcessingService.processVerifiedPayment({
      paymentOrderId: 'ord-renew',
      provider: 'DUMMY',
      providerPaymentId: 'pay-renew',
      amount: 999,
      currency: 'INR',
      status: 'SUCCESS',
    });
    assert.equal(createdSubData.expiresAt.toISOString(), '2027-02-28T12:00:00.000Z');

    // ONCE plan keeps expiresAt: null and syncs School.validUntil forward
    let syncedSchoolValidUntil = null;
    prisma.paymentOrder.findUnique = async () => ({
      id: 'ord-once',
      schoolId: 'sch-1',
      planPricingId: 'pp-once',
      status: 'AWAITING_PAYMENT',
      amount: '9999.00',
      currency: 'INR',
      expiresAt: new Date('2099-01-01T00:00:00.000Z'),
      planPricing: { interval: 'ONCE', planId: 'p-once', plan: { id: 'p-once' } },
    });
    prisma.$transaction = async (fn) => fn({
      paymentOrder: { updateMany: async () => ({ count: 1 }) },
      schoolSubscription: {
        findMany: async () => [],
        updateMany: async () => ({ count: 0 }),
        create: async ({ data }) => { createdSubData = data; return { id: 'sub-once', ...data }; },
      },
      school: {
        findUnique: async () => ({ validUntil: new Date('2026-12-01T00:00:00.000Z'), status: 'ACTIVE', isArchived: false }),
        update: async ({ data }) => { syncedSchoolValidUntil = data.validUntil; return {}; },
      },
      paymentTransaction: {
        create: async ({ data }) => ({ id: 'txn-once', ...data }),
      },
    });

    await paymentProcessingService.processVerifiedPayment({
      paymentOrderId: 'ord-once',
      provider: 'DUMMY',
      providerPaymentId: 'pay-once',
      amount: 9999,
      currency: 'INR',
      status: 'SUCCESS',
    });
    assert.equal(createdSubData.expiresAt, null);
    assert.ok(syncedSchoolValidUntil > new Date('2090-01-01T00:00:00.000Z'));
  } finally {
    prisma.paymentOrder.findUnique = origFindOrder;
    prisma.$transaction = origTx;
  }
});

test('ERP route modules mount requireFeature middleware and enforce feature access at runtime', async () => {
  const gatedRouters = [
    attendanceRoutes,
    feeRoutes,
    assignmentRoutes,
    timetableRoutes,
    importRoutes,
    reportsRoutes,
    academicCalendarRoutes,
    noticeRoutes,
    userRoutes,
  ];

  for (const router of gatedRouters) {
    const hasFeatureGuard = router.stack.some((layer) => {
      if (layer.handle?.toString().includes('evaluateAccess')) return true;
      if (layer.route) {
        return layer.route.stack.some((s) => s.handle?.name === 'enforceUserQuota');
      }
      return false;
    });
    assert.equal(hasFeatureGuard, true);
  }

  // Runtime check on attendanceRoutes' requireFeature layer
  const featureLayer = attendanceRoutes.stack.find((l) => l.handle?.toString().includes('evaluateAccess'));
  assert.ok(featureLayer);

  const origSub = prisma.schoolSubscription.findFirst;
  const origOverride = prisma.schoolFeatureOverride.findMany;
  const origGlobal = prisma.globalFeatureFlag.findMany;
  const origFeatures = prisma.feature.findMany;

  prisma.schoolSubscription.findFirst = async () => null;
  prisma.schoolFeatureOverride.findMany = async () => [];
  prisma.globalFeatureFlag.findMany = async () => [];
  prisma.feature.findMany = async () => [
    { id: 'f-att', key: 'attendance', name: 'Attendance', isCore: false, isActive: true },
  ];

  try {
    const res = createMockRes();
    let nextCalled = false;
    await featureLayer.handle(
      { user: { userId: 'u-1', role: 'ADMIN', schoolId: 'sch-no-sub' } },
      res,
      () => { nextCalled = true; }
    );
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'NO_ACTIVE_SUBSCRIPTION');
  } finally {
    prisma.schoolSubscription.findFirst = origSub;
    prisma.schoolFeatureOverride.findMany = origOverride;
    prisma.globalFeatureFlag.findMany = origGlobal;
    prisma.feature.findMany = origFeatures;
  }
});
