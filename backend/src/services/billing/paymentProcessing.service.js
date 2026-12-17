import prisma from '../../utils/db.js';
import { ACTIVE_SUBSCRIPTION_STATUSES, invalidateFeatureContext } from '../featureContextLoader.js';

const CLAIMABLE_ORDER_STATUSES = ['CREATED', 'AWAITING_PAYMENT', 'PROCESSING'];
const ONCE_VALID_UNTIL = new Date('2099-12-31T23:59:59.999Z');

const addMonthsClamped = (baseDate, monthsToAdd) => {
  const result = new Date(baseDate.getTime());
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + monthsToAdd);
  const daysInTargetMonth = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(originalDay, daysInTargetMonth));
  return result;
};

const calculateSubscriptionExpiry = (baseDate, interval) => {
  if (interval === 'MONTHLY') return addMonthsClamped(baseDate, 1);
  if (interval === 'QUARTERLY') return addMonthsClamped(baseDate, 3);
  if (interval === 'YEARLY') return addMonthsClamped(baseDate, 12);
  return null; // ONCE or non-recurring
};

/**
 * Service responsible for processing VerifiedPaymentEvents.
 * This acts as the secure boundary between the external gateway payload and internal business logic.
 */
export class PaymentProcessingService {
  
  /**
   * Process a normalized VerifiedPaymentEvent from a provider.
   * @param {Object} event - The VerifiedPaymentEvent
   */
  async processVerifiedPayment(event) {
    const { paymentOrderId, amount, currency, status } = event;

    // 1. Fetch the original order
    const order = await prisma.paymentOrder.findUnique({
      where: { id: paymentOrderId },
      include: {
        planPricing: {
          include: { plan: true }
        }
      }
    });

    if (!order) {
      throw new Error(`PaymentOrder not found: ${paymentOrderId}`);
    }

    // 2. State Machine & Expiry Checks
    if (order.status === 'PAID') {
      console.warn(`PaymentOrder ${paymentOrderId} is already PAID. Ignoring duplicate event.`);
      return { status: 'IGNORED', reason: 'ALREADY_PAID' };
    }

    if (['FAILED', 'CANCELLED', 'EXPIRED'].includes(order.status)) {
      throw new Error(`Cannot process payment for order in terminal state: ${order.status}`);
    }

    const now = new Date();
    if (order.expiresAt && new Date(order.expiresAt) <= now) {
      await prisma.paymentOrder.updateMany({
        where: { id: order.id, status: { in: CLAIMABLE_ORDER_STATUSES } },
        data: { status: 'EXPIRED' },
      });
      throw new Error(`PaymentOrder ${paymentOrderId} has expired`);
    }

    // 3. Strict Validation
    const orderAmount = parseFloat(order.amount.toString());
    const eventAmount = parseFloat(amount.toString());

    if (orderAmount !== eventAmount) {
      throw new Error(`Amount mismatch. Order: ${orderAmount}, Verified: ${eventAmount}`);
    }

    if (order.currency.toUpperCase() !== currency.toUpperCase()) {
      throw new Error(`Currency mismatch. Order: ${order.currency}, Verified: ${currency}`);
    }

    // 4. Process based on verified status
    if (status === 'FAILED') {
      await this._handleFailedPayment(order, event);
      return { status: 'FAILED_RECORDED' };
    }

    if (status === 'SUCCESS') {
      // 5. Execute Business Action (Atomically)
      const result = await this._handleSuccessfulPayment(order, event);
      if (result?.status === 'SUCCESS') {
        invalidateFeatureContext(order.schoolId);
      }
      return result;
    }

    throw new Error(`Unknown VerifiedPaymentEvent status: ${status}`);
  }

  async _handleFailedPayment(order, event) {
    await prisma.$transaction(async (tx) => {
      const claim = await tx.paymentOrder.updateMany({
        where: { id: order.id, status: { in: CLAIMABLE_ORDER_STATUSES } },
        data: { status: 'FAILED' },
      });
      if (claim.count !== 1) {
        return;
      }
      await tx.paymentTransaction.create({
        data: {
          paymentOrderId: order.id,
          provider: event.provider,
          providerPaymentId: event.providerPaymentId,
          amount: event.amount,
          currency: event.currency,
          status: 'FAILED',
          rawPayload: event.rawPayload || {}
        }
      });
    });
  }

  async _handleSuccessfulPayment(order, event) {
    return await prisma.$transaction(async (tx) => {
      const now = new Date();

      // Atomically claim the order before making any subscription/transaction writes
      const claim = await tx.paymentOrder.updateMany({
        where: {
          id: order.id,
          status: { in: CLAIMABLE_ORDER_STATUSES },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        data: { status: 'PAID' },
      });

      if (claim.count !== 1) {
        const latest = await tx.paymentOrder.findUnique({
          where: { id: order.id },
          select: { status: true, expiresAt: true },
        });
        if (latest?.status === 'PAID') {
          return { status: 'IGNORED', reason: 'ALREADY_PAID' };
        }
        if (latest?.expiresAt && new Date(latest.expiresAt) <= now) {
          throw new Error(`PaymentOrder ${order.id} has expired`);
        }
        throw new Error(`Cannot process payment for order in state: ${latest?.status}`);
      }

      // Find currently active subscription to extend from remaining validity or expire
      const activeSub = await tx.schoolSubscription.findFirst({
        where: {
          schoolId: order.schoolId,
          status: { in: ACTIVE_SUBSCRIPTION_STATUSES },
          startsAt: { lte: now },
          OR: [
            { expiresAt: null },
            { expiresAt: { gt: now } }
          ]
        },
        orderBy: [{ expiresAt: 'desc' }, { createdAt: 'desc' }],
      });

      const extensionBase = activeSub?.expiresAt && new Date(activeSub.expiresAt) > now
        ? new Date(activeSub.expiresAt)
        : now;

      const expiresAt = calculateSubscriptionExpiry(extensionBase, order.planPricing.interval);

      if (activeSub) {
        await tx.schoolSubscription.update({
          where: { id: activeSub.id },
          data: {
            expiresAt: now,
            status: 'EXPIRED'
          }
        });
      }

      // Create new subscription
      const newSub = await tx.schoolSubscription.create({
        data: {
          schoolId: order.schoolId,
          planId: order.planPricing.planId,
          planPricingId: order.planPricingId,
          status: 'ACTIVE',
          startsAt: now,
          expiresAt,
          notes: `Activated via PaymentOrder ${order.id}`,
        }
      });

      // Keep School.validUntil synced with paid subscription expiry (including ONCE lifetime plans)
      const targetSchoolValidUntil = order.planPricing.interval === 'ONCE' ? ONCE_VALID_UNTIL : expiresAt;
      if (targetSchoolValidUntil) {
        const school = await tx.school.findUnique({
          where: { id: order.schoolId },
          select: { validUntil: true }
        });
        if (school && school.validUntil < targetSchoolValidUntil) {
          await tx.school.update({
            where: { id: order.schoolId },
            data: { validUntil: targetSchoolValidUntil }
          });
        }
      }

      // Create the transaction record
      const transaction = await tx.paymentTransaction.create({
        data: {
          paymentOrderId: order.id,
          activatedSubscriptionId: newSub.id,
          provider: event.provider,
          providerPaymentId: event.providerPaymentId,
          amount: event.amount,
          currency: event.currency,
          status: 'SUCCESS',
          rawPayload: event.rawPayload || {},
          paidAt: now
        }
      });

      return {
        status: 'SUCCESS',
        transactionId: transaction.id,
        subscriptionId: newSub.id
      };
    });
  }
}

export default new PaymentProcessingService();
