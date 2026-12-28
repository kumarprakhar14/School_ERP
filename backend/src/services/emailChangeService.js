import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import prisma from '../utils/db.js';
import { config } from '../config/env.js';
import { AppError, BadRequestError, ConflictError, NotFoundError, UnauthorizedError } from '../errors/index.js';
import {
  sendEmailChangeOtpEmail,
  sendEmailChangeConfirmedEmail,
  sendEmailVerificationLinkEmail,
} from '../notifications/channels/emailAdapter.js';
import { maskEmail } from './passwordResetService.js';

export const EMAIL_OTP_EXPIRY_MINUTES = 10;
export const EMAIL_OTP_COOLDOWN_SECONDS = 60;
export const EMAIL_MAX_OTP_ATTEMPTS = 5;
export const EMAIL_REVOKE_EXPIRY_HOURS = 24;
export const EMAIL_VERIFY_EXPIRY_HOURS = 24;

function makeCodedError(ErrorClass, message, code, statusCode) {
  const err = statusCode !== undefined ? new ErrorClass(message, statusCode) : new ErrorClass(message);
  err.code = code;
  return err;
}

export function generateNumericOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function generateOpaqueToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashOpaqueToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken).trim()).digest('hex');
}

export function hashEmailChangeOtp(userId, email, stage, otp) {
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${userId}|${String(email).trim().toLowerCase()}|${stage}|${String(otp).trim()}`)
    .digest('hex');
}

export function verifyHexHashEqual(expectedHex, providedHex) {
  const a = Buffer.from(String(expectedHex || ''), 'hex');
  const b = Buffer.from(String(providedHex || ''), 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function assertEmailNotTakenByOtherUser(db, userId, normalizedEmail) {
  const existing = await db.user.findFirst({
    where: {
      id: { not: userId },
      email: { equals: normalizedEmail, mode: 'insensitive' },
    },
    select: { id: true },
  });
  if (existing) {
    throw makeCodedError(
      ConflictError,
      'This email address is already associated with another account.',
      'EMAIL_TAKEN'
    );
  }
}

function assertCooldownElapsed(lastIssuedAt, expiresAt, now) {
  if (!lastIssuedAt || (expiresAt && expiresAt <= now)) return;
  const elapsedMs = now.getTime() - lastIssuedAt.getTime();
  const cooldownMs = EMAIL_OTP_COOLDOWN_SECONDS * 1000;
  if (elapsedMs < cooldownMs) {
    const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
    const err = new AppError(
      `Please wait ${retryAfterSeconds} seconds before requesting another OTP`,
      429
    );
    err.code = 'OTP_COOLDOWN';
    err.retryAfterSeconds = retryAfterSeconds;
    throw err;
  }
}

function mapSendError(sendResult) {
  if (sendResult?.error?.code === 'RESEND_NOT_CONFIGURED') {
    return makeCodedError(
      AppError,
      'Email delivery service is not configured. Please contact your administrator.',
      'EMAIL_SERVICE_UNAVAILABLE',
      503
    );
  }
  return makeCodedError(
    AppError,
    'Failed to send email. Please try again.',
    'EMAIL_SEND_FAILED',
    502
  );
}

/**
 * Step 1: Authenticate with currentPassword, check email availability (no PII),
 * and send OTP to old email (if present) or directly to new email (if none exists).
 */
export async function startEmailChange({
  userId,
  currentPassword,
  newEmail,
  sendOtpEmailFn = sendEmailChangeOtpEmail,
  now = new Date(),
}) {
  const normalizedNewEmail = String(newEmail || '').trim().toLowerCase();
  if (!normalizedNewEmail) {
    throw new BadRequestError('New email address is required');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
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

  const passwordValid = await bcrypt.compare(String(currentPassword || ''), user.passwordHash);
  if (!passwordValid) {
    throw makeCodedError(
      UnauthorizedError,
      'Incorrect current password. Please try again.',
      'INVALID_PASSWORD'
    );
  }

  const oldEmail = user.email ? String(user.email).trim().toLowerCase() : null;
  if (oldEmail && oldEmail === normalizedNewEmail) {
    throw makeCodedError(
      BadRequestError,
      'New email must be different from your current email address',
      'SAME_EMAIL'
    );
  }

  // Zero-PII uniqueness check for normal self-service email updates
  await assertEmailNotTakenByOtherUser(prisma, userId, normalizedNewEmail);

  const latestActive = await prisma.emailChangeRequest.findFirst({
    where: {
      userId,
      stage: { in: ['PENDING_OLD_OTP', 'PENDING_NEW_OTP'] },
    },
    orderBy: { updatedAt: 'desc' },
  });

  if (latestActive) {
    const activeIssuedAt =
      latestActive.stage === 'PENDING_OLD_OTP'
        ? latestActive.oldOtpIssuedAt
        : latestActive.newOtpIssuedAt;
    const activeExpiresAt =
      latestActive.stage === 'PENDING_OLD_OTP'
        ? latestActive.oldOtpExpiresAt
        : latestActive.newOtpExpiresAt;
    assertCooldownElapsed(activeIssuedAt, activeExpiresAt, now);
  }

  const otp = generateNumericOtp();
  const issuedAt = new Date(now.getTime());
  const expiresAt = new Date(issuedAt.getTime() + EMAIL_OTP_EXPIRY_MINUTES * 60 * 1000);
  const needsOldVerification = Boolean(oldEmail);
  const stage = needsOldVerification ? 'PENDING_OLD_OTP' : 'PENDING_NEW_OTP';
  const otpTarget = needsOldVerification ? 'old' : 'new';
  const otpRecipient = needsOldVerification ? oldEmail : normalizedNewEmail;
  const otpHash = hashEmailChangeOtp(userId, otpRecipient, otpTarget, otp);

  const request = await prisma.$transaction(async (tx) => {
    await tx.emailChangeRequest.updateMany({
      where: {
        userId,
        stage: { in: ['PENDING_OLD_OTP', 'PENDING_NEW_OTP'] },
      },
      data: { stage: 'CANCELLED' },
    });

    return tx.emailChangeRequest.create({
      data: {
        userId,
        oldEmail,
        newEmail: normalizedNewEmail,
        stage,
        ...(needsOldVerification
          ? {
              oldOtpHash: otpHash,
              oldOtpAttempts: 0,
              oldOtpIssuedAt: issuedAt,
              oldOtpExpiresAt: expiresAt,
            }
          : {
              newOtpHash: otpHash,
              newOtpAttempts: 0,
              newOtpIssuedAt: issuedAt,
              newOtpExpiresAt: expiresAt,
            }),
      },
    });
  });

  const sendResult = await sendOtpEmailFn({
    to: otpRecipient,
    recipientName: user.name,
    schoolName: user.school?.name || 'SchoolChakra',
    brandColor: user.school?.settings?.themeColor || '#3b82f6',
    target: otpTarget,
    newEmail: normalizedNewEmail,
    otp,
    issuedAt,
    expiresAt,
    expiryMinutes: EMAIL_OTP_EXPIRY_MINUTES,
    idempotencySuffix: `${request.id}_${otpTarget}_${issuedAt.getTime()}`,
  });

  if (sendResult?.error) {
    await prisma.emailChangeRequest.delete({ where: { id: request.id } }).catch(() => {});
    throw mapSendError(sendResult);
  }

  return {
    message: needsOldVerification
      ? 'Verification OTP sent to your current (old) email address'
      : 'Verification OTP sent to your new email address',
    requestId: request.id,
    stage,
    otpTarget,
    oldEmailMasked: oldEmail ? maskEmail(oldEmail) : null,
    newEmail: normalizedNewEmail,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    expiresInMinutes: EMAIL_OTP_EXPIRY_MINUTES,
    expiresInSeconds: EMAIL_OTP_EXPIRY_MINUTES * 60,
    resendCooldownSeconds: EMAIL_OTP_COOLDOWN_SECONDS,
  };
}

/**
 * Step 2 (only when old email exists): Verify old email OTP, then send OTP to new email.
 */
export async function verifyOldEmailOtp({
  userId,
  requestId,
  otp,
  sendOtpEmailFn = sendEmailChangeOtpEmail,
  now = new Date(),
}) {
  const request = await prisma.emailChangeRequest.findFirst({
    where: { id: requestId, userId },
    include: {
      user: {
        select: {
          name: true,
          school: {
            select: {
              name: true,
              settings: { select: { themeColor: true } },
            },
          },
        },
      },
    },
  });

  if (!request || request.stage !== 'PENDING_OLD_OTP' || !request.oldEmail) {
    throw makeCodedError(
      BadRequestError,
      'No pending current-email verification request found. Please start again.',
      'REQUEST_INVALID'
    );
  }

  if (!request.oldOtpExpiresAt || request.oldOtpExpiresAt <= now) {
    throw makeCodedError(
      BadRequestError,
      'Verification OTP has expired. Please request a new OTP.',
      'OTP_EXPIRED'
    );
  }

  if (request.oldOtpAttempts >= EMAIL_MAX_OTP_ATTEMPTS) {
    throw makeCodedError(
      BadRequestError,
      'Too many invalid OTP attempts. Please start a new email change request.',
      'OTP_MAX_ATTEMPTS'
    );
  }

  const providedHash = hashEmailChangeOtp(userId, request.oldEmail, 'old', otp);
  if (!verifyHexHashEqual(request.oldOtpHash, providedHash)) {
    const updated = await prisma.emailChangeRequest.update({
      where: { id: request.id },
      data: { oldOtpAttempts: { increment: 1 } },
      select: { oldOtpAttempts: true },
    });
    const remaining = Math.max(0, EMAIL_MAX_OTP_ATTEMPTS - updated.oldOtpAttempts);
    if (remaining === 0) {
      throw makeCodedError(
        BadRequestError,
        'Too many invalid OTP attempts. Please start a new email change request.',
        'OTP_MAX_ATTEMPTS'
      );
    }
    throw makeCodedError(
      BadRequestError,
      `Invalid OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      'OTP_INVALID'
    );
  }

  // Re-check uniqueness before sending OTP to the new email
  await assertEmailNotTakenByOtherUser(prisma, userId, request.newEmail);

  const newOtp = generateNumericOtp();
  const issuedAt = new Date(now.getTime());
  const expiresAt = new Date(issuedAt.getTime() + EMAIL_OTP_EXPIRY_MINUTES * 60 * 1000);
  const newOtpHash = hashEmailChangeOtp(userId, request.newEmail, 'new', newOtp);

  await prisma.emailChangeRequest.update({
    where: { id: request.id },
    data: {
      oldOtpVerifiedAt: now,
      stage: 'PENDING_NEW_OTP',
      newOtpHash,
      newOtpAttempts: 0,
      newOtpIssuedAt: issuedAt,
      newOtpExpiresAt: expiresAt,
    },
  });

  const sendResult = await sendOtpEmailFn({
    to: request.newEmail,
    recipientName: request.user?.name || 'User',
    schoolName: request.user?.school?.name || 'SchoolChakra',
    brandColor: request.user?.school?.settings?.themeColor || '#3b82f6',
    target: 'new',
    newEmail: request.newEmail,
    otp: newOtp,
    issuedAt,
    expiresAt,
    expiryMinutes: EMAIL_OTP_EXPIRY_MINUTES,
    idempotencySuffix: `${request.id}_new_${issuedAt.getTime()}`,
  });

  if (sendResult?.error) {
    // Clear issuedAt so the user can retry resend immediately without waiting for cooldown
    await prisma.emailChangeRequest
      .update({ where: { id: request.id }, data: { newOtpIssuedAt: null } })
      .catch(() => {});
    throw mapSendError(sendResult);
  }

  return {
    message: 'Current email verified. Verification OTP sent to your new email address',
    requestId: request.id,
    stage: 'PENDING_NEW_OTP',
    otpTarget: 'new',
    oldEmailMasked: maskEmail(request.oldEmail),
    newEmail: request.newEmail,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    expiresInMinutes: EMAIL_OTP_EXPIRY_MINUTES,
    expiresInSeconds: EMAIL_OTP_EXPIRY_MINUTES * 60,
    resendCooldownSeconds: EMAIL_OTP_COOLDOWN_SECONDS,
  };
}

