import prisma from '../utils/db.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../errors/index.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';
import { lockInvoiceForUpdate } from '../utils/invoiceLock.js';

export const generateUpiUri = async (req, res, next) => {
  try {
    const { invoiceId } = req.params;
    const schoolId = req.user.schoolId;

    const invoice = await prisma.feeInvoice.findFirst({
      where: { id: invoiceId, schoolId }
    });
    
    if (!invoice) throw new NotFoundError('Invoice not found');
    if (req.user.role === 'STUDENT' && invoice.studentId !== req.user.userId) {
      throw new ForbiddenError('You are not authorized to access this invoice');
    }

    const school = await prisma.school.findUnique({
      where: { id: schoolId },
      include: { settings: true }
    });

    if (!school?.settings?.upiId) {
      throw new BadRequestError('UPI ID is not configured for this school. Please contact administration.');
    }

    const { upiId, merchantName } = school.settings;
    
    // Calculate remaining payable amount (exclude already SUCCESS and PENDING_VERIFICATION submissions)
    const payments = await prisma.payment.findMany({
      where: { invoiceId, status: { in: ['SUCCESS', 'PENDING_VERIFICATION'] } },
      select: { amount: true, status: true },
    });
    const paidOrPendingAmount = payments.reduce((sum, p) => sum + p.amount, 0);
    const dueAmount = invoice.totalAmount - paidOrPendingAmount;

    if (dueAmount <= 0) {
      const hasPending = payments.some((p) => p.status === 'PENDING_VERIFICATION');
      throw new BadRequestError(
        hasPending
          ? 'Invoice already has a pending verification payment covering the remaining due'
          : 'Invoice is already paid'
      );
    }

    // Format amount in INR decimals
    const amountStr = (dueAmount / 100).toFixed(2);
    
    // Build UPI URI
    const pa = encodeURIComponent(upiId.trim());
    const pn = encodeURIComponent(merchantName || school.name);
    const tn = encodeURIComponent(`Fee Payment for Inv ${invoice.invoiceNumber}`);
    const tr = `TXN${Date.now()}`;
    
    const uri = `upi://pay?pa=${pa}&pn=${pn}&am=${amountStr}&cu=INR&tn=${tn}&tr=${tr}`;

    res.json({
      uri,
      amount: dueAmount,
      upiId,
      merchantName: merchantName || school.name,
      invoiceNumber: invoice.invoiceNumber
    });
  } catch (error) {
    next(error);
  }
};

