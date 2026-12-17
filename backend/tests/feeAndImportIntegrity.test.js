import test from 'node:test';
import assert from 'node:assert/strict';
import xlsx from 'xlsx';

import prisma from '../src/utils/db.js';
import { createInvoiceSchema, updatePaymentSchema, submitUpiPaymentSchema } from '../src/validators/feeSchemas.js';
import { createUserSchema } from '../src/validators/userSchemas.js';
import { submitPayment, verifyPayment } from '../src/controllers/paymentController.js';
import { recordPayment, getFeeSummary } from '../src/controllers/feeController.js';
import { FeeSummaryRepository } from '../src/repositories/FeeSummaryRepository.js';
import { previewFees, confirmFees, resolveAmbiguity, reconcileMatching } from '../src/services/feeImportService.js';
import { importStudents } from '../src/services/importService.js';

const mockNextCapture = () => {
  let err = null;
  const next = (e) => { err = e || null; };
  return { next, getError: () => err };
};

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(c) { this.statusCode = c; return this; },
  json(p) { this.body = p; return this; },
});

test('feeSchemas reject Infinity, NaN, zero/sub-paise, INT4 overflow, and invalid UTRs', () => {
  assert.equal(createInvoiceSchema.safeParse({
    studentId: '11111111-1111-4111-8111-111111111111',
    amount: Infinity,
    month: 4,
    year: 2026,
  }).success, false);

  assert.equal(updatePaymentSchema.safeParse({ amount: 0.001 }).success, false);
  assert.equal(updatePaymentSchema.safeParse({ amount: -10 }).success, false);
  assert.equal(updatePaymentSchema.safeParse({ amount: 999999999 }).success, false);
  assert.equal(updatePaymentSchema.safeParse({ amount: 100.5 }).success, true);

  assert.equal(submitUpiPaymentSchema.safeParse({ utr: '123' }).success, false);
  assert.equal(submitUpiPaymentSchema.safeParse({ utr: 'UTR 123456' }).success, false);
  assert.equal(submitUpiPaymentSchema.safeParse({ utr: 'UTR123456789' }).success, true);
});

test('submitPayment blocks duplicate PENDING_VERIFICATION or duplicate UTR submissions', async () => {
  const origTx = prisma.$transaction;

  try {
    // 1. Existing pending payment covers full invoice
    prisma.$transaction = async (fn) => {
      const tx = {
        feeInvoice: {
          findFirst: async () => ({ id: 'inv-1', studentId: 'stu-1', totalAmount: 50000, invoiceNumber: 'INV-1' }),
        },
        payment: {
          findMany: async () => [{ amount: 50000, status: 'PENDING_VERIFICATION' }],
          findFirst: async () => null,
        },
      };
      return fn(tx);
    };

    const cap1 = mockNextCapture();
    await submitPayment(
      {
        params: { invoiceId: 'inv-1' },
        body: { utr: 'UTR123456789' },
        user: { userId: 'stu-1', role: 'STUDENT', schoolId: 'school-1' },
      },
      createMockRes(),
      cap1.next
    );
    assert.equal(cap1.getError()?.statusCode, 400);

    // 2. Duplicate UTR
    prisma.$transaction = async (fn) => {
      const tx = {
        feeInvoice: {
          findFirst: async () => ({ id: 'inv-1', studentId: 'stu-1', totalAmount: 50000, invoiceNumber: 'INV-1' }),
        },
        payment: {
          findMany: async () => [],
          findFirst: async () => ({ id: 'pay-existing' }),
        },
      };
      return fn(tx);
    };

    const cap2 = mockNextCapture();
    await submitPayment(
      {
        params: { invoiceId: 'inv-1' },
        body: { utr: 'UTR123456789' },
        user: { userId: 'stu-1', role: 'STUDENT', schoolId: 'school-1' },
      },
      createMockRes(),
      cap2.next
    );
    assert.equal(cap2.getError()?.statusCode, 400);
  } finally {
    prisma.$transaction = origTx;
  }
});