/**
 * Resend OTP for the active stage of an EmailChangeRequest (respecting cooldown).
 */
export async function resendEmailChangeOtp({
  userId,
  requestId,
  sendOtpEmailFn = sendEmailChangeOtpEmail,
  now = new Date(),
}) {
  const request = await prisma.emailChangeRequest.findFirst({
    where: { id: requestId, userId },
    include: {
      user: {
        select: {
          name: true,
          school: {
            select: {
              name: true,
              settings: { select: { themeColor: true } },
            },
          },
        },
      },
    },
  });

  if (!request || !['PENDING_OLD_OTP', 'PENDING_NEW_OTP'].includes(request.stage)) {
    throw makeCodedError(
      BadRequestError,
      'No pending email change request found. Please start again.',
      'REQUEST_INVALID'
    );
  }

  const isOld = request.stage === 'PENDING_OLD_OTP';
  assertCooldownElapsed(
    isOld ? request.oldOtpIssuedAt : request.newOtpIssuedAt,
    isOld ? request.oldOtpExpiresAt : request.newOtpExpiresAt,
    now
  );

  const recipient = isOld ? request.oldEmail : request.newEmail;
  if (!recipient) {
    throw makeCodedError(BadRequestError, 'Invalid email change request state.', 'REQUEST_INVALID');
  }

  const otpTarget = isOld ? 'old' : 'new';
  const otp = generateNumericOtp();
  const issuedAt = new Date(now.getTime());
  const expiresAt = new Date(issuedAt.getTime() + EMAIL_OTP_EXPIRY_MINUTES * 60 * 1000);
  const otpHash = hashEmailChangeOtp(userId, recipient, otpTarget, otp);

  await prisma.emailChangeRequest.update({
    where: { id: request.id },
    data: isOld
      ? { oldOtpHash: otpHash, oldOtpAttempts: 0, oldOtpIssuedAt: issuedAt, oldOtpExpiresAt: expiresAt }
      : { newOtpHash: otpHash, newOtpAttempts: 0, newOtpIssuedAt: issuedAt, newOtpExpiresAt: expiresAt },
  });

  const sendResult = await sendOtpEmailFn({
    to: recipient,
    recipientName: request.user?.name || 'User',
    schoolName: request.user?.school?.name || 'SchoolChakra',
    brandColor: request.user?.school?.settings?.themeColor || '#3b82f6',
    target: otpTarget,
    newEmail: request.newEmail,
    otp,
    issuedAt,
    expiresAt,
    expiryMinutes: EMAIL_OTP_EXPIRY_MINUTES,
    idempotencySuffix: `${request.id}_${otpTarget}_${issuedAt.getTime()}`,
  });

  if (sendResult?.error) {
    await prisma.emailChangeRequest
      .update({
        where: { id: request.id },
        data: isOld ? { oldOtpIssuedAt: null } : { newOtpIssuedAt: null },
      })
      .catch(() => {});
    throw mapSendError(sendResult);
  }

  return {
    message: isOld
      ? 'Verification OTP resent to your current (old) email address'
      : 'Verification OTP resent to your new email address',
    requestId: request.id,
    stage: request.stage,
    otpTarget,
    oldEmailMasked: request.oldEmail ? maskEmail(request.oldEmail) : null,
    newEmail: request.newEmail,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    expiresInMinutes: EMAIL_OTP_EXPIRY_MINUTES,
    expiresInSeconds: EMAIL_OTP_EXPIRY_MINUTES * 60,
    resendCooldownSeconds: EMAIL_OTP_COOLDOWN_SECONDS,
  };
}