export const submitPayment = async (req, res, next) => {
  try {
    const { invoiceId } = req.params;
    const utr = String(req.body.utr || '').trim();
    const schoolId = req.user.schoolId;

    if (!utr) throw new BadRequestError('UTR number is required');

    const screenshotUrl = req.file ? req.file.path : null;

    const { invoice, payment, dueAmount } = await prisma.$transaction(async (tx) => {
      await lockInvoiceForUpdate(tx, invoiceId, schoolId);
      const foundInvoice = await tx.feeInvoice.findFirst({
        where: { id: invoiceId, schoolId },
      });

      if (!foundInvoice) throw new NotFoundError('Invoice not found');
      if (req.user.role === 'STUDENT' && foundInvoice.studentId !== req.user.userId) {
        throw new ForbiddenError('You are not authorized to submit payment for this invoice');
      }

      const existingPayments = await tx.payment.findMany({
        where: { invoiceId, status: { in: ['SUCCESS', 'PENDING_VERIFICATION'] } },
        select: { amount: true, status: true },
      });
      const pendingOrPaidAmount = existingPayments.reduce((sum, p) => sum + p.amount, 0);
      const remainingDue = foundInvoice.totalAmount - pendingOrPaidAmount;

      if (remainingDue <= 0) {
        throw new BadRequestError('Invoice is already paid or has a pending verification payment');
      }

      const duplicateUtr = await tx.payment.findFirst({
        where: { schoolId, utr: { equals: utr, mode: 'insensitive' }, status: { not: 'REJECTED' } },
        select: { id: true },
      });
      if (duplicateUtr) {
        throw new BadRequestError('A payment with this UTR number has already been submitted');
      }

      const createdPayment = await tx.payment.create({
        data: {
          schoolId,
          invoiceId,
          amount: remainingDue,
          paymentMode: 'UPI',
          utr,
          screenshotUrl,
          status: 'PENDING_VERIFICATION',
          paidAt: new Date(),
          receivedBy: req.user.role === 'STUDENT' ? null : req.user.userId,
        },
      });

      return { invoice: foundInvoice, payment: createdPayment, dueAmount: remainingDue };
    });

    res.status(201).json({ message: 'Payment submitted successfully', payment });

    // Emit notification event into outbox (after transaction commits;
    // fire-and-forget — response already sent, must not throw into next())
    const submitIdempotencyKey = generateIdempotencyKey('FEE_UPI_PAYMENT_SUBMITTED', 'payment', payment.id, 0);
    emitNotificationEvent({
      eventType: 'FEE_UPI_PAYMENT_SUBMITTED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'fees',
      schoolId,
      payload: {
        eventId: submitIdempotencyKey,
        eventType: 'FEE_UPI_PAYMENT_SUBMITTED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'fees',
        schoolId,
        entity: { type: 'payment', id: payment.id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { invoiceId, amountPaise: dueAmount, paymentMode: 'UPI' },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: submitIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit FEE_UPI_PAYMENT_SUBMITTED:', err.message));
  } catch (error) {
    next(error);
  }
};

export const getPendingPayments = async (req, res, next) => {
  try {
    const schoolId = req.user.schoolId;
    const query = req.validatedQuery || req.query;
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    
    const where = { schoolId, status: 'PENDING_VERIFICATION' };

    if (req.query.page !== undefined || req.query.limit !== undefined) {
      const [payments, total] = await Promise.all([
        prisma.payment.findMany({
          where,
          include: {
            invoice: {
              include: {
                student: { select: { name: true, erpId: true } }
              }
            }
          },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit
        }),
        prisma.payment.count({ where })
      ]);
      
      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Total-Pages', String(Math.ceil(total / limit)));
      res.setHeader('X-Current-Page', String(page));
      res.setHeader('X-Limit', String(limit));
      
      return res.json({ data: payments, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    }

    const payments = await prisma.payment.findMany({
      where,
      include: {
        invoice: {
          include: {
            student: { select: { name: true, erpId: true } }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(payments);
  } catch (error) {
    next(error);
  }
};

export const verifyPayment = async (req, res, next) => {
  try {
    const { paymentId } = req.params;
    const { action } = req.body; // 'approve' or 'reject'
    const schoolId = req.user.schoolId;

    if (!['approve', 'reject'].includes(action)) {
      throw new BadRequestError('Invalid action. Must be approve or reject.');
    }

    const newStatus = action === 'approve' ? 'SUCCESS' : 'REJECTED';

    const { payment, updated } = await prisma.$transaction(async (tx) => {
      const initial = await tx.payment.findFirst({
        where: { id: paymentId, schoolId },
        select: { id: true, invoiceId: true },
      });
      if (!initial) throw new NotFoundError('Payment not found');

      await lockInvoiceForUpdate(tx, initial.invoiceId, schoolId);

      const existing = await tx.payment.findFirst({
        where: { id: paymentId, schoolId },
        include: { invoice: true },
      });

      if (!existing) throw new NotFoundError('Payment not found');
      if (existing.status !== 'PENDING_VERIFICATION') {
        throw new BadRequestError(`Payment is already ${existing.status}`);
      }
      if (existing.receivedBy === req.user.userId || existing.invoice.studentId === req.user.userId) {
        throw new ForbiddenError('Self-verification of a submitted payment is not allowed');
      }

      if (action === 'approve') {
        const successPayments = await tx.payment.findMany({
          where: { invoiceId: existing.invoiceId, status: 'SUCCESS' },
          select: { amount: true },
        });
        const paidAmount = successPayments.reduce((sum, p) => sum + p.amount, 0);
        const remainingDue = existing.invoice.totalAmount - paidAmount;
        if (remainingDue <= 0 || existing.amount > remainingDue) {
          throw new BadRequestError('Payment exceeds remaining invoice due amount');
        }
      }

      const claim = await tx.payment.updateMany({
        where: { id: paymentId, schoolId, status: 'PENDING_VERIFICATION' },
        data: {
          status: newStatus,
          ...(action === 'approve' && { receivedBy: req.user.userId }),
        },
      });
      if (claim.count !== 1) {
        throw new BadRequestError('Payment has already been processed');
      }

      const refreshed = await tx.payment.findUnique({ where: { id: paymentId } });
      return { payment: existing, updated: refreshed };
    });

    res.json({ message: `Payment ${action}d successfully`, payment: updated });

    // Emit notification event into outbox (after transaction commits;
    // fire-and-forget — response already sent, must not throw into next())
    const verifyIdempotencyKey = generateIdempotencyKey('FEE_PAYMENT_VERIFIED', 'payment', payment.id, 0);
    emitNotificationEvent({
      eventType: 'FEE_PAYMENT_VERIFIED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'fees',
      schoolId,
      payload: {
        eventId: verifyIdempotencyKey,
        eventType: 'FEE_PAYMENT_VERIFIED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'fees',
        schoolId,
        entity: { type: 'payment', id: payment.id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { invoiceId: payment.invoiceId, action, invoiceNumber: payment.invoice?.invoiceNumber },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: verifyIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit FEE_PAYMENT_VERIFIED:', err.message));
  } catch (error) {
    next(error);
  }
};
