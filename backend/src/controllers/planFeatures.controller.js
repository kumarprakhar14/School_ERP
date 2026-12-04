import prisma from '../utils/db.js';
import { invalidateAllFeatureContexts } from '../services/featureContextLoader.js';

const parseOptionalLimit = (limitValue) => {
  if (limitValue === undefined || limitValue === null || limitValue === '') {
    return null;
  }
  const parsed = parseInt(limitValue, 10);
  if (Number.isNaN(parsed) || parsed < 0) {
    throw new Error('INVALID_LIMIT_VALUE');
  }
  return parsed;
};

export const getPlanFeatures = async (req, res) => {
  try {
    const { planId } = req.params;
    const planFeatures = await prisma.planFeature.findMany({
      where: { planId },
      include: {
        feature: true
      }
    });
    res.json(planFeatures);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch plan features' });
  }
};

export const createPlanFeature = async (req, res) => {
  try {
    const { planId, featureId, isEnabled, limitValue, limitUnit, metadata } = req.body;
    const parsedLimit = parseOptionalLimit(limitValue);

    const feature = await prisma.feature.findUnique({ where: { id: featureId } });
    if (!feature) {
      return res.status(404).json({ error: 'Feature not found' });
    }
    if (feature.isCore && isEnabled === false) {
      return res.status(400).json({ error: 'Core features cannot be disabled in a plan' });
    }

    const planFeature = await prisma.planFeature.create({
      data: {
        planId,
        featureId,
        isEnabled: isEnabled !== undefined ? isEnabled : true,
        limitValue: parsedLimit,
        limitUnit,
        metadata
      },
      include: { feature: true }
    });
    invalidateAllFeatureContexts();
    res.status(201).json(planFeature);
  } catch (error) {
    console.error(error);
    if (error.message === 'INVALID_LIMIT_VALUE') {
      return res.status(400).json({ error: 'limitValue must be a non-negative integer' });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Feature is already mapped to this plan' });
    }
    res.status(500).json({ error: 'Failed to map feature to plan' });
  }
};

export const updatePlanFeature = async (req, res) => {
  try {
    const { id } = req.params;
    const { isEnabled, limitValue, limitUnit, metadata } = req.body;
    const parsedLimit = parseOptionalLimit(limitValue);

    const existing = await prisma.planFeature.findUnique({
      where: { id },
      include: { feature: true }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Plan feature mapping not found' });
    }
    if (existing.feature.isCore && isEnabled === false) {
      return res.status(400).json({ error: 'Core features cannot be disabled' });
    }

    const planFeature = await prisma.planFeature.update({
      where: { id },
      data: { isEnabled, limitValue: parsedLimit, limitUnit, metadata },
      include: { feature: true }
    });
    invalidateAllFeatureContexts();
    res.json(planFeature);
  } catch (error) {
    console.error(error);
    if (error.message === 'INVALID_LIMIT_VALUE') {
      return res.status(400).json({ error: 'limitValue must be a non-negative integer' });
    }
    res.status(500).json({ error: 'Failed to update plan feature' });
  }
};

export const deletePlanFeature = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.planFeature.findUnique({
      where: { id },
      include: { feature: true }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Plan feature mapping not found' });
    }
    if (existing.feature.isCore) {
      return res.status(400).json({ error: 'Core features cannot be removed from a plan' });
    }

    await prisma.planFeature.delete({ where: { id } });
    invalidateAllFeatureContexts();
    res.json({ message: 'Plan feature mapping deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete plan feature mapping' });
  }
};
