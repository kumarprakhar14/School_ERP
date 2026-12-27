import prisma from '../utils/db.js';
import crypto from 'crypto';
import { BadRequestError, ForbiddenError, NotFoundError } from '../errors/index.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';
import { lockInvoiceForUpdate } from '../utils/invoiceLock.js';

const parseOptionalDueDate = (dueDate) => {
  if (dueDate === undefined || dueDate === null) return null;
  const trimmed = String(dueDate).trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (isNaN(parsed.getTime())) {
    throw new BadRequestError('Invalid due date');
  }
  return parsed;
};

const getUtcStartOfToday = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

const createInvoice = async (req, res, next) => {
  try {
    const { studentId, amount, month, year, remarks, dueDate } = req.body;
    const schoolId = req.user.schoolId;

    const student = await prisma.user.findFirst({
      where: {
        id: studentId,
        schoolId,
        role: 'STUDENT',
        isActive: true,
        isArchived: false,
      }
    });
    if (!student) {
      throw new NotFoundError('Active student not found');
    }
    
    const invoiceNumber = `INV-${year}-${month}-${crypto.randomUUID().substring(0, 8).toUpperCase()}`;

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.feeInvoice.create({
        data: {
          invoiceNumber,
          schoolId,
          studentId,
          totalAmount: Math.round(parseFloat(amount) * 100),
          month: parseInt(month),
          year: parseInt(year),
          dueDate: parseOptionalDueDate(dueDate),
          remarks,
          createdBy: req.user.userId,
        },
      });

      const idempotencyKey = generateIdempotencyKey('FEE_INVOICE_CREATED', 'invoice', invoice.id, 0);

      // Emit notification event into outbox (same transaction as business mutation)
      await emitNotificationEvent({
        eventType: 'FEE_INVOICE_CREATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'fees',
        schoolId,
        payload: {
          eventId: idempotencyKey,
          eventType: 'FEE_INVOICE_CREATED',
          gate: 'FEATURE_GATE',
          preferenceCategory: 'fees',
          schoolId,
          entity: { type: 'invoice', id: invoice.id },
          actor: { userId: req.user.userId, role: req.user.role, schoolId },
          metadata: { invoiceNumber, totalAmountPaise: invoice.totalAmount, month: invoice.month, year: invoice.year, dueDate: invoice.dueDate ? new Date(invoice.dueDate).toISOString() : null, studentId: invoice.studentId },
          occurredAt: new Date().toISOString(),
        },
        idempotencyKey,
        tx,
      });

      return { invoice, idempotencyKey };
    });

    res.status(201).json(result.invoice);
  } catch (error) {
    next(error);
  }
};

