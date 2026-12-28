import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import prisma from '../utils/db.js';
import { config } from '../config/env.js';
import { AppError, BadRequestError, ForbiddenError, NotFoundError } from '../errors/index.js';
import { sendPasswordResetEmail } from '../notifications/channels/emailAdapter.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';

export const PASSWORD_RESET_EXPIRY_MINUTES = 30;
export const PASSWORD_RESET_COOLDOWN_SECONDS = 60;

export function generateResetToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashResetToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken).trim()).digest('hex');
}

export function maskEmail(email) {
  const trimmed = String(email || '').trim().toLowerCase();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return '';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  if (local.length <= 2) {
    return `${local[0] || '*'}***@${domain}`;
  }
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(4, local.length - 2))}@${domain}`;
}

function makeCodedError(ErrorClass, message, code, statusCode) {
  const err = statusCode !== undefined ? new ErrorClass(message, statusCode) : new ErrorClass(message);
  err.code = code;
  return err;
}

async function assertCanResetTargetUser(db, actorUser, targetUser) {
  if (actorUser.role !== 'SUPER_ADMIN' && targetUser.role === 'SUPER_ADMIN') {
    throw new ForbiddenError('Insufficient permissions');
  }

  const isSelf = targetUser.id === actorUser.userId;

  if (!isSelf && targetUser.role === 'ADMIN' && actorUser.role !== 'SUPER_ADMIN') {
    const actor = await db.user.findUnique({
      where: { id: actorUser.userId },
      select: { isPrimary: true },
    });
    if (!actor?.isPrimary) {
      throw makeCodedError(
        ForbiddenError,
        'Only the primary Admin can reset passwords for other Admin accounts',
        'PRIMARY_ADMIN_REQUIRED'
      );
    }
  }

  if (!isSelf && targetUser.role === 'SUPER_ADMIN' && targetUser.isPrimary) {
    const actor = await db.user.findUnique({
      where: { id: actorUser.userId },
      select: { isPrimary: true },
    });
    if (!actor?.isPrimary) {
      throw makeCodedError(
        ForbiddenError,
        'Only the primary Super Admin can reset the password for the primary Super Admin account',
        'PRIMARY_ADMIN_REQUIRED'
      );
    }
  }
}

function assertResetRecordUsable(record, now) {
  if (!record) {
    throw makeCodedError(
      BadRequestError,
      'This password reset link is invalid. Please request a new reset link from your administrator.',
      'TOKEN_INVALID'
    );
  }
  if (record.usedAt) {
    throw makeCodedError(
      BadRequestError,
      'This password reset link has already been used. Please request a new reset link from your administrator.',
      'TOKEN_USED'
    );
  }
  if (record.expiresAt <= now) {
    throw makeCodedError(
      BadRequestError,
      'This password reset link has expired. Please request a new reset link from your administrator.',
      'TOKEN_EXPIRED'
    );
  }
  if (record.user?.isArchived) {
    throw makeCodedError(
      BadRequestError,
      'This account has been archived. Please contact your school administrator.',
      'ACCOUNT_ARCHIVED'
    );
  }
  if (record.user?.school?.isArchived) {
    throw makeCodedError(
      BadRequestError,
      'This school account has been archived. Please contact your administrator.',
      'SCHOOL_ARCHIVED'
    );
  }
}

/**
 * Trigger a password reset email containing a single-use reset link for a target user.
 * Never accepts or sets a password directly.
 */
export async function requestUserPasswordReset({
  actorUser,
  targetUserId,
  sendResetEmailFn = sendPasswordResetEmail,
  now = new Date(),
}) {
  const targetUser = await prisma.user.findFirst({
    where: {
      id: targetUserId,
      ...(actorUser.role !== 'SUPER_ADMIN' && { schoolId: actorUser.schoolId }),
    },
    select: {
      id: true,
      name: true,
      erpId: true,
      email: true,
      role: true,
      schoolId: true,
      isPrimary: true,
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

  if (!targetUser) {
    throw new NotFoundError('User');
  }

  await assertCanResetTargetUser(prisma, actorUser, targetUser);

  if (targetUser.isArchived) {
    throw makeCodedError(
      BadRequestError,
      'Cannot reset password for an archived account. Restore the account first.',
      'ACCOUNT_ARCHIVED'
    );
  }

  const recipientEmail = targetUser.email ? String(targetUser.email).trim().toLowerCase() : '';
  if (!recipientEmail) {
    throw makeCodedError(
      BadRequestError,
      'This user does not have an email address set. Please update their email address first and then try resetting the password.',
      'EMAIL_NOT_SET'
    );
  }

  const latestPending = await prisma.passwordResetToken.findFirst({
    where: { userId: targetUser.id, usedAt: null },
    orderBy: { issuedAt: 'desc' },
  });

  if (latestPending && latestPending.expiresAt > now) {
    const elapsedMs = now.getTime() - latestPending.issuedAt.getTime();
    const cooldownMs = PASSWORD_RESET_COOLDOWN_SECONDS * 1000;
    if (elapsedMs < cooldownMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
      const err = new AppError(
        `A password reset link was recently sent. Please wait ${retryAfterSeconds} seconds before sending another.`,
        429
      );
      err.code = 'RESET_COOLDOWN';
      err.retryAfterSeconds = retryAfterSeconds;
      throw err;
    }
  }

  const actorProfile = await prisma.user.findUnique({
    where: { id: actorUser.userId },
    select: { name: true, role: true },
  });

  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const issuedAt = new Date(now.getTime());
  const expiresAt = new Date(issuedAt.getTime() + PASSWORD_RESET_EXPIRY_MINUTES * 60 * 1000);

  const tokenRecord = await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.deleteMany({
      where: { userId: targetUser.id, usedAt: null },
    });

    return tx.passwordResetToken.create({
      data: {
        userId: targetUser.id,
        tokenHash,
        requestedBy: actorUser.userId,
        issuedAt,
        expiresAt,
      },
    });
  });

  const resetUrl = `${config.frontendUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(rawToken)}`;

  const sendResult = await sendResetEmailFn({
    to: recipientEmail,
    recipientName: targetUser.name,
    schoolName: targetUser.school?.name || 'SchoolChakra',
    brandColor: targetUser.school?.settings?.themeColor || '#3b82f6',
    resetUrl,
    requestedByName: actorProfile?.name || 'Administrator',
    requestedByRole: actorProfile?.role || actorUser.role,
    issuedAt,
    expiresAt,
    expiryMinutes: PASSWORD_RESET_EXPIRY_MINUTES,
    resetTokenId: tokenRecord.id,
  });

  if (sendResult?.error) {
    await prisma.passwordResetToken.delete({ where: { id: tokenRecord.id } }).catch(() => {});
    if (sendResult.error.code === 'RESEND_NOT_CONFIGURED') {
      throw makeCodedError(
        AppError,
        'Email delivery service is not configured. Please contact your system administrator.',
        'EMAIL_SERVICE_UNAVAILABLE',
        503
      );
    }
    throw makeCodedError(
      AppError,
      'Failed to send password reset email. Please try again.',
      'EMAIL_SEND_FAILED',
      502
    );
  }

  return {
    message: 'Password reset link sent to the user\'s email address',
    email: maskEmail(recipientEmail),
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    expiresInMinutes: PASSWORD_RESET_EXPIRY_MINUTES,
    expiresInSeconds: PASSWORD_RESET_EXPIRY_MINUTES * 60,
    resendCooldownSeconds: PASSWORD_RESET_COOLDOWN_SECONDS,
  };
}

/**
 * Validate a password reset token immediately when the user opens the reset link.
 */
export async function validatePasswordResetToken({ token, now = new Date() }) {
  const cleaned = String(token || '').trim();
  if (!cleaned || cleaned.length < 10) {
    throw makeCodedError(
      BadRequestError,
      'This password reset link is invalid. Please request a new reset link from your administrator.',
      'TOKEN_INVALID'
    );
  }

  const tokenHash = hashResetToken(cleaned);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          erpId: true,
          email: true,
          isArchived: true,
          school: {
            select: {
              name: true,
              isArchived: true,
              settings: { select: { themeColor: true } },
            },
          },
        },
      },
    },
  });

  assertResetRecordUsable(record, now);

  return {
    valid: true,
    issuedAt: record.issuedAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    user: {
      name: record.user.name,
      erpId: record.user.erpId,
      emailMasked: maskEmail(record.user.email),
      schoolName: record.user.school?.name || 'SchoolChakra',
      themeColor: record.user.school?.settings?.themeColor || null,
    },
  };
}

/**
 * Atomically consume a valid reset token and set the user's new password.
 */
export async function confirmPasswordReset({ token, password, now = new Date() }) {
  const cleaned = String(token || '').trim();
  if (!cleaned || cleaned.length < 10) {
    throw makeCodedError(
      BadRequestError,
      'This password reset link is invalid. Please request a new reset link from your administrator.',
      'TOKEN_INVALID'
    );
  }

  const tokenHash = hashResetToken(cleaned);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          role: true,
          schoolId: true,
          isArchived: true,
          school: { select: { isArchived: true } },
        },
      },
    },
  });

  assertResetRecordUsable(record, now);

  const passwordHash = await bcrypt.hash(String(password), 10);

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      where: {
        id: record.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (claimed.count !== 1) {
      throw makeCodedError(
        BadRequestError,
        'This password reset link is no longer valid or has already been used.',
        'TOKEN_USED'
      );
    }

    await tx.passwordResetToken.deleteMany({
      where: { userId: record.user.id, usedAt: null, id: { not: record.id } },
    });

    await tx.user.update({
      where: { id: record.user.id },
      data: { passwordHash },
    });
  });

  const idempotencyKey = generateIdempotencyKey('PASSWORD_CHANGED', 'user', record.user.id, now.getTime());
  emitNotificationEvent({
    eventType: 'PASSWORD_CHANGED',
    gate: 'SERVICE_GATE',
    preferenceCategory: 'security',
    schoolId: record.user.schoolId,
    payload: {
      eventId: idempotencyKey,
      eventType: 'PASSWORD_CHANGED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'security',
      schoolId: record.user.schoolId,
      entity: { type: 'user', id: record.user.id },
      actor: { userId: record.user.id, role: record.user.role, schoolId: record.user.schoolId },
      metadata: {},
      occurredAt: now.toISOString(),
    },
    idempotencyKey,
  }).catch((err) => console.error('[Outbox] Failed to emit PASSWORD_CHANGED:', err.message));

  return {
    message: 'Your password has been reset successfully. You can now log in with your new password.',
  };
}
