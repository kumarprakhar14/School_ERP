import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import prisma from '../src/utils/db.js';
import { config } from '../src/config/env.js';
import { updateUser, disableUser, restoreUser } from '../src/controllers/userController.js';
import { getAllOrders, getSchoolOrders, simulatePayment, createOrder } from '../src/controllers/billing.controller.js';
import billingOrderService from '../src/services/billing/billingOrder.service.js';
import paymentProcessingService from '../src/services/billing/paymentProcessing.service.js';
import { createInvoiceSchema, updatePaymentSchema } from '../src/validators/feeSchemas.js';
import { feeHistoryQuerySchema, billingOrdersQuerySchema } from '../src/validators/paginationSchemas.js';
import { recordPayment, getFeeSummary } from '../src/controllers/feeController.js';
import { TransactionHistoryRepository } from '../src/repositories/TransactionHistoryRepository.js';
import { FeeSummaryRepository } from '../src/repositories/FeeSummaryRepository.js';
import { sanitizeData, reportError } from '../src/services/errorReportingService.js';
import { assertUserQuotaInTx } from '../src/services/userQuotaService.js';
import searchService from '../src/services/searchService.js';
import { invalidateAllFeatureContexts } from '../src/services/featureContextLoader.js';
import assignmentRoutes from '../src/routes/assignment.routes.js';
import feeRoutes from '../src/routes/fee.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  headers: {},
  setHeader(k, v) { this.headers[k] = v; },
  status(c) { this.statusCode = c; return this; },
  json(p) { this.body = p; return this; },
});

const captureNext = () => {
  let err = null;
  return { next: (e) => { err = e || null; }, getError: () => err };
};

test('C1: non-primary ADMIN cannot reset Primary ADMIN password or disable another ADMIN', async () => {
  const origFindFirst = prisma.user.findFirst;
  const origFindUnique = prisma.user.findUnique;
  const origTx = prisma.$transaction;

  try {
    prisma.user.findFirst = async () => ({
      id: 'primary-admin',
      role: 'ADMIN',
      schoolId: 'sch-1',
      isPrimary: true,
      isActive: true,
      isArchived: false,
    });
    prisma.user.findUnique = async () => ({ isPrimary: false });

    const capUpdate = captureNext();
    await updateUser(
      {
        params: { userId: 'primary-admin' },
        user: { userId: 'sub-admin', role: 'ADMIN', schoolId: 'sch-1' },
        body: { password: 'newpassword123' },
      },
      createMockRes(),
      capUpdate.next
    );
    assert.equal(capUpdate.getError()?.statusCode, 403);

    prisma.$transaction = async (fn) => fn({
      user: {
        findFirst: async () => ({ id: 'other-admin', role: 'ADMIN', schoolId: 'sch-1', isPrimary: false }),
        findUnique: async () => ({ isPrimary: false }),
        update: async () => { throw new Error('Should not update'); },
      },
    });
    const capDisable = captureNext();
    await disableUser(
      { params: { userId: 'other-admin' }, user: { userId: 'sub-admin', role: 'ADMIN', schoolId: 'sch-1' } },
      createMockRes(),
      capDisable.next
    );
    assert.equal(capDisable.getError()?.statusCode, 403);
  } finally {
    prisma.user.findFirst = origFindFirst;
    prisma.user.findUnique = origFindUnique;
    prisma.$transaction = origTx;
  }
});

