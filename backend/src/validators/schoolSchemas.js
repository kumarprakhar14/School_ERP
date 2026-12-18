import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const HEX_COLOR_RE = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;
const isSafeHttpUrl = (val) => {
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const themeColorSchema = z.string().trim().regex(HEX_COLOR_RE, 'Theme color must be a valid hex color (e.g. #3b82f6)').optional();
const logoUrlSchema = z.union([
  z.string().trim().refine(isSafeHttpUrl, 'Logo URL must be a valid http:// or https:// URL'),
  z.literal(''),
]).optional().nullable();

const createSchoolSchema = z.object({
  name: z.string(reqMsg('School name is required')).min(1, 'School name cannot be empty'),
  code: z.string(reqMsg('School code is required')).min(1, 'School code cannot be empty'),
  validUntil: z.string(reqMsg('Valid until date is required')),
  themeColor: themeColorSchema,
  description: z.string().optional(),
  adminName: z.string().optional(),
  adminEmail: z.string().email('Invalid email format').optional(),
  adminPassword: z.string().min(6, 'Admin password must be at least 6 characters').optional()
});

const updateSchoolSchema = z.object({
  name: z.string().min(1, 'School name cannot be empty').optional(),
  validUntil: z.string().optional(),
  themeColor: themeColorSchema,
  description: z.string().optional()
});

const updateSchoolSettingsSchema = z.object({
  themeColor: themeColorSchema,
  description: z.string().optional(),
  logoUrl: logoUrlSchema,
  merchantName: z.string().optional(),
  upiId: z.string().optional()
});

export { createSchoolSchema, updateSchoolSchema, updateSchoolSettingsSchema  };
