import express from 'express';
import { login, getMe, refreshToken, logout } from '../controllers/authController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { validate } from '../validators/validate.js';
import { loginSchema, refreshTokenSchema } from '../validators/authSchemas.js';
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

router.post('/login', loginLimiter, validate({ body: loginSchema }), login);
router.post('/refresh', refreshLimiter, validate({ body: refreshTokenSchema }), refreshToken);
router.post('/logout', logout);
router.get('/me', authMiddleware, getMe);

export default router;
