import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

export const createFeatureSchema = z.object({
  key: z.string(reqMsg('Feature key is required'))
    .trim()
    .min(1, 'Feature key cannot be empty')
    .max(64, 'Feature key cannot exceed 64 characters')
    .regex(/^[a-z0-9_.-]+$/, 'Feature key must contain only lowercase letters, numbers, dots, hyphens, or underscores'),
  name: z.string(reqMsg('Feature name is required')).trim().min(1, 'Feature name cannot be empty').max(100),
  category: z.string(reqMsg('Category is required')).trim().min(1, 'Category cannot be empty').max(60),
  description: z.string().max(500).optional().nullable(),
  icon: z.string().max(60).optional().nullable(),
  displayOrder: z.coerce.number().int().min(0).optional().default(0),
  isCore: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

export const updateFeatureSchema = z.object({
  name: z.string().trim().min(1, 'Feature name cannot be empty').max(100).optional(),
  category: z.string().trim().min(1, 'Category cannot be empty').max(60).optional(),
  description: z.string().max(500).optional().nullable(),
  icon: z.string().max(60).optional().nullable(),
  displayOrder: z.coerce.number().int().min(0).optional(),
  isCore: z.boolean().optional(),
  isActive: z.boolean().optional(),
});
