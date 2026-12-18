import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import { config } from '../src/config/env.js';
import { requestContextMiddleware } from '../src/middlewares/requestContext.middleware.js';
import { addPricingSchema, createSchoolOverrideSchema } from '../src/validators/subscriptionSchemas.js';
import { updateSchoolSettingsSchema } from '../src/validators/schoolSchemas.js';
import { updatePricing } from '../src/controllers/plans.controller.js';
import { simulatePayment } from '../src/controllers/billing.controller.js';
import dummyProvider from '../src/services/billing/providers/dummyProvider.js';
import { markAttendance } from '../src/controllers/attendanceController.js';
import { buildErrorReport } from '../src/services/importService.js';

const createMockRes = () => ({
  statusCode: 200,
  headers: {},
  body: null,
  setHeader(k, v) { this.headers[k] = v; },
  status(c) { this.statusCode = c; return this; },
  json(p) { this.body = p; return this; },
});

test('requestContextMiddleware rejects unsafe X-Request-Id header reflection', () => {
  const res = createMockRes();
  let nextCalled = false;
  requestContextMiddleware(
    { headers: { 'x-request-id': 'bad\r\nX-Injected: 1' } },
    res,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, true);
  assert.match(res.headers['X-Request-Id'], /^[0-9a-f-]{36}$/i);
});

test('subscriptionSchemas & schoolSchemas reject invalid prices, javascript logoUrl, and bad themeColor', () => {
  assert.equal(addPricingSchema.safeParse({ interval: 'MONTHLY', price: -10 }).success, false);
  assert.equal(addPricingSchema.safeParse({ interval: 'MONTHLY', price: 'NaN' }).success, false);
  assert.equal(addPricingSchema.safeParse({ interval: 'MONTHLY', price: 0 }).success, true);

  assert.equal(createSchoolOverrideSchema.safeParse({ featureId: 'bad', isEnabled: true }).success, false);

  assert.equal(updateSchoolSettingsSchema.safeParse({ logoUrl: 'javascript:alert(1)' }).success, false);
  assert.equal(updateSchoolSettingsSchema.safeParse({ themeColor: 'red' }).success, false);
  assert.equal(updateSchoolSettingsSchema.safeParse({ logoUrl: 'https://cdn.example.com/logo.png', themeColor: '#1d4ed8' }).success, true);
});

test('plans.controller.updatePricing rejects pricingId belonging to another plan', async () => {
  const origFindFirst = prisma.planPricing.findFirst;
  prisma.planPricing.findFirst = async () => null;
  try {
    const res = createMockRes();
    await updatePricing(
      { params: { id: 'plan-1', pricingId: 'pp-other' }, body: { price: 100 } },
      res
    );
    assert.equal(res.statusCode, 404);
  } finally {
    prisma.planPricing.findFirst = origFindFirst;
  }
});

test('simulatePayment and DummyProvider reject calls in production', async () => {
  const origEnv = config.nodeEnv;
  config.nodeEnv = 'production';
  try {
    const res = createMockRes();
    await simulatePayment({ params: { id: 'ord-1' }, body: { result: 'SUCCESS' } }, res);
    assert.equal(res.statusCode, 403);
    await assert.rejects(() => dummyProvider.verifyPayment({ paymentOrderId: 'ord-1', amount: 10, currency: 'INR', result: 'SUCCESS' }));
  } finally {
    config.nodeEnv = origEnv;
  }
});

test('markAttendance rejects unassigned TEACHER with 403', async () => {
  const origSection = prisma.section.findFirst;
  const origProfile = prisma.teacherProfile.findUnique;
  const origAssign = prisma.teacherAssignment.findFirst;
  const origTimetable = prisma.timeTableEntry.findFirst;

  prisma.section.findFirst = async () => ({ id: 'sec-1' });
  prisma.teacherProfile.findUnique = async () => ({ id: 'tp-1' });
  prisma.teacherAssignment.findFirst = async () => null;
  prisma.timeTableEntry.findFirst = async () => null;

  try {
    let capturedErr = null;
    await markAttendance(
      { user: { userId: 'tch-1', role: 'TEACHER', schoolId: 'sch-1' }, body: { sectionId: 'sec-1', date: '2026-12-18', records: [] } },
      createMockRes(),
      (err) => { capturedErr = err; }
    );
    assert.equal(capturedErr?.statusCode, 403);
  } finally {
    prisma.section.findFirst = origSection;
    prisma.teacherProfile.findUnique = origProfile;
    prisma.teacherAssignment.findFirst = origAssign;
    prisma.timeTableEntry.findFirst = origTimetable;
  }
});

test('buildErrorReport neutralizes CSV formula injection characters', () => {
  const csv = buildErrorReport([
    { row: 2, field: '=SUM(A1)', error: '+cmd|calc' },
    { row: 3, field: '-1', error: '@evil' },
  ]);
  assert.match(csv, /"'=SUM\(A1\)"/);
  assert.match(csv, /"'\+cmd\|calc"/);
  assert.match(csv, /"'-1"/);
  assert.match(csv, /"'@evil"/);
});
