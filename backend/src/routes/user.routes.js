import express from 'express';
const router = express.Router();
import rateLimit from 'express-rate-limit';
import {
  createUser,
  getUsers,
  getUser,
  updateUser,
  disableUser,
  enableUser,
  archiveUser,
  restoreUser,
  deleteUser,
  startSelfEmailChange,
  verifySelfOldEmailOtp,
  resendSelfEmailChangeOtp,
  verifySelfNewEmailOtp,
  sendSelfEmailVerification,
  triggerPasswordReset,
  triggerSelfPasswordReset,
} from '../controllers/userController.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware } from '../middlewares/schoolMiddleware.js';
import { validate } from '../validators/validate.js';
import {
  createUserSchema,
  updateUserSchema,
  startEmailChangeSchema,
  verifyEmailChangeOtpSchema,
  resendEmailChangeOtpSchema,
  triggerPasswordResetSchema,
} from '../validators/userSchemas.js';
import { paginatedSearchQuerySchema } from '../validators/paginationSchemas.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';
import { config } from '../config/env.js';
import prisma from '../utils/db.js';
import { uploadImage } from '../utils/cloudinary.js';

const emailOtpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.nodeEnv === 'test',
  message: { message: 'Too many OTP requests. Please try again after 15 minutes.' },
});

const emailOtpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.nodeEnv === 'test',
  message: { message: 'Too many OTP verification attempts. Please try again after 15 minutes.' },
});

const passwordResetTriggerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.nodeEnv === 'test',
  message: { message: 'Too many password reset requests. Please try again after 15 minutes.' },
});

const enforceUserQuota = (req, res, next) => {
  const role = req.body?.role;
  if (role === 'STUDENT' || role === 'TEACHER') {
    const feature = role === 'STUDENT' ? FEATURES.STUDENTS : FEATURES.TEACHERS;
    return requireFeature({
      feature,
      getUsage: (r) => prisma.user.count({
        where: { schoolId: r.user.schoolId, role, isArchived: false },
      }),
    })(req, res, next);
  }
  return next();
};

router.use(authMiddleware);
router.use(schoolValidityMiddleware);

// Self-service secure email change & verification + password reset (all authenticated roles)
router.post('/me/email/start', emailOtpRequestLimiter, validate({ body: startEmailChangeSchema }), startSelfEmailChange);
router.post('/me/email/verify-old-otp', emailOtpVerifyLimiter, validate({ body: verifyEmailChangeOtpSchema }), verifySelfOldEmailOtp);
router.post('/me/email/verify-new-otp', emailOtpVerifyLimiter, validate({ body: verifyEmailChangeOtpSchema }), verifySelfNewEmailOtp);
router.post('/me/email/resend-otp', emailOtpRequestLimiter, validate({ body: resendEmailChangeOtpSchema }), resendSelfEmailChangeOtp);
router.post('/me/email/send-verification', emailOtpRequestLimiter, validate({ body: triggerPasswordResetSchema }), sendSelfEmailVerification);
router.post('/me/password-reset', passwordResetTriggerLimiter, validate({ body: triggerPasswordResetSchema }), triggerSelfPasswordReset);

router.get('/', roleMiddleware(['ADMIN', 'ACCOUNTS', 'TEACHER', 'SUPER_ADMIN']), validate({ query: paginatedSearchQuerySchema }), getUsers);
router.get('/:userId', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), getUser);
router.post('/', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), validate({ body: createUserSchema }), enforceUserQuota, createUser);
// Note: updateUser uses multer for profilePic upload, so validation runs after multer parses multipart form
router.put('/:userId', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), uploadImage.single('profilePic'), validate({ body: updateUserSchema }), updateUser);

router.post('/:userId/reset-password', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), passwordResetTriggerLimiter, validate({ body: triggerPasswordResetSchema }), triggerPasswordReset);
router.patch('/:userId/disable', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), disableUser);
router.patch('/:userId/enable', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), enableUser);
router.patch('/:userId/archive', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), archiveUser);
router.patch('/:userId/restore', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), restoreUser);
router.delete('/:userId', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), deleteUser);

export default router;
