import express from 'express';
import {
  login,
  getMe,
  refreshToken,
  logout,
  validateResetToken,
  resetPasswordWithToken,
  forgotPassword,
  validateEmailVerifyToken,
  confirmEmailVerifyToken,
  validateRevokeEmailToken,
  confirmRevokeEmailToken,
} from '../controllers/authController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { validate } from '../validators/validate.js';
import {
  loginSchema,
  refreshTokenSchema,
  validateResetTokenQuerySchema,
  confirmPasswordResetSchema,
  forgotPasswordSchema,
  emailTokenQuerySchema,
  emailTokenBodySchema,
} from '../validators/authSchemas.js';
import { config } from '../config/env.js';
import rateLimit from 'express-rate-limit';

const router = express.Router();

// Rate limit login — 10 attempts per 15 minutes per IP
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please try again after 15 minutes.' }
});

// Rate limit refresh — 30 attempts per 15 minutes per IP
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many refresh attempts. Please try again later.' }
});

const resetTokenValidateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.nodeEnv === 'test',
  message: { message: 'Too many reset link checks. Please try again later.' },
});

const resetPasswordSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.nodeEnv === 'test',
  message: { message: 'Too many password reset attempts. Please try again later.' },
});

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.nodeEnv === 'test',
  message: { message: 'Too many password reset requests. Please try again after 15 minutes.' },
});

router.post('/login', loginLimiter, validate({ body: loginSchema }), login);
router.post('/refresh', refreshLimiter, validate({ body: refreshTokenSchema }), refreshToken);
router.post('/logout', logout);
router.get('/me', authMiddleware, getMe);
router.post('/forgot-password', forgotPasswordLimiter, validate({ body: forgotPasswordSchema }), forgotPassword);
router.get('/reset-password/validate', resetTokenValidateLimiter, validate({ query: validateResetTokenQuerySchema }), validateResetToken);
router.post('/reset-password', resetPasswordSubmitLimiter, validate({ body: confirmPasswordResetSchema }), resetPasswordWithToken);
router.get('/verify-email/validate', resetTokenValidateLimiter, validate({ query: emailTokenQuerySchema }), validateEmailVerifyToken);
router.post('/verify-email', resetPasswordSubmitLimiter, validate({ body: emailTokenBodySchema }), confirmEmailVerifyToken);
router.get('/revoke-email-change/validate', resetTokenValidateLimiter, validate({ query: emailTokenQuerySchema }), validateRevokeEmailToken);
router.post('/revoke-email-change', resetPasswordSubmitLimiter, validate({ body: emailTokenBodySchema }), confirmRevokeEmailToken);

export default router;
