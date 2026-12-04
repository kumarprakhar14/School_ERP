import prisma from '../utils/db.js';
import { ACTIVE_SUBSCRIPTION_STATUSES, invalidateFeatureContext } from '../services/featureContextLoader.js';

// GET /api/subscriptions/schools/:schoolId
export const getSchoolSubscriptions = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const subscriptions = await prisma.schoolSubscription.findMany({
      where: { schoolId },
      include: {
        plan: true,
        planPricing: true,
        activatedBy: {
          select: { id: true, name: true, erpId: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(subscriptions);
  } catch (error) {
    console.error('Failed to get school subscriptions:', error);
    res.status(500).json({ error: 'Failed to retrieve subscription history' });
  }
};

// POST /api/subscriptions/schools/:schoolId/assign
export const assignPlan = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const { planId, planPricingId, effectiveDate, expiresAt, notes } = req.body;
    const adminId = req.user.userId || req.user.id;

    // Validate plan and pricing
    const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
    if (!plan || !plan.isActive) {
      return res.status(400).json({ error: 'Invalid or inactive plan selected.' });
    }

    let pricing = null;
    if (planPricingId) {
      pricing = await prisma.planPricing.findUnique({ where: { id: planPricingId } });
      if (!pricing || !pricing.isActive || pricing.planId !== planId) {
        return res.status(400).json({ error: 'Invalid or inactive pricing selected.' });
      }
    }

    const now = new Date();
    const startsAt = effectiveDate ? new Date(effectiveDate) : now;
    if (Number.isNaN(startsAt.getTime())) {
      return res.status(400).json({ error: 'Invalid effectiveDate.' });
    }

    const parsedExpiresAt = expiresAt ? new Date(expiresAt) : null;
    if (parsedExpiresAt && Number.isNaN(parsedExpiresAt.getTime())) {
      return res.status(400).json({ error: 'Invalid expiresAt.' });
    }

    const isFuture = startsAt > now;

    // Use a transaction to gracefully handle active & scheduled subscriptions
    const result = await prisma.$transaction(async (tx) => {
      // Cancel any previously scheduled future subscriptions that have not started yet
      await tx.schoolSubscription.updateMany({
        where: {
          schoolId,
          status: { in: ACTIVE_SUBSCRIPTION_STATUSES },
          startsAt: { gt: now }
        },
        data: { status: 'CANCELLED' }
      });

      // Find the currently running subscription
      const activeSub = await tx.schoolSubscription.findFirst({
        where: {
          schoolId,
          status: { in: ACTIVE_SUBSCRIPTION_STATUSES },
          startsAt: { lte: now },
          OR: [
            { expiresAt: null },
            { expiresAt: { gt: now } }
          ]
        },
        orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }]
      });

      if (activeSub) {
        if (isFuture) {
          // Scheduled transition: keep current plan active until the future startsAt
          const nextExpiry = activeSub.expiresAt && activeSub.expiresAt < startsAt
            ? activeSub.expiresAt
            : startsAt;
          await tx.schoolSubscription.update({
            where: { id: activeSub.id },
            data: { expiresAt: nextExpiry }
          });
        } else {
          // Immediate replacement: expire current subscription now
          await tx.schoolSubscription.update({
            where: { id: activeSub.id },
            data: {
              expiresAt: startsAt,
              status: 'EXPIRED'
            }
          });
        }
      }

      // Create new subscription
      const newSub = await tx.schoolSubscription.create({
        data: {
          schoolId,
          planId,
          planPricingId: pricing?.id || null,
          status: 'ACTIVE',
          startsAt,
          expiresAt: parsedExpiresAt,
          notes,
          activatedById: adminId
        }
      });

      // Keep School.validUntil in sync if an immediate assignment extends validity
      if (!isFuture && parsedExpiresAt) {
        const school = await tx.school.findUnique({
          where: { id: schoolId },
          select: { validUntil: true }
        });
        if (school && school.validUntil < parsedExpiresAt) {
          await tx.school.update({
            where: { id: schoolId },
            data: { validUntil: parsedExpiresAt }
          });
        }
      }

      return newSub;
    });

    invalidateFeatureContext(schoolId);
    res.status(201).json(result);
  } catch (error) {
    console.error('Failed to assign plan:', error);
    res.status(500).json({ error: 'Failed to assign plan' });
  }
};

