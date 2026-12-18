import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const BILLING_INTERVALS = ['MONTHLY', 'QUARTERLY', 'YEARLY', 'ONCE'];
const ORDER_PURPOSES = [
  'SUBSCRIPTION_PURCHASE',
  'SUBSCRIPTION_RENEWAL',
  'SUBSCRIPTION_UPGRADE',
  'SUBSCRIPTION_DOWNGRADE',
  'MANUAL_PAYMENT',
  'ADDON_PURCHASE',
];

const finiteNonNegativePrice = z.union([z.number(), z.string()])
  .transform((val) => Number(val))
  .refine((num) => Number.isFinite(num) && num >= 0 && num <= 100000000, {
    message: 'Price must be a finite non-negative number',
  });

const optionalNonNegativeLimit = z.union([
  z.null(),
  z.literal(''),
  z.union([z.number(), z.string()]).transform((val) => Number(val)),
]).optional().refine(
  (val) => val === undefined || val === null || val === '' || (Number.isInteger(val) && val >= 0),
  { message: 'limitValue must be a non-negative integer' }
);

export const createPlanSchema = z.object({
  name: z.string(reqMsg('Plan name is required')).trim().min(1, 'Plan name cannot be empty').max(100),
  description: z.string().max(1000).optional().nullable(),
  badge: z.string().max(50).optional().nullable(),
  isDefault: z.boolean().optional().default(false),
  isPublic: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true),
  displayOrder: z.coerce.number().int().min(0).optional().default(0),
});

export const updatePlanSchema = z.object({
  name: z.string().trim().min(1, 'Plan name cannot be empty').max(100).optional(),
  description: z.string().max(1000).optional().nullable(),
  badge: z.string().max(50).optional().nullable(),
  isDefault: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  isActive: z.boolean().optional(),
  displayOrder: z.coerce.number().int().min(0).optional(),
});

export const addPricingSchema = z.object({
  interval: z.enum(BILLING_INTERVALS, reqMsg('Billing interval is required', 'Invalid billing interval')),
  price: finiteNonNegativePrice,
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code').optional().default('INR'),
  isActive: z.boolean().optional().default(true),
});

export const updatePricingSchema = z.object({
  interval: z.enum(BILLING_INTERVALS).optional(),
  price: finiteNonNegativePrice.optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code').optional(),
  isActive: z.boolean().optional(),
});

export const createPlanFeatureSchema = z.object({
  planId: z.string(reqMsg('planId is required')).uuid('Invalid planId format'),
  featureId: z.string(reqMsg('featureId is required')).uuid('Invalid featureId format'),
  isEnabled: z.boolean().optional().default(true),
  limitValue: optionalNonNegativeLimit,
  limitUnit: z.string().trim().max(40).optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const updatePlanFeatureSchema = z.object({
  isEnabled: z.boolean().optional(),
  limitValue: optionalNonNegativeLimit,
  limitUnit: z.string().trim().max(40).optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const createSchoolOverrideSchema = z.object({
  featureId: z.string(reqMsg('featureId is required')).uuid('Invalid featureId format'),
  isEnabled: z.boolean(reqMsg('isEnabled is required', 'isEnabled must be a boolean')),
  limitValue: optionalNonNegativeLimit,
  reason: z.string().trim().max(500).optional().nullable(),
  expiresAt: z.union([
    z.null(),
    z.literal(''),
    z.string().refine((v) => !isNaN(new Date(v).getTime()), 'Invalid expiresAt date'),
  ]).optional(),
});

export const createBillingOrderSchema = z.object({
  schoolId: z.string().uuid('Invalid schoolId format').optional().nullable(),
  planPricingId: z.string(reqMsg('planPricingId is required')).uuid('Invalid planPricingId format'),
  purpose: z.enum(ORDER_PURPOSES).optional(),
});

export const simulatePaymentSchema = z.object({
  result: z.enum(['SUCCESS', 'FAILED']).optional().default('SUCCESS'),
});