test('C2: updateUser validates JSON-string profileData, blocks demoting isPrimary, and blocks inactive isPrimary transfer', async () => {
  const origFindFirst = prisma.user.findFirst;
  const origFindUnique = prisma.user.findUnique;

  try {
    // 1. Invalid JSON-string profileData schema
    const capJson = captureNext();
    await updateUser(
      {
        params: { userId: 'u-1' },
        user: { userId: 'sa-1', role: 'SUPER_ADMIN', schoolId: null },
        body: { profileData: JSON.stringify({ assignedSectionIds: 'not-an-array' }) },
      },
      createMockRes(),
      capJson.next
    );
    assert.equal(capJson.getError()?.statusCode, 400);

    // 2. Demoting isPrimary account role blocked
    prisma.user.findFirst = async () => ({
      id: 'primary-admin',
      role: 'ADMIN',
      schoolId: 'sch-1',
      isPrimary: true,
      isActive: true,
      isArchived: false,
    });
    const capDemote = captureNext();
    await updateUser(
      {
        params: { userId: 'primary-admin' },
        user: { userId: 'sa-1', role: 'SUPER_ADMIN', schoolId: null },
        body: { role: 'TEACHER' },
      },
      createMockRes(),
      capDemote.next
    );
    assert.equal(capDemote.getError()?.statusCode, 403);

    // 3. Transferring isPrimary to disabled ADMIN blocked
    prisma.user.findFirst = async () => ({
      id: 'inactive-admin',
      role: 'ADMIN',
      schoolId: 'sch-1',
      isPrimary: false,
      isActive: false,
      isArchived: false,
    });
    prisma.user.findUnique = async () => ({ isPrimary: true });
    const capInactive = captureNext();
    await updateUser(
      {
        params: { userId: 'inactive-admin' },
        user: { userId: 'primary-admin', role: 'ADMIN', schoolId: 'sch-1' },
        body: { isPrimary: true },
      },
      createMockRes(),
      capInactive.next
    );
    assert.equal(capInactive.getError()?.statusCode, 400);
  } finally {
    prisma.user.findFirst = origFindFirst;
    prisma.user.findUnique = origFindUnique;
  }
});

test('C3: assertUserQuotaInTx blocks bulk/restore/role-change over limit and searchService respects disabled features', async () => {
  const txMock = {
    $executeRaw: async () => 1,
    schoolSubscription: {
      findFirst: async () => ({
        startsAt: new Date('2025-01-01T00:00:00Z'),
        expiresAt: new Date('2099-01-01T00:00:00Z'),
        status: 'ACTIVE',
        plan: { name: 'Free', features: [{ featureId: 'f-stu', isEnabled: true, limitValue: 10, limitUnit: 'STUDENTS' }] },
      }),
    },
    schoolFeatureOverride: { findMany: async () => [] },
    globalFeatureFlag: { findMany: async () => [] },
    feature: { findMany: async () => [{ id: 'f-stu', key: 'students', isCore: true, isActive: true }] },
    user: { count: async () => 8 },
  };

  await assert.rejects(
    () => assertUserQuotaInTx(txMock, 'sch-1', 'STUDENT', 3),
    (err) => err.statusCode === 403 && err.code === 'FEATURE_LIMIT_EXCEEDED'
  );

  // restoreUser checks quota for archived STUDENT
  const origTx = prisma.$transaction;
  try {
    prisma.$transaction = async (fn) => fn({
      ...txMock,
      user: {
        ...txMock.user,
        findFirst: async () => ({ id: 'stu-arch', role: 'STUDENT', schoolId: 'sch-1', isPrimary: false, isArchived: true }),
        count: async () => 10,
        update: async () => { throw new Error('Should not restore past quota'); },
      },
    });
    const capRestore = captureNext();
    await restoreUser(
      { params: { userId: 'stu-arch' }, user: { userId: 'admin-1', role: 'ADMIN', schoolId: 'sch-1' } },
      createMockRes(),
      capRestore.next
    );
    assert.equal(capRestore.getError()?.statusCode, 403);
  } finally {
    prisma.$transaction = origTx;
  }

  // searchService skips feeInvoice/payment queries when FEES disabled
  const origSub = prisma.schoolSubscription.findFirst;
  const origOv = prisma.schoolFeatureOverride.findMany;
  const origGl = prisma.globalFeatureFlag.findMany;
  const origFeat = prisma.feature.findMany;
  const origUserFind = prisma.user.findMany;
  const origInvFind = prisma.feeInvoice.findMany;
  const origPayFind = prisma.payment.findMany;
  const origNoticeFind = prisma.notice.findMany;
  let invCalled = false;
  let payCalled = false;

  try {
    invalidateAllFeatureContexts();
    prisma.schoolSubscription.findFirst = async () => ({
      startsAt: new Date('2025-01-01T00:00:00Z'),
      expiresAt: new Date('2099-01-01T00:00:00Z'),
      status: 'ACTIVE',
      plan: { name: 'Basic', features: [{ featureId: 'f-fee', isEnabled: false }] },
    });
    prisma.schoolFeatureOverride.findMany = async () => [];
    prisma.globalFeatureFlag.findMany = async () => [];
    prisma.feature.findMany = async () => [
      { id: 'f-fee', key: 'fees', isCore: false, isActive: true },
      { id: 'f-not', key: 'notices', isCore: true, isActive: true },
    ];
    prisma.user.findMany = async () => [];
    prisma.notice.findMany = async () => [];
    prisma.feeInvoice.findMany = async () => { invCalled = true; return []; };
    prisma.payment.findMany = async () => { payCalled = true; return []; };

    await searchService.globalSearch({ role: 'ADMIN', schoolId: 'sch-no-fees' }, 'INV');
    assert.equal(invCalled, false);
    assert.equal(payCalled, false);
  } finally {
    prisma.schoolSubscription.findFirst = origSub;
    prisma.schoolFeatureOverride.findMany = origOv;
    prisma.globalFeatureFlag.findMany = origGl;
    prisma.feature.findMany = origFeat;
    prisma.user.findMany = origUserFind;
    prisma.feeInvoice.findMany = origInvFind;
    prisma.payment.findMany = origPayFind;
    prisma.notice.findMany = origNoticeFind;
    invalidateAllFeatureContexts();
  }
});

