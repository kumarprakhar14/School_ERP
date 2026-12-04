import prisma from '../utils/db.js';
import { invalidateAllFeatureContexts } from '../services/featureContextLoader.js';

export const getFeatures = async (req, res) => {
  try {
    const features = await prisma.feature.findMany({
      orderBy: [
        { category: 'asc' },
        { displayOrder: 'asc' }
      ]
    });
    res.json(features);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch features' });
  }
};

export const createFeature = async (req, res) => {
  try {
    const { key, name, category, description, icon, displayOrder, isCore, isActive } = req.body;
    const feature = await prisma.feature.create({
      data: { key, name, category, description, icon, displayOrder, isCore, isActive }
    });
    invalidateAllFeatureContexts();
    res.status(201).json(feature);
  } catch (error) {
    console.error(error);
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'A feature with this key already exists' });
    }
    res.status(500).json({ error: 'Failed to create feature' });
  }
};

export const updateFeature = async (req, res) => {
  try {
    const { id } = req.params;
    // Feature key is immutable once created to prevent breaking code-level bindings
    const { name, category, description, icon, displayOrder, isCore, isActive } = req.body;
    const feature = await prisma.feature.update({
      where: { id },
      data: { name, category, description, icon, displayOrder, isCore, isActive }
    });
    invalidateAllFeatureContexts();
    res.json(feature);
  } catch (error) {
    console.error(error);
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Feature not found' });
    }
    res.status(500).json({ error: 'Failed to update feature' });
  }
};

export const deleteFeature = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.feature.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Feature not found' });
    }
    if (existing.isCore) {
      return res.status(400).json({ error: 'Core features cannot be deleted' });
    }
    await prisma.feature.delete({ where: { id } });
    invalidateAllFeatureContexts();
    res.json({ message: 'Feature deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete feature' });
  }
};
