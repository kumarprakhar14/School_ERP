import prisma from '../utils/db.js';
import { invalidateAllFeatureContexts } from '../services/featureContextLoader.js';

// GET /api/subscriptions/global-flags
export const getGlobalFlags = async (req, res) => {
  try {
    const flags = await prisma.globalFeatureFlag.findMany({
      include: {
        feature: true,
        updatedBy: { select: { id: true, name: true, erpId: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(flags);
  } catch (error) {
    console.error('Failed to get global flags:', error);
    res.status(500).json({ error: 'Failed to retrieve global flags' });
  }
};

// POST /api/subscriptions/global-flags
export const createGlobalFlag = async (req, res) => {
  try {
    const { featureId, isEnabled, reason } = req.body;
    const adminId = req.user.userId || req.user.id;

    if (!featureId || typeof isEnabled !== 'boolean') {
      return res.status(400).json({ error: 'featureId and boolean isEnabled are required' });
    }

    const feature = await prisma.feature.findUnique({
      where: { id: featureId },
      select: { id: true, isCore: true, name: true },
    });
    if (!feature) {
      return res.status(404).json({ error: 'Feature not found' });
    }
    if (feature.isCore && isEnabled === false) {
      return res.status(400).json({ error: 'Core features cannot be disabled globally' });
    }

    const newFlag = await prisma.$transaction(async (tx) => {
      // Archive any currently active flag for this feature atomically
      await tx.globalFeatureFlag.updateMany({
        where: { featureId, isActive: true },
        data: { isActive: false }
      });

      return tx.globalFeatureFlag.create({
        data: {
          featureId,
          isEnabled,
          reason,
          updatedById: adminId,
          isActive: true
        },
        include: { feature: true }
      });
    });

    invalidateAllFeatureContexts();
    res.status(201).json(newFlag);
  } catch (error) {
    console.error('Failed to create global flag:', error);
    res.status(500).json({ error: 'Failed to create global flag' });
  }
};

// PUT /api/subscriptions/global-flags/:id/archive
export const archiveGlobalFlag = async (req, res) => {
  try {
    const { id } = req.params;
    const adminId = req.user.userId || req.user.id;

    const updated = await prisma.globalFeatureFlag.update({
      where: { id },
      data: {
        isActive: false,
        updatedById: adminId
      }
    });

    invalidateAllFeatureContexts();
    res.json(updated);
  } catch (error) {
    console.error('Failed to archive global flag:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Global flag not found' });
    }
    res.status(500).json({ error: 'Failed to archive global flag' });
  }
};
