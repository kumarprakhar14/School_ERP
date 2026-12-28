import crypto from 'node:crypto';
import prisma from '../utils/db.js';
import { config } from '../config/env.js';
import { AppError, BadRequestError, NotFoundError } from '../errors/index.js';
import { sendEmailUpdateOtpEmail } from '../notifications/channels/emailAdapter.js';

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const MAX_OTP_ATTEMPTS = 5;

export function generateNumericOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashEmailOtp(userId, email, otp) {
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${userId}|${String(email).trim().toLowerCase()}|${String(otp).trim()}`)
    .digest('hex');
}

export function verifyOtpHash(expectedHash, providedHash) {
  const expectedBuf = Buffer.from(String(expectedHash), 'hex');
  const providedBuf = Buffer.from(String(providedHash), 'hex');
  if (expectedBuf.length === 0 || expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Request an email update OTP for the authenticated user.
 * Generates a 6-digit OTP, stores its HMAC hash with issuedAt and expiresAt,
 * invalidates any previous pending OTPs for the user, and sends the email.
 */
export async function requestEmailUpdateOtp({
  userId,
  newEmail,
  sendOtpEmailFn = sendEmailUpdateOtpEmail,
  now = new Date(),
}) {
  const normalizedEmail = String(newEmail || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw new BadRequestError('Email is required');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      schoolId: true,
      isActive: true,
      isArchived: true,
      school: {
        select: {
          name: true,
          settings: { select: { themeColor: true } },
        },
      },
    },
  });

  if (!user) {
    throw new NotFoundError('User');
  }

  if (user.email && user.email.trim().toLowerCase() === normalizedEmail) {
    throw new BadRequestError('New email must be different from your current email address');
  }

  const latestPending = await prisma.emailVerificationOtp.findFirst({
    where: { userId, verifiedAt: null },
    orderBy: { issuedAt: 'desc' },
  });

  if (latestPending && latestPending.expiresAt > now) {
    const elapsedMs = now.getTime() - latestPending.issuedAt.getTime();
    const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000;
    if (elapsedMs < cooldownMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
      const err = new AppError(
        `Please wait ${retryAfterSeconds} seconds before requesting another OTP`,
        429
      );
      err.retryAfterSeconds = retryAfterSeconds;
      throw err;
    }
  }

  const otp = generateNumericOtp();
  const issuedAt = new Date(now.getTime());
  const expiresAt = new Date(issuedAt.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);
  const otpHash = hashEmailOtp(userId, normalizedEmail, otp);

  const otpRecord = await prisma.$transaction(async (tx) => {
    await tx.emailVerificationOtp.deleteMany({
      where: { userId, verifiedAt: null },
    });

    return tx.emailVerificationOtp.create({
      data: {
        userId,
        email: normalizedEmail,
        otpHash,
        attempts: 0,
        issuedAt,
        expiresAt,
      },
    });
  });

  const sendResult = await sendOtpEmailFn({
    to: normalizedEmail,
    recipientName: user.name,
    otp,
    issuedAt,
    expiresAt,
    expiryMinutes: OTP_EXPIRY_MINUTES,
    schoolName: user.school?.name || 'SchoolChakra',
    brandColor: user.school?.settings?.themeColor || '#3b82f6',
    otpRecordId: otpRecord.id,
  });

  if (sendResult?.error) {
    await prisma.emailVerificationOtp.delete({ where: { id: otpRecord.id } }).catch(() => {});
    if (sendResult.error.code === 'RESEND_NOT_CONFIGURED') {
      throw new AppError(
        'Email delivery service is not configured. Please contact your administrator.',
        503
      );
    }
    throw new AppError('Failed to send verification OTP email. Please try again.', 502);
  }

  return {
    message: 'Verification OTP sent to your new email address',
    email: normalizedEmail,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    expiresInMinutes: OTP_EXPIRY_MINUTES,
    expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}

/**
 * Verify a pending email update OTP and atomically update User.email.
 */
export async function verifyEmailUpdateOtp({
  userId,
  otp,
  email,
  now = new Date(),
}) {
  const otpRecord = await prisma.emailVerificationOtp.findFirst({
    where: { userId, verifiedAt: null },
    orderBy: { issuedAt: 'desc' },
  });

  if (!otpRecord) {
    throw new BadRequestError('No pending email verification found. Please request a new OTP.');
  }

  if (email !== undefined && String(email).trim().toLowerCase() !== otpRecord.email) {
    throw new BadRequestError('Email does not match the pending verification request. Please request a new OTP.');
  }

  if (otpRecord.expiresAt <= now) {
    throw new BadRequestError('Verification OTP has expired. Please request a new OTP.');
  }

  if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
    throw new BadRequestError('Too many invalid OTP attempts. Please request a new OTP.');
  }

  const providedHash = hashEmailOtp(userId, otpRecord.email, otp);
  if (!verifyOtpHash(otpRecord.otpHash, providedHash)) {
    const updated = await prisma.emailVerificationOtp.update({
      where: { id: otpRecord.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - updated.attempts);
    if (remaining === 0) {
      throw new BadRequestError('Too many invalid OTP attempts. Please request a new OTP.');
    }
    throw new BadRequestError(`Invalid OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`);
  }

  const updatedUser = await prisma.$transaction(async (tx) => {
    const claimed = await tx.emailVerificationOtp.updateMany({
      where: { id: otpRecord.id, verifiedAt: null },
      data: { verifiedAt: now },
    });

    if (claimed.count !== 1) {
      throw new BadRequestError('OTP has already been used. Please request a new OTP.');
    }

    await tx.emailVerificationOtp.deleteMany({
      where: { userId, verifiedAt: null, id: { not: otpRecord.id } },
    });

    return tx.user.update({
      where: { id: userId },
      data: { email: otpRecord.email },
      select: {
        id: true,
        erpId: true,
        name: true,
        role: true,
        email: true,
        phoneNo: true,
        isPrimary: true,
      },
    });
  });

  return {
    message: 'Email address updated successfully',
    email: updatedUser.email,
    verifiedAt: now.toISOString(),
    user: updatedUser,
  };
}