test('verifyPayment blocks self-verification, overpayments, and non-atomic concurrent races', async () => {
  const origTx = prisma.$transaction;

  try {
    // 1. Self-verification blocked
    prisma.$transaction = async (fn) => fn({
      payment: {
        findFirst: async () => ({
          id: 'pay-1',
          invoiceId: 'inv-1',
          amount: 10000,
          status: 'PENDING_VERIFICATION',
          receivedBy: 'acc-1',
          invoice: { id: 'inv-1', studentId: 'stu-1', totalAmount: 10000 },
        }),
      },
    });
    const cap1 = mockNextCapture();
    await verifyPayment(
      {
        params: { paymentId: 'pay-1' },
        body: { action: 'approve' },
        user: { userId: 'acc-1', role: 'ACCOUNTS', schoolId: 'school-1' },
      },
      createMockRes(),
      cap1.next
    );
    assert.equal(cap1.getError()?.statusCode, 403);

    // 2. Overpayment blocked
    prisma.$transaction = async (fn) => fn({
      payment: {
        findFirst: async () => ({
          id: 'pay-2',
          invoiceId: 'inv-1',
          amount: 10000,
          status: 'PENDING_VERIFICATION',
          receivedBy: null,
          invoice: { id: 'inv-1', studentId: 'stu-1', totalAmount: 10000 },
        }),
        findMany: async () => [{ amount: 8000 }],
      },
    });
    const cap2 = mockNextCapture();
    await verifyPayment(
      {
        params: { paymentId: 'pay-2' },
        body: { action: 'approve' },
        user: { userId: 'acc-1', role: 'ACCOUNTS', schoolId: 'school-1' },
      },
      createMockRes(),
      cap2.next
    );
    assert.equal(cap2.getError()?.statusCode, 400);

    // 3. Atomic claim lost race (count: 0)
    prisma.$transaction = async (fn) => fn({
      payment: {
        findFirst: async () => ({
          id: 'pay-3',
          invoiceId: 'inv-1',
          amount: 10000,
          status: 'PENDING_VERIFICATION',
          receivedBy: null,
          invoice: { id: 'inv-1', studentId: 'stu-1', totalAmount: 10000 },
        }),
        findMany: async () => [],
        updateMany: async () => ({ count: 0 }),
      },
    });
    const cap3 = mockNextCapture();
    await verifyPayment(
      {
        params: { paymentId: 'pay-3' },
        body: { action: 'approve' },
        user: { userId: 'acc-1', role: 'ACCOUNTS', schoolId: 'school-1' },
      },
      createMockRes(),
      cap3.next
    );
    assert.equal(cap3.getError()?.statusCode, 400);
  } finally {
    prisma.$transaction = origTx;
  }
});

test('recordPayment rejects overpayment and getFeeSummary clamps per-invoice dueAmount', async () => {
  const origTx = prisma.$transaction;
  const origUserFindMany = prisma.user.findMany;
  const origQueryRaw = prisma.$queryRawUnsafe;

  try {
    prisma.$transaction = async (fn) => fn({
      feeInvoice: {
        findFirst: async () => ({ id: 'inv-1', studentId: 'stu-1', totalAmount: 10000 }),
      },
      payment: {
        aggregate: async () => ({ _sum: { amount: 8000 } }),
      },
    });

    const cap = mockNextCapture();
    await recordPayment(
      {
        user: { userId: 'acc-1', role: 'ACCOUNTS', schoolId: 'school-1' },
        body: { invoiceId: 'inv-1', amount: 30 }, // 3000 > 2000 remaining
      },
      createMockRes(),
      cap.next
    );
    assert.equal(cap.getError()?.statusCode, 400);

    // Per-invoice due clamping: Invoice A overpaid by 5000, Invoice B unpaid 10000 => dueAmount must be 10000
    prisma.user.findMany = async () => [{
      id: 'stu-1',
      name: 'Stu',
      erpId: 'ERP1',
      studentProfile: null,
      feeInvoices: [
        { totalAmount: 10000, dueDate: null, payments: [{ amount: 15000, status: 'SUCCESS' }] },
        { totalAmount: 10000, dueDate: null, payments: [] },
      ],
    }];
    const res = createMockRes();
    await getFeeSummary({ user: { role: 'ADMIN', schoolId: 'school-1' }, query: {} }, res, () => {});
    assert.equal(res.body[0].dueAmount, 10000);

    // Verify FeeSummaryRepository SQL uses GREATEST(0, ...)
    const sqlCalls = [];
    prisma.$queryRawUnsafe = async (sql) => {
      sqlCalls.push(sql);
      return /SELECT COUNT/i.test(sql) ? [{ total: 0 }] : [];
    };
    await FeeSummaryRepository.getPaginated('school-1', { page: 1, limit: 20 });
    assert.match(sqlCalls[0], /GREATEST\(0,\s*f\."totalAmount"\s*-\s*COALESCE\(sub\.paid,\s*0\)\)/);
  } finally {
    prisma.$transaction = origTx;
    prisma.user.findMany = origUserFindMany;
    prisma.$queryRawUnsafe = origQueryRaw;
  }
});