const recordPayment = async (req, res, next) => {
  try {
    const { invoiceId, amount, paymentMode, referenceNo, remarks } = req.body;
    const schoolId = req.user.schoolId;
    const amountPaise = Math.round(Number(amount) * 100);

    const { invoice, payment } = await prisma.$transaction(async (tx) => {
      await lockInvoiceForUpdate(tx, invoiceId, schoolId);
      const foundInvoice = await tx.feeInvoice.findFirst({
        where: { id: invoiceId, schoolId },
      });
      if (!foundInvoice) {
        throw new NotFoundError('Invoice not found');
      }

      const paidAgg = await tx.payment.aggregate({
        where: { invoiceId, status: 'SUCCESS' },
        _sum: { amount: true },
      });
      const paidAmount = paidAgg._sum.amount || 0;
      const remainingDue = foundInvoice.totalAmount - paidAmount;

      if (remainingDue <= 0) {
        throw new BadRequestError('Invoice is already fully paid');
      }
      if (amountPaise > remainingDue) {
        throw new BadRequestError(`Payment amount exceeds remaining invoice due (₹${(remainingDue / 100).toFixed(2)})`);
      }

      const createdPayment = await tx.payment.create({
        data: {
          schoolId,
          invoiceId,
          amount: amountPaise,
          paymentMode: paymentMode || null,
          referenceNo: referenceNo || null,
          remarks,
          paidAt: new Date(),
          receivedBy: req.user.userId,
        },
      });

      return { invoice: foundInvoice, payment: createdPayment };
    });

    // Emit notification event into outbox (after transaction commits) - fire and forget
    // so the business response is never blocked by notification emission
    const paymentIdempotencyKey = generateIdempotencyKey('FEE_PAYMENT_RECORDED', 'payment', payment.id, 0);
    emitNotificationEvent({
      eventType: 'FEE_PAYMENT_RECORDED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'fees',
      schoolId,
      payload: {
        eventId: paymentIdempotencyKey,
        eventType: 'FEE_PAYMENT_RECORDED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'fees',
        schoolId,
        entity: { type: 'payment', id: payment.id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { invoiceId, invoiceNumber: invoice.invoiceNumber, studentId: invoice.studentId, amountPaise, paymentMode, referenceNo },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: paymentIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit FEE_PAYMENT_RECORDED:', err.message));

    res.status(201).json(payment);
  } catch (error) {
    next(error);
  }
};

const getFeeSummary = async (req, res, next) => {
  try {
    if (!['ADMIN', 'ACCOUNTS', 'STUDENT'].includes(req.user.role)) {
      throw new ForbiddenError('Insufficient permissions to access fee summary');
    }
    const schoolId = req.user.schoolId;

    // If pagination params present, use DB-level paginated repository (new contract)
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined || req.query.q !== undefined || req.query.search !== undefined || req.query.status !== undefined || req.query.studentId !== undefined || req.query.classId !== undefined || req.query.sectionId !== undefined;
    if (hasPagination) {
      const { FeeSummaryRepository } = await import('../repositories/FeeSummaryRepository.js');
      const query = { ...req.query, ...(req.validatedQuery || {}) };
      const page = Math.max(1, parseInt(query.page) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 20));
      const q = query.q || query.search || '';
      const status = query.status || null;
      const classId = query.classId || null;
      const sectionId = query.sectionId || null;
      const sortBy = query.sortBy || 'name';
      const order = query.order || 'asc';
      const studentId = req.user.role === 'STUDENT' ? req.user.userId : (query.studentId || null);

      const { data, total } = await FeeSummaryRepository.getPaginated(schoolId, { page, limit, q, status, classId, sectionId, sortBy, order, studentId });

      // Compat headers
      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Total-Pages', String(Math.ceil(total / limit)));
      res.setHeader('X-Current-Page', String(page));
      res.setHeader('X-Limit', String(limit));

      return res.json({ data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    }
    
    let studentsWhere = { schoolId, role: 'STUDENT', isActive: true };
    if (req.user.role === 'STUDENT') {
      studentsWhere.id = req.user.userId;
    }
    
    const students = await prisma.user.findMany({
      where: studentsWhere,
      select: {
        id: true,
        name: true,
        erpId: true,
        studentProfile: {
          include: { section: { include: { class: true } } }
        },
        feeInvoices: {
          include: { payments: true }
        }
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }]
    });

    const summary = students.map(student => {
      let totalAmount = 0;
      let totalPaid = 0;
      let dueAmount = 0;
      let earliestPending = null;

      student.feeInvoices.forEach(inv => {
        totalAmount += inv.totalAmount;
        let invoicePaid = 0;
        inv.payments.forEach(p => {
          if (p.status === 'SUCCESS') {
            invoicePaid += p.amount;
          }
        });
        totalPaid += invoicePaid;
        dueAmount += Math.max(0, inv.totalAmount - invoicePaid);

        if (invoicePaid < inv.totalAmount) {
           if (inv.dueDate && (!earliestPending || inv.dueDate < earliestPending)) {
             earliestPending = inv.dueDate;
           }
        }
      });

      const utcTodayStart = getUtcStartOfToday();
      let status;
      if (student.feeInvoices.length === 0) {
        status = 'NO_FEES';
      } else if (dueAmount <= 0) {
        status = 'PAID';
      } else {
        if (totalPaid > 0) status = 'PARTIALLY_PAID';
        else status = 'PENDING';

        if (earliestPending && earliestPending < utcTodayStart) {
          status = 'OVERDUE';
        }
      }

      return {
        student: {
          id: student.id,
          name: student.name,
          erpId: student.erpId,
          classDetails: student.studentProfile?.section ? `${student.studentProfile.section.class.name} - ${student.studentProfile.section.name}` : 'N/A'
        },
        totalAmount,
        dueAmount,
        dueDate: earliestPending,
        status
      };
    });

    res.json(summary);
  } catch (error) {
    next(error);
  }
};

const getTransactionHistory = async (req, res, next) => {
  try {
    if (!['ADMIN', 'ACCOUNTS', 'STUDENT'].includes(req.user.role)) {
      throw new ForbiddenError('Insufficient permissions to access fee transaction history');
    }
    const schoolId = req.user.schoolId;
    const query = req.validatedQuery || req.query;
    let studentId = req.user.role === 'STUDENT' ? req.user.userId : (query.studentId || req.query.studentId);

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined || req.query.q !== undefined || req.query.search !== undefined || req.query.status !== undefined || req.query.paymentMode !== undefined || req.query.type !== undefined || req.query.fromDate !== undefined || req.query.toDate !== undefined;
    if (hasPagination) {
      const { TransactionHistoryRepository } = await import('../repositories/TransactionHistoryRepository.js');
      const page = Math.max(1, parseInt(query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
      const q = query.q || query.search || '';
      const status = query.status || null;
      const paymentMode = query.paymentMode || null;
      const type = query.type || null;
      const fromDate = query.fromDate || null;
      const toDate = query.toDate || null;
      const sortBy = query.sortBy || 'date';
      const order = query.order || 'desc';

      const { data, total } = await TransactionHistoryRepository.getPaginated(schoolId, { page, limit, q, studentId, status, paymentMode, type, fromDate, toDate, sortBy, order });

      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Total-Pages', String(Math.ceil(total / limit)));
      res.setHeader('X-Current-Page', String(page));
      res.setHeader('X-Limit', String(limit));

      return res.json({ data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    }
    
    let whereClause = { schoolId };
    if (studentId) whereClause.studentId = studentId;

    const invoices = await prisma.feeInvoice.findMany({
      where: whereClause,
      include: {
        student: { select: { id: true, name: true, erpId: true, studentProfile: { include: { section: { include: { class: true } } } } } },
        creator: { select: { name: true } },
        payments: true
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }]
    });

    let history = [];
    invoices.forEach(inv => {
      const paidAmount = inv.payments
        .filter(p => p.status === 'SUCCESS')
        .reduce((sum, p) => sum + p.amount, 0);
      const hasPendingVerification = inv.payments.some(p => p.status === 'PENDING_VERIFICATION');
      const paymentCount = inv.payments.length;
      const allPaymentsAmount = inv.payments.reduce((sum, p) => sum + p.amount, 0);

      history.push({
        id: inv.id,
        type: 'Invoice',
        invoiceNumber: inv.invoiceNumber,
        amount: inv.totalAmount,
        paidAmount,
        hasPendingVerification,
        paymentCount,
        allPaymentsAmount,
        date: inv.createdAt,
        dueDate: inv.dueDate,
        remarks: inv.remarks,
        month: inv.month,
        year: inv.year,
        student: inv.student,
        creator: inv.creator
      });
      inv.payments.forEach(pay => {
        history.push({
          id: pay.id,
          type: 'Payment',
          invoiceNumber: inv.invoiceNumber,
          amount: pay.amount,
          date: pay.paidAt,
          paymentMode: pay.paymentMode,
          referenceNo: pay.referenceNo,
          utr: pay.utr,
          screenshotUrl: pay.screenshotUrl,
          remarks: pay.remarks,
          status: pay.status,
          student: inv.student,
        });
      });
    });

    history.sort((a, b) => new Date(b.date) - new Date(a.date) || a.id.localeCompare(b.id));

    res.json(history);
  } catch (error) {
    next(error);
  }
};

const updateInvoice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { amount, month, year, remarks, dueDate } = req.body;
    const schoolId = req.user.schoolId;
    const newTotalPaise = Math.round(Number(amount) * 100);

    const updated = await prisma.$transaction(async (tx) => {
      await lockInvoiceForUpdate(tx, id, schoolId);
      const invoice = await tx.feeInvoice.findFirst({ where: { id, schoolId } });
      if (!invoice) throw new NotFoundError('Invoice not found');

      const paidAgg = await tx.payment.aggregate({
        where: { invoiceId: id, status: 'SUCCESS' },
        _sum: { amount: true },
      });
      const paidAmount = paidAgg._sum.amount || 0;
      if (newTotalPaise < paidAmount) {
        throw new BadRequestError(`Invoice total cannot be less than already paid amount (₹${(paidAmount / 100).toFixed(2)})`);
      }

      return tx.feeInvoice.update({
        where: { id },
        data: {
          totalAmount: newTotalPaise,
          month: parseInt(month, 10),
          year: parseInt(year, 10),
          dueDate: parseOptionalDueDate(dueDate),
          remarks,
        },
      });
    });

    // Emit notification event into outbox (after transaction commits) - fire and forget
    const updatedInvoice = await prisma.feeInvoice.findFirst({ where: { id, schoolId } });
    const updateIdempotencyKey = generateIdempotencyKey('FEE_INVOICE_UPDATED', 'invoice', id, Date.now());
    emitNotificationEvent({
      eventType: 'FEE_INVOICE_UPDATED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'fees',
      schoolId,
      payload: {
        eventId: updateIdempotencyKey,
        eventType: 'FEE_INVOICE_UPDATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'fees',
        schoolId,
        entity: { type: 'invoice', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { invoiceNumber: updatedInvoice?.invoiceNumber, totalAmountPaise: newTotalPaise, month: parseInt(month, 10), year: parseInt(year, 10) },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: updateIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit FEE_INVOICE_UPDATED:', err.message));

    res.json(updated);
  } catch (error) {
    next(error);
  }
};

const deleteInvoice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const schoolId = req.user.schoolId;

    const deletedInvoice = await prisma.$transaction(async (tx) => {
      await lockInvoiceForUpdate(tx, id, schoolId);
      const invoice = await tx.feeInvoice.findFirst({ where: { id, schoolId } });
      if (!invoice) throw new NotFoundError('Invoice not found');

      await tx.payment.deleteMany({ where: { invoiceId: id } });
      await tx.feeInvoice.delete({ where: { id } });
      // Snapshot recipient BEFORE deletion — the consumer resolves
      // asynchronously, when the invoice no longer exists.
      return { studentId: invoice.studentId, invoiceNumber: invoice.invoiceNumber };
    });

    // Emit notification event into outbox (after transaction commits) - fire and forget
    const deleteIdempotencyKey = generateIdempotencyKey('FEE_INVOICE_DELETED', 'invoice', id, Date.now());
    emitNotificationEvent({
      eventType: 'FEE_INVOICE_DELETED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'fees',
      schoolId,
      payload: {
        eventId: deleteIdempotencyKey,
        eventType: 'FEE_INVOICE_DELETED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'fees',
        schoolId,
        entity: { type: 'invoice', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { studentId: deletedInvoice.studentId, invoiceNumber: deletedInvoice.invoiceNumber },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: deleteIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit FEE_INVOICE_DELETED:', err.message));

    res.json({ message: 'Invoice and associated payments deleted successfully' });
  } catch (error) {
    next(error);
  }
};

const updatePayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { amount, paymentMode, referenceNo, utr, remarks } = req.body;
    const hasUtrField = Object.prototype.hasOwnProperty.call(req.body, 'utr');
    const normalizedUtr = hasUtrField ? (typeof utr === 'string' && utr.trim() ? utr.trim() : null) : undefined;
    const schoolId = req.user.schoolId;
    const newAmountPaise = Math.round(Number(amount) * 100);

    const updated = await prisma.$transaction(async (tx) => {
      const initial = await tx.payment.findFirst({
        where: { id, schoolId },
        select: { id: true, invoiceId: true },
      });
      if (!initial) throw new NotFoundError('Payment not found');

      await lockInvoiceForUpdate(tx, initial.invoiceId, schoolId);

      const payment = await tx.payment.findFirst({
        where: { id, schoolId },
        include: { invoice: true },
      });
      if (!payment) throw new NotFoundError('Payment not found');

      if (normalizedUtr && payment.status !== 'REJECTED') {
        const duplicateUtr = await tx.payment.findFirst({
          where: {
            schoolId,
            utr: { equals: normalizedUtr, mode: 'insensitive' },
            status: { not: 'REJECTED' },
            id: { not: id },
          },
          select: { id: true },
        });
        if (duplicateUtr) {
          throw new BadRequestError('A payment with this UTR number has already been submitted');
        }
      }

      if (payment.status === 'SUCCESS' || payment.status === 'PENDING_VERIFICATION') {
        const relevantStatuses = payment.status === 'SUCCESS'
          ? ['SUCCESS']
          : ['SUCCESS', 'PENDING_VERIFICATION'];
        const otherPaidAgg = await tx.payment.aggregate({
          where: { invoiceId: payment.invoiceId, status: { in: relevantStatuses }, id: { not: id } },
          _sum: { amount: true },
        });
        const otherPaid = otherPaidAgg._sum.amount || 0;
        if (otherPaid + newAmountPaise > payment.invoice.totalAmount) {
          throw new BadRequestError('Updated payment amount exceeds remaining invoice due');
        }
      }

      const data = {
        amount: newAmountPaise,
        paymentMode: paymentMode || null,
        referenceNo: referenceNo || null,
        remarks,
      };
      if (normalizedUtr !== undefined) {
        data.utr = normalizedUtr;
      }

      return tx.payment.update({
        where: { id },
        data,
      });
    });

    // Emit notification event into outbox (after transaction commits) - fire and forget
    const updatePaymentIdempotencyKey = generateIdempotencyKey('FEE_PAYMENT_UPDATED', 'payment', id, Date.now());
    emitNotificationEvent({
      eventType: 'FEE_PAYMENT_UPDATED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'fees',
      schoolId,
      payload: {
        eventId: updatePaymentIdempotencyKey,
        eventType: 'FEE_PAYMENT_UPDATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'fees',
        schoolId,
        entity: { type: 'payment', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { invoiceId: updated.invoiceId, amountPaise: newAmountPaise },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: updatePaymentIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit FEE_PAYMENT_UPDATED:', err.message));

    res.json(updated);
  } catch (error) {
    next(error);
  }
};

const deletePayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const schoolId = req.user.schoolId;

    const payment = await prisma.payment.findFirst({ where: { id, schoolId } });
    if (!payment) throw new NotFoundError('Payment not found');

    // Snapshot recipient BEFORE deletion — consumer resolves asynchronously,
    // when the payment row no longer exists.
    const invoiceSnap = payment.invoiceId
      ? await prisma.feeInvoice.findUnique({ where: { id: payment.invoiceId }, select: { studentId: true, invoiceNumber: true } })
      : null;

    await prisma.payment.delete({ where: { id } });

    // Emit notification event into outbox (after deletion) - fire and forget
    const deletePaymentIdempotencyKey = generateIdempotencyKey('FEE_PAYMENT_DELETED', 'payment', id, Date.now());
    emitNotificationEvent({
      eventType: 'FEE_PAYMENT_DELETED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'fees',
      schoolId,
      payload: {
        eventId: deletePaymentIdempotencyKey,
        eventType: 'FEE_PAYMENT_DELETED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'fees',
        schoolId,
        entity: { type: 'payment', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { invoiceId: payment.invoiceId, studentId: invoiceSnap?.studentId || null, invoiceNumber: invoiceSnap?.invoiceNumber || null },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: deletePaymentIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit FEE_PAYMENT_DELETED:', err.message));

    res.json({ message: 'Payment deleted successfully' });
  } catch (error) {
    next(error);
  }
};

export { createInvoice, recordPayment, getFeeSummary, getTransactionHistory, updateInvoice, deleteInvoice, updatePayment, deletePayment };
