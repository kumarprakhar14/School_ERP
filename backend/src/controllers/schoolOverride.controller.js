import prisma from '../utils/db.js';
import { invalidateFeatureContext } from '../services/featureContextLoader.js';

// GET /api/subscriptions/overrides/:schoolId
export const getSchoolOverrides = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const overrides = await prisma.schoolFeatureOverride.findMany({
      where: { schoolId },
      include: {
        feature: true,
        updatedBy: { select: { id: true, name: true, erpId: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(overrides);
  } catch (error) {
    console.error('Failed to get school overrides:', error);
    res.status(500).json({ error: 'Failed to retrieve school overrides' });
  }
};

// POST /api/subscriptions/overrides/:schoolId
export const createSchoolOverride = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const { featureId, isEnabled, limitValue, reason, expiresAt } = req.body;
    const adminId = req.user.userId || req.user.id;

    if (!featureId || typeof isEnabled !== 'boolean') {
      return res.status(400).json({ error: 'featureId and boolean isEnabled are required' });
    }

    let parsedLimit = null;
    if (limitValue !== undefined && limitValue !== null && limitValue !== '') {
      parsedLimit = parseInt(limitValue, 10);
      if (Number.isNaN(parsedLimit) || parsedLimit < 0) {
        return res.status(400).json({ error: 'limitValue must be a non-negative integer' });
      }
    }

    const feature = await prisma.feature.findUnique({ where: { id: featureId } });
    if (!feature) {
      return res.status(404).json({ error: 'Feature not found' });
    }
    if (feature.isCore && isEnabled === false) {
      return res.status(400).json({ error: 'Core features cannot be disabled via override' });
    }

    const newOverride = await prisma.$transaction(async (tx) => {
      // Archive any currently active override for this feature/school combination atomically
      await tx.schoolFeatureOverride.updateMany({
        where: { schoolId, featureId, isActive: true },
        data: { isActive: false }
      });

      return tx.schoolFeatureOverride.create({
        data: {
          schoolId,
          featureId,
          isEnabled,
          limitValue: parsedLimit,
          reason,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
          updatedById: adminId,
          isActive: true
        },
        include: { feature: true }
      });
    });

    invalidateFeatureContext(schoolId);
    res.status(201).json(newOverride);
  } catch (error) {
    console.error('Failed to create school override:', error);
    res.status(500).json({ error: 'Failed to create school override' });
  }
};

// PUT /api/subscriptions/overrides/:id/archive
export const archiveSchoolOverride = async (req, res) => {
  try {
    const { id } = req.params;
    const adminId = req.user.userId || req.user.id;

    const updated = await prisma.schoolFeatureOverride.update({
      where: { id },
      data: {
        isActive: false,
        updatedById: adminId
      }
    });

    invalidateFeatureContext(updated.schoolId);
    res.json(updated);
  } catch (error) {
    console.error('Failed to archive override:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Override not found' });
    }
    res.status(500).json({ error: 'Failed to archive override' });
  }
};