test('C4 & H9#6: validation schemas, query middleware coverage, and billing order ID search', async () => {
  assert.equal(feeHistoryQuerySchema.safeParse({ fromDate: '2026-02-31' }).success, false);
  assert.equal(feeHistoryQuerySchema.safeParse({ fromDate: '2026-02-28' }).success, true);
  assert.equal(billingOrdersQuerySchema.safeParse({ status: 'BOGUS' }).success, false);
  assert.equal(billingOrdersQuerySchema.safeParse({ status: 'PAID' }).success, true);

  const hasSubValidation = assignmentRoutes.stack.some(
    (l) => l.route?.path === '/:assignmentId/submissions' && l.route.stack.length >= 3
  );
  const hasPendingValidation = feeRoutes.stack.some(
    (l) => l.route?.path === '/upi/pending' && l.route.stack.length >= 3
  );
  assert.equal(hasSubValidation, true);
  assert.equal(hasPendingValidation, true);

  const origFindMany = prisma.paymentOrder.findMany;
  const origCount = prisma.paymentOrder.count;
  const capturedWheres = [];
  prisma.paymentOrder.findMany = async ({ where }) => { capturedWheres.push(where); return []; };
  prisma.paymentOrder.count = async () => 0;

  try {
    await getAllOrders(
      {
        query: { page: '1', limit: '20', q: '  ord-uuid  ' },
        validatedQuery: { page: 1, limit: 20, q: 'ord-uuid', sortBy: 'amount', order: 'asc' },
      },
      createMockRes()
    );
    assert.ok(capturedWheres[0].OR.some((clause) => clause.id?.contains === 'ord-uuid'));

    await getSchoolOrders(
      {
        user: { role: 'SUPER_ADMIN' },
        params: { schoolId: 'sch-1' },
        query: { page: '1', limit: '20', q: 'ord-uuid' },
        validatedQuery: { page: 1, limit: 20, q: 'ord-uuid', sortBy: 'createdAt', order: 'desc' },
      },
      createMockRes()
    );
    assert.ok(capturedWheres[1].OR.some((clause) => clause.id?.contains === 'ord-uuid'));
  } finally {
    prisma.paymentOrder.findMany = origFindMany;
    prisma.paymentOrder.count = origCount;
  }
});