/**
 * Step 3: Verify new email OTP, atomically update User.email + emailVerifiedAt,
 * send confirmation to both emails, and send a 24-hour revoke link to the old email.
 */
export async function verifyNewEmailOtp({
  userId,
  requestId,
  otp,
  sendConfirmedEmailFn = sendEmailChangeConfirmedEmail,
  now = new Date(),
}) {
  const request = await prisma.emailChangeRequest.findFirst({
    where: { id: requestId, userId },
    include: {
      user: {
        select: {
          name: true,
          school: {
            select: {
              name: true,
              settings: { select: { themeColor: true } },
            },
          },
        },
      },
    },
  });

  if (!request || request.stage !== 'PENDING_NEW_OTP') {
    throw makeCodedError(
      BadRequestError,
      'No pending new-email verification request found. Please start again.',
      'REQUEST_INVALID'
    );
  }

  if (request.oldEmail && !request.oldOtpVerifiedAt) {
    throw makeCodedError(
      BadRequestError,
      'Your current email address must be verified first.',
      'OLD_EMAIL_UNVERIFIED'
    );
  }

  if (!request.newOtpExpiresAt || request.newOtpExpiresAt <= now) {
    throw makeCodedError(
      BadRequestError,
      'Verification OTP has expired. Please request a new OTP.',
      'OTP_EXPIRED'
    );
  }

  if (request.newOtpAttempts >= EMAIL_MAX_OTP_ATTEMPTS) {
    throw makeCodedError(
      BadRequestError,
      'Too many invalid OTP attempts. Please start a new email change request.',
      'OTP_MAX_ATTEMPTS'
    );
  }

  const providedHash = hashEmailChangeOtp(userId, request.newEmail, 'new', otp);
  if (!verifyHexHashEqual(request.newOtpHash, providedHash)) {
    const updated = await prisma.emailChangeRequest.update({
      where: { id: request.id },
      data: { newOtpAttempts: { increment: 1 } },
      select: { newOtpAttempts: true },
    });
    const remaining = Math.max(0, EMAIL_MAX_OTP_ATTEMPTS - updated.newOtpAttempts);
    if (remaining === 0) {
      throw makeCodedError(
        BadRequestError,
        'Too many invalid OTP attempts. Please start a new email change request.',
        'OTP_MAX_ATTEMPTS'
      );
    }
    throw makeCodedError(
      BadRequestError,
      `Invalid OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      'OTP_INVALID'
    );
  }

  const rawRevokeToken = request.oldEmail ? generateOpaqueToken() : null;
  const revokeExpiresAt = request.oldEmail
    ? new Date(now.getTime() + EMAIL_REVOKE_EXPIRY_HOURS * 60 * 60 * 1000)
    : null;

  const updatedUser = await prisma.$transaction(async (tx) => {
    await assertEmailNotTakenByOtherUser(tx, userId, request.newEmail);

    const claimed = await tx.emailChangeRequest.updateMany({
      where: {
        id: request.id,
        userId,
        stage: 'PENDING_NEW_OTP',
        newOtpVerifiedAt: null,
      },
      data: {
        stage: 'COMPLETED',
        newOtpVerifiedAt: now,
        completedAt: now,
      },
    });

    if (claimed.count !== 1) {
      throw makeCodedError(
        BadRequestError,
        'This email change request has already been completed or cancelled.',
        'REQUEST_INVALID'
      );
    }

    await tx.emailVerificationToken.deleteMany({
      where: { userId, verifiedAt: null },
    });

    if (request.oldEmail && rawRevokeToken && revokeExpiresAt) {
      await tx.emailChangeRevokeToken.create({
        data: {
          userId,
          tokenHash: hashOpaqueToken(rawRevokeToken),
          previousEmail: request.oldEmail,
          newEmail: request.newEmail,
          issuedAt: now,
          expiresAt: revokeExpiresAt,
        },
      });
    }

    return tx.user.update({
      where: { id: userId },
      data: {
        email: request.newEmail,
        emailVerifiedAt: now,
      },
      select: {
        id: true,
        erpId: true,
        name: true,
        role: true,
        email: true,
        emailVerifiedAt: true,
        phoneNo: true,
        isPrimary: true,
      },
    });
  });

  const schoolName = request.user?.school?.name || 'SchoolChakra';
  const brandColor = request.user?.school?.settings?.themeColor || '#3b82f6';
  const revokeUrl = rawRevokeToken
    ? `${config.frontendUrl.replace(/\/+$/, '')}/revoke-email-change?token=${encodeURIComponent(rawRevokeToken)}`
    : null;

  // Send confirmation to new email (non-blocking if SMTP transiently fails)
  await sendConfirmedEmailFn({
    to: request.newEmail,
    recipientName: updatedUser.name,
    schoolName,
    brandColor,
    recipientKind: 'new',
    oldEmail: request.oldEmail,
    newEmail: request.newEmail,
    changedAt: now,
    idempotencySuffix: `${request.id}_new_confirm`,
  }).catch((err) => console.error('[EmailChange] Failed to send new email confirmation:', err.message));

  // Send confirmation + 24-hour revoke link to old email if one existed
  if (request.oldEmail && revokeUrl) {
    await sendConfirmedEmailFn({
      to: request.oldEmail,
      recipientName: updatedUser.name,
      schoolName,
      brandColor,
      recipientKind: 'old',
      oldEmail: request.oldEmail,
      newEmail: request.newEmail,
      changedAt: now,
      revokeUrl,
      revokeExpiresAt,
      idempotencySuffix: `${request.id}_old_revoke`,
    }).catch((err) => console.error('[EmailChange] Failed to send old email revoke alert:', err.message));
  }

  return {
    message: request.oldEmail
      ? 'Email updated and verified. Confirmation emails sent to both addresses, including a 24-hour revoke link sent to your previous email.'
      : 'Email updated and verified. A confirmation email has been sent to your new address.',
    email: updatedUser.email,
    emailVerifiedAt: updatedUser.emailVerifiedAt?.toISOString() || now.toISOString(),
    revokeLinkSent: Boolean(request.oldEmail),
    user: updatedUser,
  };
}

function assertRevokeRecordUsable(record, now) {
  if (!record) {
    throw makeCodedError(
      BadRequestError,
      'This revoke link is invalid.',
      'TOKEN_INVALID'
    );
  }
  if (record.revokedAt) {
    throw makeCodedError(
      BadRequestError,
      'This email change has already been revoked.',
      'TOKEN_USED'
    );
  }
  if (record.expiresAt <= now) {
    throw makeCodedError(
      BadRequestError,
      'This 24-hour revoke link has expired. Please contact your school administrator for assistance.',
      'TOKEN_EXPIRED'
    );
  }
}

/**
 * Immediately validate a 24-hour revoke link when the user clicks it.
 */
export async function validateEmailChangeRevokeToken({ token, now = new Date() }) {
  const cleaned = String(token || '').trim();
  if (!cleaned || cleaned.length < 10) {
    throw makeCodedError(BadRequestError, 'This revoke link is invalid.', 'TOKEN_INVALID');
  }

  const record = await prisma.emailChangeRevokeToken.findUnique({
    where: { tokenHash: hashOpaqueToken(cleaned) },
    include: {
      user: {
        select: {
          name: true,
          erpId: true,
          school: { select: { name: true } },
        },
      },
    },
  });

  assertRevokeRecordUsable(record, now);

  return {
    valid: true,
    issuedAt: record.issuedAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    previousEmailMasked: maskEmail(record.previousEmail),
    newEmailMasked: maskEmail(record.newEmail),
    user: {
      name: record.user.name,
      erpId: record.user.erpId,
      schoolName: record.user.school?.name || 'SchoolChakra',
    },
  };
}

/**
 * Atomically revert User.email back to previousEmail using a valid 24-hour revoke token.
 */
export async function confirmEmailChangeRevoke({ token, now = new Date() }) {
  const cleaned = String(token || '').trim();
  if (!cleaned || cleaned.length < 10) {
    throw makeCodedError(BadRequestError, 'This revoke link is invalid.', 'TOKEN_INVALID');
  }

  const record = await prisma.emailChangeRevokeToken.findUnique({
    where: { tokenHash: hashOpaqueToken(cleaned) },
  });

  assertRevokeRecordUsable(record, now);

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.emailChangeRevokeToken.updateMany({
      where: {
        id: record.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });

    if (claimed.count !== 1) {
      throw makeCodedError(
        BadRequestError,
        'This revoke link has already been used or has expired.',
        'TOKEN_USED'
      );
    }

    await tx.emailChangeRequest.updateMany({
      where: {
        userId: record.userId,
        stage: { in: ['PENDING_OLD_OTP', 'PENDING_NEW_OTP'] },
      },
      data: { stage: 'CANCELLED' },
    });

    await tx.emailVerificationToken.deleteMany({
      where: { userId: record.userId, verifiedAt: null },
    });

    await tx.user.update({
      where: { id: record.userId },
      data: {
        email: record.previousEmail,
        emailVerifiedAt: now,
      },
    });
  });

  return {
    message: 'Your email address has been reverted to your previous email. Please change your password immediately to secure your account.',
    emailMasked: maskEmail(record.previousEmail),
  };
}

/**
 * Issue a 24-hour verification/confirmation link for an unverified email
 * (called after admin sets/updates email, or when a user requests a resend).
 */
export async function issueEmailVerificationLink({
  userId,
  email,
  updatedByAdmin = true,
  enforceCooldown = false,
  sendVerificationEmailFn = sendEmailVerificationLinkEmail,
  now = new Date(),
}) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw makeCodedError(BadRequestError, 'No email address is set for this account.', 'EMAIL_NOT_SET');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerifiedAt: true,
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

  if (enforceCooldown) {
    if (user.emailVerifiedAt) {
      throw makeCodedError(BadRequestError, 'Your email address is already verified.', 'ALREADY_VERIFIED');
    }
    const latest = await prisma.emailVerificationToken.findFirst({
      where: { userId, verifiedAt: null },
      orderBy: { issuedAt: 'desc' },
    });
    if (latest) {
      assertCooldownElapsed(latest.issuedAt, latest.expiresAt, now);
    }
  }

  const rawToken = generateOpaqueToken();
  const issuedAt = new Date(now.getTime());
  const expiresAt = new Date(issuedAt.getTime() + EMAIL_VERIFY_EXPIRY_HOURS * 60 * 60 * 1000);

  const tokenRecord = await prisma.$transaction(async (tx) => {
    await tx.emailVerificationToken.deleteMany({
      where: { userId, verifiedAt: null },
    });
    return tx.emailVerificationToken.create({
      data: {
        userId,
        email: normalizedEmail,
        tokenHash: hashOpaqueToken(rawToken),
        issuedAt,
        expiresAt,
      },
    });
  });

  const verifyUrl = `${config.frontendUrl.replace(/\/+$/, '')}/verify-email?token=${encodeURIComponent(rawToken)}`;

  const sendResult = await sendVerificationEmailFn({
    to: normalizedEmail,
    recipientName: user.name,
    schoolName: user.school?.name || 'SchoolChakra',
    brandColor: user.school?.settings?.themeColor || '#3b82f6',
    verifyUrl,
    issuedAt,
    expiresAt,
    expiryHours: EMAIL_VERIFY_EXPIRY_HOURS,
    updatedByAdmin,
    verificationTokenId: tokenRecord.id,
  });

  if (sendResult?.error) {
    await prisma.emailVerificationToken.delete({ where: { id: tokenRecord.id } }).catch(() => {});
    if (enforceCooldown) {
      throw mapSendError(sendResult);
    }
    return { sent: false, error: sendResult.error };
  }

  return {
    sent: true,
    message: 'Verification link sent to your email address',
    email: maskEmail(normalizedEmail),
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    expiryHours: EMAIL_VERIFY_EXPIRY_HOURS,
  };
}

function assertVerifyRecordUsable(record, now) {
  if (!record) {
    throw makeCodedError(BadRequestError, 'This verification link is invalid.', 'TOKEN_INVALID');
  }
  if (record.verifiedAt) {
    throw makeCodedError(BadRequestError, 'This email verification link has already been used.', 'TOKEN_USED');
  }
  if (record.expiresAt <= now) {
    throw makeCodedError(
      BadRequestError,
      'This email verification link has expired. Please request a new link from your profile.',
      'TOKEN_EXPIRED'
    );
  }
  if (!record.user?.email || record.user.email.trim().toLowerCase() !== record.email) {
    throw makeCodedError(
      BadRequestError,
      'This verification link is no longer valid for your current email address.',
      'TOKEN_STALE'
    );
  }
}

export async function validateEmailVerificationToken({ token, now = new Date() }) {
  const cleaned = String(token || '').trim();
  if (!cleaned || cleaned.length < 10) {
    throw makeCodedError(BadRequestError, 'This verification link is invalid.', 'TOKEN_INVALID');
  }

  const record = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash: hashOpaqueToken(cleaned) },
    include: {
      user: {
        select: {
          name: true,
          email: true,
          school: { select: { name: true } },
        },
      },
    },
  });

  assertVerifyRecordUsable(record, now);

  return {
    valid: true,
    issuedAt: record.issuedAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    emailMasked: maskEmail(record.email),
    user: {
      name: record.user.name,
      schoolName: record.user.school?.name || 'SchoolChakra',
    },
  };
}

export async function confirmEmailVerification({ token, now = new Date() }) {
  const cleaned = String(token || '').trim();
  if (!cleaned || cleaned.length < 10) {
    throw makeCodedError(BadRequestError, 'This verification link is invalid.', 'TOKEN_INVALID');
  }

  const record = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash: hashOpaqueToken(cleaned) },
    include: {
      user: {
        select: { id: true, email: true },
      },
    },
  });

  assertVerifyRecordUsable(record, now);

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.emailVerificationToken.updateMany({
      where: {
        id: record.id,
        verifiedAt: null,
        expiresAt: { gt: now },
      },
      data: { verifiedAt: now },
    });

    if (claimed.count !== 1) {
      throw makeCodedError(
        BadRequestError,
        'This verification link has already been used or has expired.',
        'TOKEN_USED'
      );
    }

    await tx.emailVerificationToken.deleteMany({
      where: { userId: record.userId, verifiedAt: null, id: { not: record.id } },
    });

    await tx.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: now },
    });
  });

  return {
    message: 'Your email address has been verified successfully.',
    emailMasked: maskEmail(record.email),
    emailVerifiedAt: now.toISOString(),
  };
}