test('feeImportService enforces state machine, atomic claim, and ambiguity validation', async () => {
  const origFindFirst = prisma.importJob.findFirst;
  const origUpdateMany = prisma.importJob.updateMany;

  try {
    // 1. previewFees rejects COMPLETED job
    prisma.importJob.findFirst = async () => ({
      id: 'job-1',
      schoolId: 'school-1',
      status: 'COMPLETED',
      spreadsheetData: [],
      matchingData: [],
      resolvedOverrides: {},
    });
    await assert.rejects(() => previewFees('job-1', 'school-1'), (err) => err.statusCode === 400);

    // 2. reconcileMatching rejects COMPLETED job
    await assert.rejects(() => reconcileMatching('job-1', 'school-1'), (err) => err.statusCode === 400);

    // 3. resolveAmbiguity rejects invalid rowNumber or non-ambiguous row
    prisma.importJob.findFirst = async () => ({
      id: 'job-1',
      schoolId: 'school-1',
      status: 'AWAITING_RESOLUTION',
      spreadsheetData: [{ 'Total Fee': 100 }],
      matchingData: [{ rowNumber: 2, status: 'MATCHED', matchedStudentId: 'stu-1' }],
      resolvedOverrides: {},
    });
    await assert.rejects(
      () => resolveAmbiguity('job-1', [{ rowNumber: 2, resolvedStudentId: '11111111-1111-4111-8111-111111111111' }], 'school-1'),
      (err) => err.statusCode === 400
    );

    // 4. confirmFees rejects concurrent replay when updateMany claim returns 0
    prisma.importJob.findFirst = async () => ({
      id: 'job-1',
      schoolId: 'school-1',
      status: 'READY_FOR_CONFIRMATION',
      spreadsheetData: [],
      matchingData: [],
      resolvedOverrides: {},
    });
    prisma.importJob.updateMany = async () => ({ count: 0 });
    await assert.rejects(() => confirmFees('job-1', 'admin-1', 'school-1'), (err) => err.statusCode === 400);
  } finally {
    prisma.importJob.findFirst = origFindFirst;
    prisma.importJob.updateMany = origUpdateMany;
  }
});

test('importStudents requires Section column and createUserSchema requires sectionId for STUDENT', async () => {
  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet([
    { 'Student Name': 'Alice', Class: '10', Section: '' },
  ]);
  xlsx.utils.book_append_sheet(wb, ws, 'Students');
  const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

  const result = await importStudents('school-1', buf);
  assert.equal(result.success, false);
  assert.ok(result.errors.some((e) => e.field === 'Section'));

  const missingSectionUser = createUserSchema.safeParse({
    name: 'Alice',
    role: 'STUDENT',
    profileData: {},
  });
  assert.equal(missingSectionUser.success, false);

  const nullSectionUser = createUserSchema.safeParse({
    name: 'Alice',
    role: 'STUDENT',
    profileData: { sectionId: null },
  });
  assert.equal(nullSectionUser.success, false);
});