test('C6 & M#5: row locking, strict dueDate/decimals, strict SUCCESS summary, and TransactionHistory type=INVOICE + status', async () => {
  // Whitespace dueDate becomes null; invalid calendar date rejected; >2 decimal places rejected
  const parsedBlankDue = createInvoiceSchema.safeParse({
    studentId: '11111111-1111-4111-8111-111111111111',
    amount: 100.5,
    month: 4,
    year: 2026,
    dueDate: '   ',
  });
  assert.equal(parsedBlankDue.success, true);
  assert.equal(parsedBlankDue.data.dueDate, null);

  assert.equal(createInvoiceSchema.safeParse({
    studentId: '11111111-1111-4111-8111-111111111111',
    amount: 100.5,
    month: 4,
    year: 2026,
    dueDate: '2026-02-31',
  }).success, false);
  assert.equal(updatePaymentSchema.safeParse({ amount: 10.999 }).success, false);

  // recordPayment calls FOR UPDATE row lock inside transaction
  const origTx = prisma.$transaction;
  let lockCalled = false;
  try {
    prisma.$transaction = async (fn) => fn({
      $queryRaw: async () => { lockCalled = true; return [{ id: 'inv-1' }]; },
      feeInvoice: { findFirst: async () => ({ id: 'inv-1', studentId: 'stu-1', totalAmount: 10000 }) },
      payment: { aggregate: async () => ({ _sum: { amount: 0 } }), create: async ({ data }) => ({ id: 'pay-1', ...data }) },
    });
    const res = createMockRes();
    await recordPayment(
      { user: { userId: 'acc-1', role: 'ACCOUNTS', schoolId: 'sch-1' }, body: { invoiceId: 'inv-1', amount: 50 } },
      res,
      () => {}
    );
    assert.equal(lockCalled, true);
    assert.equal(res.statusCode, 201);
  } finally {
    prisma.$transaction = origTx;
  }

  // Legacy getFeeSummary ignores payments with missing/null status
  const origUserFindMany = prisma.user.findMany;
  try {
    prisma.user.findMany = async () => [{
      id: 'stu-1',
      name: 'Stu',
      erpId: 'E1',
      studentProfile: null,
      feeInvoices: [{ totalAmount: 10000, dueDate: null, payments: [{ amount: 5000, status: null }] }],
    }];
    const res = createMockRes();
    await getFeeSummary({ user: { role: 'ADMIN', schoolId: 'sch-1' }, query: {} }, res, () => {});
    assert.equal(res.body[0].dueAmount, 10000);
    assert.equal(res.body[0].status, 'PENDING');
  } finally {
    prisma.user.findMany = origUserFindMany;
  }

  // FeeSummaryRepository includes schoolId defense-in-depth on FeeInvoice join
  const origRaw = prisma.$queryRawUnsafe;
  const capturedCalls = [];
  try {
    prisma.$queryRawUnsafe = async (sql, ...params) => {
      capturedCalls.push({ sql, params });
      return /SELECT COUNT/i.test(sql) ? [{ total: 0 }] : [];
    };
    await FeeSummaryRepository.getPaginated('sch-1', { page: 1, limit: 20 });
    assert.match(capturedCalls[0].sql, /LEFT JOIN "FeeInvoice" f ON f\."studentId" = u\.id AND f\."schoolId" = \$1/);

    // M#5: type=INVOICE + status=SUCCESS returns empty without hitting DB
    capturedCalls.length = 0;
    const emptyRes = await TransactionHistoryRepository.getPaginated('sch-1', {
      page: 1,
      limit: 20,
      type: 'INVOICE',
      status: 'SUCCESS',
    });
    assert.deepEqual(emptyRes, { data: [], total: 0 });
    assert.equal(capturedCalls.length, 0);

    // M#5: type=PAYMENT + status=SUCCESS + fromDate uses contiguous $1..$n params and PaymentStatus cast
    await TransactionHistoryRepository.getPaginated('sch-1', {
      page: 1,
      limit: 20,
      type: 'PAYMENT',
      status: 'SUCCESS',
      fromDate: '2026-01-01',
    });
    assert.match(capturedCalls[0].sql, /\$1/);
    assert.match(capturedCalls[0].sql, /\$2/);
    assert.match(capturedCalls[0].sql, /\$3::"PaymentStatus"/);
    assert.equal(capturedCalls[0].params.length, 3);
  } finally {
    prisma.$queryRawUnsafe = origRaw;
  }
});

