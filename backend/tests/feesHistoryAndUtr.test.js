import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import { TransactionHistoryRepository } from '../src/repositories/TransactionHistoryRepository.js';
import { updatePayment, getFeeSummary } from '../src/controllers/feeController.js';
import { updatePaymentSchema } from '../src/validators/feeSchemas.js';
import { feeSummaryQuerySchema } from '../src/validators/paginationSchemas.js';

test('TransactionHistoryRepository maps invoice paymentCount and allPaymentsAmount', async () => {
  const origQueryRawUnsafe = prisma.$queryRawUnsafe;
  let capturedSql = '';

  try {
    prisma.$queryRawUnsafe = async (sql) => {
      if (sql.includes('COUNT(*)::int as total')) {
        return [{ total: 1 }];
      }
      capturedSql = sql;
      return [{
        id: 'inv-1',
        type: 'Invoice',
        invoiceNumber: 'INV-001',
        amount: 50000n,
        paidAmount: 20000n,
        hasPendingVerification: true,
        paymentCount: 3,
        allPaymentsAmount: 45000n,
        date: new Date('2026-01-01T00:00:00Z'),
        dueDate: null,
        remarks: 'Tuition',
        month: 1,
        year: 2026,
        studentId: 'stu-1',
        studentName: 'Asha',
        studentErpId: 'ERP-1',
        creatorName: 'Admin',
        sectionId: null,
        classId: null,
      }];
    };

    const result = await TransactionHistoryRepository.getPaginated('sch-1', { page: 1, limit: 20 });
    assert.ok(capturedSql.includes('"paymentCount"'));
    assert.ok(capturedSql.includes('"allPaymentsAmount"'));
    assert.equal(result.data[0].paymentCount, 3);
    assert.equal(result.data[0].allPaymentsAmount, 45000);
    assert.equal(result.data[0].paidAmount, 20000);
    assert.equal(result.data[0].hasPendingVerification, true);
  } finally {
    prisma.$queryRawUnsafe = origQueryRawUnsafe;
  }
});

test('updatePaymentSchema accepts optional valid UTR, blank string, or null and rejects invalid UTR', () => {
  assert.equal(updatePaymentSchema.safeParse({ amount: 100, utr: '412345678901' }).success, true);
  assert.equal(updatePaymentSchema.safeParse({ amount: 100, utr: '' }).success, true);
  assert.equal(updatePaymentSchema.safeParse({ amount: 100, utr: null }).success, true);
  assert.equal(updatePaymentSchema.safeParse({ amount: 100 }).success, true);
  assert.equal(updatePaymentSchema.safeParse({ amount: 100, utr: 'bad!' }).success, false);
  assert.equal(updatePaymentSchema.safeParse({ amount: 100, utr: '123' }).success, false);
});

test('updatePayment persists edited UTR, rejects duplicate active UTR, and preserves UTR when omitted', async () => {
  const origTx = prisma.$transaction;

  const runUpdate = async (body, duplicateRow = null) => {
    let savedData = null;
    prisma.$transaction = async (fn) => fn({
      payment: {
        findFirst: async (args) => {
          if (args.where.id === 'pay-1') {
            return { id: 'pay-1', invoiceId: 'inv-1', status: 'SUCCESS', invoice: { totalAmount: 50000 } };
          }
          return duplicateRow;
        },
        aggregate: async () => ({ _sum: { amount: 0 } }),
        update: async ({ data }) => {
          savedData = data;
          return { id: 'pay-1', ...data };
        },
      },
    });

    let payload = null;
    let err = null;
    await updatePayment(
      { params: { id: 'pay-1' }, user: { schoolId: 'sch-1' }, body },
      { json(d) { payload = d; } },
      (e) => { err = e; }
    );
    return { savedData, payload, err };
  };

  try {
    const edited = await runUpdate({ amount: 100, paymentMode: 'UPI', referenceNo: '', utr: 'UTR999888', remarks: '' });
    assert.equal(edited.err, null);
    assert.equal(edited.savedData.utr, 'UTR999888');
    assert.equal(edited.savedData.referenceNo, null);

    const dup = await runUpdate({ amount: 100, paymentMode: 'UPI', utr: 'DUP123456' }, { id: 'pay-2' });
    assert.equal(dup.err?.statusCode, 400);

    const omitted = await runUpdate({ amount: 100, paymentMode: 'CASH', referenceNo: 'REF-1', remarks: '' });
    assert.equal(omitted.err, null);
    assert.equal('utr' in omitted.savedData, false);
  } finally {
    prisma.$transaction = origTx;
  }
});

test('getFeeSummary supports studentId filter for ADMIN/ACCOUNTS while locking STUDENT to self', async () => {
  const validId = '11111111-1111-4111-8111-111111111111';
  const selfId = '22222222-2222-4222-8222-222222222222';
  assert.equal(feeSummaryQuerySchema.safeParse({ studentId: validId }).success, true);
  assert.equal(feeSummaryQuerySchema.safeParse({ studentId: 'not-a-uuid' }).success, false);

  const origQueryRawUnsafe = prisma.$queryRawUnsafe;
  const capturedParams = [];
  prisma.$queryRawUnsafe = async (sql, ...params) => {
    if (sql.includes('COUNT(*)::int as total')) {
      capturedParams.push(params);
      return [{ total: 0 }];
    }
    return [];
  };

  try {
    const run = async (role, userId) => {
      let err = null;
      await getFeeSummary(
        {
          user: { role, userId, schoolId: 'sch-1' },
          query: { studentId: validId, limit: '1', page: '1' },
          validatedQuery: { studentId: validId, limit: 1, page: 1 },
        },
        { setHeader() {}, json() {} },
        (e) => { err = e; }
      );
      assert.equal(err, null);
    };

    await run('ADMIN', 'admin-1');
    assert.ok(capturedParams[0].includes(validId));

    await run('STUDENT', selfId);
    assert.ok(capturedParams[1].includes(selfId));
    assert.equal(capturedParams[1].includes(validId), false);
  } finally {
    prisma.$queryRawUnsafe = origQueryRawUnsafe;
  }
});
