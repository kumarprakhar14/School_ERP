import prisma from '../utils/db.js';
import { invalidateAllFeatureContexts } from '../services/featureContextLoader.js';

const PLAN_INCLUDE = {
  pricing: true,
  features: {
    include: { feature: true }
  }
};

export const getPlans = async (req, res) => {
  try {
    const plans = await prisma.subscriptionPlan.findMany({
      include: PLAN_INCLUDE,
      orderBy: {
        displayOrder: 'asc',
      },
    });
    res.json(plans);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch plans' });
  }
};

export const createPlan = async (req, res) => {
  try {
    const { name, description, badge, isDefault, isPublic, isActive, displayOrder } = req.body;
    const plan = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.subscriptionPlan.updateMany({
          where: { isDefault: true },
          data: { isDefault: false }
        });
      }
      return tx.subscriptionPlan.create({
        data: { name, description, badge, isDefault, isPublic, isActive, displayOrder },
        include: PLAN_INCLUDE
      });
    });
    invalidateAllFeatureContexts();
    res.status(201).json(plan);
  } catch (error) {
    console.error(error);
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'A plan with this name already exists' });
    }
    res.status(500).json({ error: 'Failed to create plan' });
  }
};

export const updatePlan = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, badge, isDefault, isPublic, isActive, displayOrder } = req.body;
    const plan = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.subscriptionPlan.updateMany({
          where: { isDefault: true, id: { not: id } },
          data: { isDefault: false }
        });
      }
      return tx.subscriptionPlan.update({
        where: { id },
        data: { name, description, badge, isDefault, isPublic, isActive, displayOrder },
        include: PLAN_INCLUDE
      });
    });
    invalidateAllFeatureContexts();
    res.json(plan);
  } catch (error) {
    console.error(error);
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Plan not found' });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'A plan with this name already exists' });
    }
    res.status(500).json({ error: 'Failed to update plan' });
  }
};

export const deletePlan = async (req, res) => {
  try {
    const { id } = req.params;
    const subCount = await prisma.schoolSubscription.count({ where: { planId: id } });
    if (subCount > 0) {
      return res.status(409).json({
        error: 'Cannot delete a plan that has associated school subscriptions. Deactivate it instead.'
      });
    }
    await prisma.subscriptionPlan.delete({ where: { id } });
    invalidateAllFeatureContexts();
    res.json({ message: 'Plan deleted successfully' });
  } catch (error) {
    console.error(error);
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Plan not found' });
    }
    res.status(500).json({ error: 'Failed to delete plan' });
  }
};

export const addPricing = async (req, res) => {
  try {
    const { id } = req.params;
    const { interval, price, currency, isActive } = req.body;
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      return res.status(400).json({ error: 'Price must be a finite non-negative number' });
    }
    const plan = await prisma.subscriptionPlan.findUnique({ where: { id }, select: { id: true } });
    if (!plan) {
      return res.status(404).json({ error: 'Plan not found' });
    }
    const pricing = await prisma.planPricing.create({
      data: {
        planId: id,
        interval,
        price: numericPrice,
        currency: currency || 'INR',
        isActive
      }
    });
    res.status(201).json(pricing);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to add pricing' });
  }
};

export const updatePricing = async (req, res) => {
  try {
    const { id, pricingId } = req.params;
    const { interval, price, currency, isActive } = req.body;
    const existing = await prisma.planPricing.findFirst({
      where: { id: pricingId, planId: id },
      select: { id: true },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Pricing tier not found for this plan' });
    }
    const data = {};
    if (interval !== undefined) data.interval = interval;
    if (price !== undefined) {
      const numericPrice = Number(price);
      if (!Number.isFinite(numericPrice) || numericPrice < 0) {
        return res.status(400).json({ error: 'Price must be a finite non-negative number' });
      }
      data.price = numericPrice;
    }
    if (currency !== undefined) data.currency = currency;
    if (isActive !== undefined) data.isActive = isActive;

    const pricing = await prisma.planPricing.update({
      where: { id: pricingId },
      data
    });
    res.json(pricing);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update pricing' });
  }
};

export const deletePricing = async (req, res) => {
  try {
    const { id, pricingId } = req.params;
    const existing = await prisma.planPricing.findFirst({
      where: { id: pricingId, planId: id },
      select: { id: true },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Pricing tier not found for this plan' });
    }
    await prisma.planPricing.delete({ where: { id: pricingId } });
    res.json({ message: 'Pricing deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete pricing' });
  }
};