test('C9: cancelOrder atomic guard, blank amount reject, non-DUMMY simulate reject, and scheduled/null-shadowing fix', async () => {
  await assert.rejects(() => billingOrderService.createOrder({
    schoolId: 'sch-1',
    planPricingId: 'pp-1',
    purpose: 'SUBSCRIPTION_PURCHASE',
    amount: '   ',
    currency: 'INR',
  }));

  const origUpdateMany = prisma.paymentOrder.updateMany;
  const origFindUnique = prisma.paymentOrder.findUnique;
  try {
    prisma.paymentOrder.updateMany = async () => ({ count: 0 });
    prisma.paymentOrder.findUnique = async () => ({ status: 'PAID' });
    await assert.rejects(() => billingOrderService.cancelOrder('ord-paid'), /PAID/);
  } finally {
    prisma.paymentOrder.updateMany = origUpdateMany;
    prisma.paymentOrder.findUnique = origFindUnique;
  }

  // createOrder rejects inactive school
  const origSchoolFind = prisma.school.findUnique;
  const origPricingFind = prisma.planPricing.findUnique;
  try {
    prisma.school.findUnique = async () => ({ id: 'sch-1', status: 'INACTIVE', isArchived: false });
    prisma.planPricing.findUnique = async () => ({ id: 'pp-1', isActive: true, plan: { isActive: true, isPublic: true } });
    const res = createMockRes();
    await createOrder({ user: { role: 'ADMIN', schoolId: 'sch-1' }, body: { planPricingId: 'pp-1' } }, res);
    assert.equal(res.statusCode, 403);
  } finally {
    prisma.school.findUnique = origSchoolFind;
    prisma.planPricing.findUnique = origPricingFind;
  }

  // simulatePayment rejects non-DUMMY provider orders (when not production)
  const origNodeEnv = config.nodeEnv;
  const origGetOrder = billingOrderService.getOrder;
  try {
    config.nodeEnv = 'development';
    billingOrderService.getOrder = async () => ({ id: 'ord-stripe', provider: 'STRIPE', amount: '100', currency: 'INR' });
    const res = createMockRes();
    await simulatePayment({ params: { id: 'ord-stripe' }, body: { result: 'SUCCESS' } }, res);
    assert.equal(res.statusCode, 400);
  } finally {
    config.nodeEnv = origNodeEnv;
    billingOrderService.getOrder = origGetOrder;
  }

  // PaymentProcessingService chooses dated expiresAt over null sub and cancels future scheduled subs
  const origFindOrder = prisma.paymentOrder.findUnique;
  const origTx = prisma.$transaction;
  const subUpdateManyCalls = [];
  let createdSub = null;
  try {
    prisma.paymentOrder.findUnique = async () => ({
      id: 'ord-1',
      schoolId: 'sch-1',
      planPricingId: 'pp-m',
      status: 'AWAITING_PAYMENT',
      amount: '500.00',
      currency: 'INR',
      expiresAt: new Date('2099-01-01T00:00:00Z'),
      planPricing: { interval: 'MONTHLY', planId: 'p-1', plan: { id: 'p-1' } },
    });
    prisma.$transaction = async (fn) => fn({
      paymentOrder: { updateMany: async () => ({ count: 1 }) },
      school: { findUnique: async () => ({ validUntil: new Date('2099-12-31T23:59:59.999Z'), status: 'ACTIVE', isArchived: false }), update: async () => ({}) },
      schoolSubscription: {
        findMany: async () => [
          { id: 'sub-null', expiresAt: null },
          { id: 'sub-dated', expiresAt: new Date('2027-01-31T00:00:00.000Z') },
        ],
        updateMany: async (args) => { subUpdateManyCalls.push(args); return { count: 1 }; },
        create: async ({ data }) => { createdSub = data; return { id: 'sub-new', ...data }; },
      },
      paymentTransaction: { create: async ({ data }) => ({ id: 'txn-1', ...data }) },
    });
    await paymentProcessingService.processVerifiedPayment({
      paymentOrderId: 'ord-1',
      provider: 'DUMMY',
      providerPaymentId: 'p-1',
      amount: 500,
      currency: 'INR',
      status: 'SUCCESS',
    });
    assert.equal(createdSub.expiresAt.toISOString(), '2027-02-28T00:00:00.000Z');
    assert.equal(subUpdateManyCalls[0].data.status, 'CANCELLED'); // cancels future scheduled subs
    assert.equal(subUpdateManyCalls[1].data.status, 'EXPIRED');
  } finally {
    prisma.paymentOrder.findUnique = origFindOrder;
    prisma.$transaction = origTx;
  }
});

