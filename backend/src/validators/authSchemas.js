import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const loginSchema = z.object({
  erpId: z.string(reqMsg('ERP ID is required')).min(1, 'ERP ID cannot be empty'),
  password: z.string(reqMsg('Password is required')).min(1, 'Password cannot be empty'),
  schoolId: z.union([
    z.string().uuid('Invalid school ID format'),
    z.literal(''),
  ]).optional().nullable(),
});

const refreshTokenSchema = z.object({
  refreshToken: z.string(reqMsg('Refresh token is required')).min(1, 'Refresh token is required'),
  token: z.string().optional().nullable(),
});

export { loginSchema, refreshTokenSchema };
