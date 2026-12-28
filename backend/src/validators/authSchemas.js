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

const validateResetTokenQuerySchema = z.object({
  token: z.string(reqMsg('Reset token is required')).trim().min(1, 'Reset token is required'),
});

const confirmPasswordResetSchema = z.object({
  token: z.string(reqMsg('Reset token is required')).trim().min(1, 'Reset token is required'),
  password: z
    .string(reqMsg('New password is required'))
    .min(6, 'Password must be at least 6 characters')
    .max(128, 'Password must be at most 128 characters'),
});

const forgotPasswordSchema = z.object({
  erpId: z.string(reqMsg('ERP ID is required')).trim().min(1, 'ERP ID cannot be empty'),
  schoolId: z.union([
    z.string().uuid('Invalid school ID format'),
    z.literal(''),
  ]).optional().nullable(),
});

const emailTokenQuerySchema = z.object({
  token: z.string(reqMsg('Token is required')).trim().min(1, 'Token is required'),
});

const emailTokenBodySchema = z.object({
  token: z.string(reqMsg('Token is required')).trim().min(1, 'Token is required'),
});

export {
  loginSchema,
  refreshTokenSchema,
  validateResetTokenQuerySchema,
  confirmPasswordResetSchema,
  forgotPasswordSchema,
  emailTokenQuerySchema,
  emailTokenBodySchema,
};