test('C13: redaction guards, fail-closed webhook send, and workflow hardening checks', async () => {
  const circular = { email: 'alice@example.com', createdAt: new Date('2026-01-01T00:00:00Z'), note: 'Bearer abc.def.ghi' };
  circular.self = circular;
  const out = sanitizeData(circular);
  assert.equal(out.email, '[REDACTED]');
  assert.equal(out.createdAt, '2026-01-01T00:00:00.000Z');
  assert.equal(out.note, 'Bearer [REDACTED]');
  assert.equal(out.self, '[CIRCULAR]');

  // Fail closed when webhook URL is set without secret
  const origNodeEnv = config.nodeEnv;
  const origUrl = config.errorReportingWebhookUrl;
  const origSecret = config.errorReportingWebhookSecret;
  const origFindFirst = prisma.productionError.findFirst;
  const origUpdate = prisma.productionError.update;
  const origFetch = globalThis.fetch;
  let fetchCalled = false;
  const statuses = [];

  try {
    config.nodeEnv = 'production';
    config.errorReportingWebhookUrl = 'https://example.invalid/hook';
    config.errorReportingWebhookSecret = '';
    prisma.productionError.findFirst = async () => ({ id: 'err-1', occurrenceCount: 1 });
    prisma.productionError.update = async ({ data }) => {
      if (data.reportingStatus) statuses.push(data.reportingStatus);
      return { id: 'err-1', occurrenceCount: 2 };
    };
    globalThis.fetch = async () => { fetchCalled = true; return { ok: true }; };

    await reportError(new Error('Email alice@example.com leaked'), new Map([
      ['ip', '10.20.30.40'],
      ['req', { method: 'GET', originalUrl: '/api/reset?token=secret123', body: {}, query: {}, params: {}, get: () => 'UA' }],
    ]));
    assert.equal(fetchCalled, false);
    assert.deepEqual(statuses, ['FAILED']);
  } finally {
    config.nodeEnv = origNodeEnv;
    config.errorReportingWebhookUrl = origUrl;
    config.errorReportingWebhookSecret = origSecret;
    prisma.productionError.findFirst = origFindFirst;
    prisma.productionError.update = origUpdate;
    globalThis.fetch = origFetch;
  }

  const wf = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/workflows/Error_Reporting_System.json'), 'utf8'));
  const verify = wf.nodes.find((n) => n.name === 'Code (Verify Webhook Signature)');
  assert.match(verify.parameters.jsCode, /if \(!secret\)/);
  assert.match(verify.parameters.jsCode, /> 300/);
  const prep = wf.nodes.find((n) => n.name === 'Edit Fields (Prepare AI Context)');
  assert.match(prep.parameters.assignments.assignments[0].value, /\\u003c/);
  const gemini = wf.nodes.find((n) => n.name === 'Gemini');
  assert.equal(gemini.parameters.messages.values[0].role, 'system');
  const parseNode = wf.nodes.find((n) => n.name === 'Code (Parse & Validate AI Response)');
  assert.match(parseNode.parameters.jsCode, /crypto\.randomUUID\(\)/);
  assert.match(parseNode.parameters.jsCode, /models\/gemini-3\.5-flash/);
});
