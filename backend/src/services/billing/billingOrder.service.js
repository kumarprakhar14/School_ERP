import prisma from '../../utils/db.js';

/**
 * Service responsible for managing the PaymentOrder lifecycle.
 */
export class BillingOrderService {
  
  /**
   * Initialize a new PaymentOrder
   */
  async createOrder({ schoolId, planPricingId, purpose, amount, currency, provider = 'DUMMY', metadata = {} }) {
    // Basic validation (allow amount === 0 for free plans, reject blank strings)
    const isBlankString = typeof amount === 'string' && amount.trim() === '';
    const numericAmount = amount == null || isBlankString ? NaN : Number(amount);
    if (!schoolId || !planPricingId || amount == null || isBlankString || !Number.isFinite(numericAmount) || numericAmount < 0 || !currency) {
      throw new Error('Missing or invalid required fields for PaymentOrder');
    }

    const order = await prisma.paymentOrder.create({
      data: {
        schoolId,
        planPricingId,
        purpose,
        amount,
        currency,
        provider,
        status: 'CREATED',
        metadata,
        // Optional: Set expiry, e.g., 24 hours from now
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      }
    });

    return order;
  }

  /**
   * Update order status to AWAITING_PAYMENT (typically after provider intent is created)
   */
  async markAwaitingPayment(orderId, providerOrderId) {
    const claim = await prisma.paymentOrder.updateMany({
      where: {
        id: orderId,
        status: { in: ['CREATED', 'AWAITING_PAYMENT'] },
      },
      data: {
        status: 'AWAITING_PAYMENT',
        providerOrderId,
      },
    });
    if (claim.count !== 1) {
      const latest = await prisma.paymentOrder.findUnique({ where: { id: orderId }, select: { status: true } });
      if (!latest) throw new Error('Order not found');
      throw new Error(`Cannot mark order as awaiting payment from status ${latest.status}`);
    }
    return await prisma.paymentOrder.findUnique({ where: { id: orderId } });
  }

  /**
   * Cancel an order atomically (never overwrites PAID/CANCELLED/EXPIRED)
   */
  async cancelOrder(orderId) {
    const claim = await prisma.paymentOrder.updateMany({
      where: {
        id: orderId,
        status: { in: ['CREATED', 'AWAITING_PAYMENT', 'PROCESSING', 'FAILED'] },
      },
      data: { status: 'CANCELLED' },
    });
    if (claim.count !== 1) {
      const latest = await prisma.paymentOrder.findUnique({ where: { id: orderId }, select: { status: true } });
      if (!latest) throw new Error('Order not found');
      throw new Error(`Cannot cancel order in status ${latest.status}`);
    }
    return await prisma.paymentOrder.findUnique({ where: { id: orderId } });
  }

  /**
   * Fetch an order by ID
   */
  async getOrder(orderId) {
    return await prisma.paymentOrder.findUnique({ 
      where: { id: orderId },
      include: {
        planPricing: {
          include: { plan: true }
        },
        transactions: true
      }
    });
  }
}

export default new BillingOrderService();