// POST /api/subscriptions/schools/:schoolId/suspend
export const suspendSubscription = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const { notes } = req.body;
    const now = new Date();

    const activeSub = await prisma.schoolSubscription.findFirst({
      where: {
        schoolId,
        status: { in: ACTIVE_SUBSCRIPTION_STATUSES },
        startsAt: { lte: now }
      },
      orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }]
    });

    if (!activeSub) return res.status(404).json({ error: 'No active subscription found to suspend.' });

    const updated = await prisma.schoolSubscription.update({
      where: { id: activeSub.id },
      data: { status: 'SUSPENDED', notes: notes ? `${activeSub.notes || ''}\n[Suspended]: ${notes}` : activeSub.notes }
    });

    invalidateFeatureContext(schoolId);
    res.json(updated);
  } catch (error) {
    console.error('Failed to suspend subscription:', error);
    res.status(500).json({ error: 'Failed to suspend subscription' });
  }
};

// POST /api/subscriptions/schools/:schoolId/reactivate
export const reactivateSubscription = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const { notes } = req.body;

    const suspendedSub = await prisma.schoolSubscription.findFirst({
      where: { schoolId, status: 'SUSPENDED' },
      orderBy: { createdAt: 'desc' }
    });

    if (!suspendedSub) return res.status(404).json({ error: 'No suspended subscription found.' });

    const updated = await prisma.schoolSubscription.update({
      where: { id: suspendedSub.id },
      data: { status: 'ACTIVE', notes: notes ? `${suspendedSub.notes || ''}\n[Reactivated]: ${notes}` : suspendedSub.notes }
    });

    invalidateFeatureContext(schoolId);
    res.json(updated);
  } catch (error) {
    console.error('Failed to reactivate subscription:', error);
    res.status(500).json({ error: 'Failed to reactivate subscription' });
  }
};

// POST /api/subscriptions/schools/:schoolId/cancel
export const cancelSubscription = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const { notes } = req.body;

    const currentSub = await prisma.schoolSubscription.findFirst({
      where: { schoolId, status: { in: [...ACTIVE_SUBSCRIPTION_STATUSES, 'SUSPENDED'] } },
      orderBy: { createdAt: 'desc' }
    });

    if (!currentSub) return res.status(404).json({ error: 'No cancellable subscription found.' });

    const updated = await prisma.schoolSubscription.update({
      where: { id: currentSub.id },
      data: {
        status: 'CANCELLED',
        expiresAt: new Date(),
        notes: notes ? `${currentSub.notes || ''}\n[Cancelled]: ${notes}` : currentSub.notes
      }
    });

    invalidateFeatureContext(schoolId);
    res.json(updated);
  } catch (error) {
    console.error('Failed to cancel subscription:', error);
    res.status(500).json({ error: 'Failed to cancel subscription' });
  }
};

// POST /api/subscriptions/schools/:schoolId/extend
export const extendSubscription = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const { newExpiryDate, notes } = req.body;

    if (!newExpiryDate) return res.status(400).json({ error: 'newExpiryDate is required.' });
    const parsedExpiry = new Date(newExpiryDate);
    if (Number.isNaN(parsedExpiry.getTime())) {
      return res.status(400).json({ error: 'Invalid newExpiryDate.' });
    }

    const activeSub = await prisma.schoolSubscription.findFirst({
      where: { schoolId, status: { in: ACTIVE_SUBSCRIPTION_STATUSES } },
      orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }]
    });

    if (!activeSub) return res.status(404).json({ error: 'No active subscription found to extend.' });

    const updated = await prisma.$transaction(async (tx) => {
      const sub = await tx.schoolSubscription.update({
        where: { id: activeSub.id },
        data: {
          expiresAt: parsedExpiry,
          notes: notes ? `${activeSub.notes || ''}\n[Extended]: ${notes}` : activeSub.notes
        }
      });

      const school = await tx.school.findUnique({
        where: { id: schoolId },
        select: { validUntil: true }
      });
      if (school && school.validUntil < parsedExpiry) {
        await tx.school.update({
          where: { id: schoolId },
          data: { validUntil: parsedExpiry }
        });
      }

      return sub;
    });

    invalidateFeatureContext(schoolId);
    res.json(updated);
  } catch (error) {
    console.error('Failed to extend subscription:', error);
    res.status(500).json({ error: 'Failed to extend subscription' });
  }
};
