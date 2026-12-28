import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

import prisma from '../src/utils/db.js';
import authRouter from '../src/routes/auth.routes.js';
import {
  startEmailChange,
  verifyOldEmailOtp,
  verifyNewEmailOtp,
  validateEmailChangeRevokeToken,
  confirmEmailChangeRevoke,
  validateEmailVerificationToken,
  confirmEmailVerification,
  hashEmailChangeOtp,
  hashOpaqueToken,
  EMAIL_REVOKE_EXPIRY_HOURS,
} from '../src/services/emailChangeService.js';
import {
  renderEmailChangeOtpMessage,
  renderEmailChangeConfirmedMessage,
  renderEmailVerificationLinkMessage,
} from '../src/notifications/templates/index.js';

test('auth.routes mounts public verify-email and revoke-email-change endpoints', () => {
  for (const [path, method] of [
    ['/verify-email/validate', 'get'],
    ['/verify-email', 'post'],
    ['/revoke-email-change/validate', 'get'],
    ['/revoke-email-change', 'post'],
  ]) {
    const layer = authRouter.stack.find((l) => l.route?.path === path && l.route.methods[method]);
    assert.ok(layer, `${method.toUpperCase()} ${path} must be mounted`);
  }
});

test('email change templates include admin fallback on old OTP, 24h revoke link, and HTML escaping', () => {
  const now = new Date('2026-12-28T20:00:00.000Z');
  const exp = new Date(now.getTime() + 10 * 60 * 1000);

  const oldOtpMsg = renderEmailChangeOtpMessage({
    recipientName: '<b>Riya</b>',
    schoolName: 'Sunrise',
    brandColor: '#2563eb',
    target: 'old',
    newEmail: 'new@school.edu',
    otp: '123456',
    issuedAt: now,
    expiresAt: exp,
    expiryMinutes: 10,
  });
  assert.ok(oldOtpMsg.html.includes('123456'));
  assert.ok(/contact your school administrator/i.test(oldOtpMsg.html));
  assert.ok(oldOtpMsg.html.includes('&lt;b&gt;Riya&lt;/b&gt;'));

  const revokeUrl = 'https://app.schoolchakra.com/revoke-email-change?token=rev_tok_123';
  const oldConfirmMsg = renderEmailChangeConfirmedMessage({
    recipientName: 'Riya',
    schoolName: 'Sunrise',
    recipientKind: 'old',
    oldEmail: 'old@school.edu',
    newEmail: 'new@school.edu',
    changedAt: now,
    revokeUrl,
    revokeExpiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
  });
  assert.ok(oldConfirmMsg.html.includes(revokeUrl));
  assert.ok(/24 hours/i.test(oldConfirmMsg.html));
  assert.ok(oldConfirmMsg.text.includes(revokeUrl));

  const verifyMsg = renderEmailVerificationLinkMessage({
    recipientName: 'Riya',
    schoolName: 'Sunrise',
    email: 'new@school.edu',
    verifyUrl: 'https://app.schoolchakra.com/verify-email?token=v_tok_123',
    issuedAt: now,
    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    expiryHours: 24,
    updatedByAdmin: true,
  });
  assert.ok(verifyMsg.html.includes('https://app.schoolchakra.com/verify-email?token=v_tok_123'));
  assert.ok(/24 hours/i.test(verifyMsg.html));
});

test('startEmailChange verifies password, blocks taken email with zero PII, and requires old email OTP first', async () => {
  const origFindUnique = prisma.user.findUnique;
  const origFindFirst = prisma.user.findFirst;
  const origReqFindFirst = prisma.emailChangeRequest.findFirst;
  const origTx = prisma.$transaction;
  const passwordHash = await bcrypt.hash('CorrectPass1!', 4);

  try {
    prisma.user.findUnique = async () => ({
      id: 'u-1',
      name: 'Riya',
      email: 'old@school.edu',
      passwordHash,
      school: { name: 'Sunrise', settings: null },
    });

    // Wrong password rejected
    await assert.rejects(
      () => startEmailChange({ userId: 'u-1', currentPassword: 'wrong', newEmail: 'new@school.edu' }),
      (err) => err.statusCode === 401 && err.code === 'INVALID_PASSWORD'
    );

    // Taken email returns 409 EMAIL_TAKEN with zero PII
    prisma.user.findFirst = async () => ({ id: 'other-user' });
    await assert.rejects(
      () => startEmailChange({ userId: 'u-1', currentPassword: 'CorrectPass1!', newEmail: 'taken@school.edu' }),
      (err) =>
        err.statusCode === 409 &&
        err.code === 'EMAIL_TAKEN' &&
        !err.message.includes('other-user')
    );

    // Old email exists -> stage PENDING_OLD_OTP, sends OTP to old@school.edu
    prisma.user.findFirst = async () => null;
    prisma.emailChangeRequest.findFirst = async () => null;
    let sentTo = null;
    let createdReq = null;
    prisma.$transaction = async (fn) =>
      fn({
        emailChangeRequest: {
          updateMany: async () => ({ count: 0 }),
          create: async ({ data }) => {
            createdReq = { id: 'req-1', ...data };
            return createdReq;
          },
        },
      });

    const startRes = await startEmailChange({
      userId: 'u-1',
      currentPassword: 'CorrectPass1!',
      newEmail: 'new@school.edu',
      sendOtpEmailFn: async (p) => {
        sentTo = p;
        return { providerMessageId: 'm1', error: null };
      },
    });
    assert.equal(startRes.stage, 'PENDING_OLD_OTP');
    assert.equal(startRes.otpTarget, 'old');
    assert.equal(sentTo.to, 'old@school.edu');
    assert.equal(sentTo.target, 'old');
    assert.equal(createdReq.oldOtpHash, hashEmailChangeOtp('u-1', 'old@school.edu', 'old', sentTo.otp));
  } finally {
    prisma.user.findUnique = origFindUnique;
    prisma.user.findFirst = origFindFirst;
    prisma.emailChangeRequest.findFirst = origReqFindFirst;
    prisma.$transaction = origTx;
  }
});

test('verifyOldEmailOtp -> verifyNewEmailOtp sends confirmation to both and creates 24h revoke token', async () => {
  const origReqFindFirst = prisma.emailChangeRequest.findFirst;
  const origReqUpdate = prisma.emailChangeRequest.update;
  const origUserFindFirst = prisma.user.findFirst;
  const origTx = prisma.$transaction;
  const now = new Date('2026-12-28T20:00:00.000Z');
  const oldOtp = '112233';
  const newOtp = '445566';

  try {
    // Cannot skip old email OTP
    prisma.emailChangeRequest.findFirst = async () => ({
      id: 'req-1',
      userId: 'u-1',
      oldEmail: 'old@school.edu',
      newEmail: 'new@school.edu',
      stage: 'PENDING_NEW_OTP',
      oldOtpVerifiedAt: null,
      newOtpHash: hashEmailChangeOtp('u-1', 'new@school.edu', 'new', newOtp),
      newOtpAttempts: 0,
      newOtpExpiresAt: new Date(now.getTime() + 600000),
      user: { name: 'Riya', school: { name: 'Sunrise', settings: null } },
    });
    await assert.rejects(
      () => verifyNewEmailOtp({ userId: 'u-1', requestId: 'req-1', otp: newOtp, now }),
      (err) => err.statusCode === 400 && err.code === 'OLD_EMAIL_UNVERIFIED'
    );

    // Verify old OTP transitions to PENDING_NEW_OTP and sends OTP to new email
    prisma.emailChangeRequest.findFirst = async () => ({
      id: 'req-1',
      userId: 'u-1',
      oldEmail: 'old@school.edu',
      newEmail: 'new@school.edu',
      stage: 'PENDING_OLD_OTP',
      oldOtpHash: hashEmailChangeOtp('u-1', 'old@school.edu', 'old', oldOtp),
      oldOtpAttempts: 0,
      oldOtpExpiresAt: new Date(now.getTime() + 600000),
      user: { name: 'Riya', school: { name: 'Sunrise', settings: null } },
    });
    prisma.user.findFirst = async () => null;
    prisma.emailChangeRequest.update = async ({ data }) => data;
    let sentNewOtp = null;
    const oldRes = await verifyOldEmailOtp({
      userId: 'u-1',
      requestId: 'req-1',
      otp: oldOtp,
      now,
      sendOtpEmailFn: async (p) => {
        sentNewOtp = p;
        return { providerMessageId: 'm2', error: null };
      },
    });
    assert.equal(oldRes.stage, 'PENDING_NEW_OTP');
    assert.equal(sentNewOtp.to, 'new@school.edu');
    assert.equal(sentNewOtp.target, 'new');

    // Verify new OTP updates email, sets emailVerifiedAt, creates 24h revoke token, emails both
    prisma.emailChangeRequest.findFirst = async () => ({
      id: 'req-1',
      userId: 'u-1',
      oldEmail: 'old@school.edu',
      newEmail: 'new@school.edu',
      stage: 'PENDING_NEW_OTP',
      oldOtpVerifiedAt: new Date(now.getTime() - 30000),
      newOtpHash: hashEmailChangeOtp('u-1', 'new@school.edu', 'new', newOtp),
      newOtpAttempts: 0,
      newOtpExpiresAt: new Date(now.getTime() + 600000),
      user: { name: 'Riya', school: { name: 'Sunrise', settings: null } },
    });

    let revokeRow = null;
    let userUpdated = null;
    prisma.$transaction = async (fn) =>
      fn({
        user: {
          findFirst: async () => null,
          update: async ({ data }) => {
            userUpdated = data;
            return {
              id: 'u-1',
              erpId: '660010',
              name: 'Riya',
              role: 'STUDENT',
              email: data.email,
              emailVerifiedAt: data.emailVerifiedAt,
              phoneNo: null,
              isPrimary: false,
            };
          },
        },
        emailChangeRequest: {
          updateMany: async () => ({ count: 1 }),
        },
        emailVerificationToken: {
          deleteMany: async () => ({ count: 0 }),
        },
        emailChangeRevokeToken: {
          create: async ({ data }) => {
            revokeRow = data;
            return { id: 'rev-1', ...data };
          },
        },
      });

    const confirmations = [];
    const done = await verifyNewEmailOtp({
      userId: 'u-1',
      requestId: 'req-1',
      otp: newOtp,
      now,
      sendConfirmedEmailFn: async (p) => {
        confirmations.push(p);
        return { providerMessageId: 'm-done', error: null };
      },
    });

    assert.equal(userUpdated.email, 'new@school.edu');
    assert.ok(userUpdated.emailVerifiedAt instanceof Date);
    assert.equal(done.revokeLinkSent, true);
    assert.equal(confirmations.length, 2);
    const oldEmailConfirm = confirmations.find((c) => c.recipientKind === 'old');
    const newEmailConfirm = confirmations.find((c) => c.recipientKind === 'new');
    assert.equal(oldEmailConfirm.to, 'old@school.edu');
    assert.equal(newEmailConfirm.to, 'new@school.edu');
    const revTok = new URL(oldEmailConfirm.revokeUrl).searchParams.get('token');
    assert.equal(revokeRow.tokenHash, hashOpaqueToken(revTok));
    assert.equal(
      revokeRow.expiresAt.getTime(),
      now.getTime() + EMAIL_REVOKE_EXPIRY_HOURS * 60 * 60 * 1000
    );
  } finally {
    prisma.emailChangeRequest.findFirst = origReqFindFirst;
    prisma.emailChangeRequest.update = origReqUpdate;
    prisma.user.findFirst = origUserFindFirst;
    prisma.$transaction = origTx;
  }
});

test('revoke link reverts email within 24h and verify link rejects stale tokens', async () => {
  const origRevFindUnique = prisma.emailChangeRevokeToken.findUnique;
  const origVerFindUnique = prisma.emailVerificationToken.findUnique;
  const origTx = prisma.$transaction;
  const now = new Date('2026-12-28T21:00:00.000Z');
  const rawRevTok = 'revoke_token_sample_1234567890';
  const rawVerTok = 'verify_token_sample_1234567890';

  try {
    // Valid revoke token -> validate + confirm reverts User.email
    prisma.emailChangeRevokeToken.findUnique = async () => ({
      id: 'rev-1',
      userId: 'u-1',
      previousEmail: 'old@school.edu',
      newEmail: 'new@school.edu',
      issuedAt: new Date(now.getTime() - 60000),
      expiresAt: new Date(now.getTime() + 3600000),
      revokedAt: null,
      user: { name: 'Riya', erpId: '660010', school: { name: 'Sunrise' } },
    });
    const revVal = await validateEmailChangeRevokeToken({ token: rawRevTok, now });
    assert.equal(revVal.valid, true);

    let revertedData = null;
    prisma.$transaction = async (fn) =>
      fn({
        emailChangeRevokeToken: { updateMany: async () => ({ count: 1 }) },
        emailChangeRequest: { updateMany: async () => ({ count: 0 }) },
        emailVerificationToken: { deleteMany: async () => ({ count: 0 }) },
        user: {
          update: async ({ data }) => {
            revertedData = data;
            return {};
          },
        },
      });
    await confirmEmailChangeRevoke({ token: rawRevTok, now });
    assert.equal(revertedData.email, 'old@school.edu');
    assert.ok(revertedData.emailVerifiedAt instanceof Date);

    // Stale verification token (email changed again since link was sent)
    prisma.emailVerificationToken.findUnique = async () => ({
      id: 'ver-1',
      userId: 'u-1',
      email: 'old_admin@school.edu',
      issuedAt: new Date(now.getTime() - 60000),
      expiresAt: new Date(now.getTime() + 3600000),
      verifiedAt: null,
      user: { id: 'u-1', name: 'Riya', email: 'current@school.edu', school: { name: 'Sunrise' } },
    });
    await assert.rejects(
      () => validateEmailVerificationToken({ token: rawVerTok, now }),
      (err) => err.statusCode === 400 && err.code === 'TOKEN_STALE'
    );

    // Valid verification token marks emailVerifiedAt
    prisma.emailVerificationToken.findUnique = async () => ({
      id: 'ver-2',
      userId: 'u-1',
      email: 'current@school.edu',
      issuedAt: new Date(now.getTime() - 60000),
      expiresAt: new Date(now.getTime() + 3600000),
      verifiedAt: null,
      user: { id: 'u-1', name: 'Riya', email: 'current@school.edu', school: { name: 'Sunrise' } },
    });
    let verifiedUserData = null;
    prisma.$transaction = async (fn) =>
      fn({
        emailVerificationToken: {
          updateMany: async () => ({ count: 1 }),
          deleteMany: async () => ({ count: 0 }),
        },
        user: {
          update: async ({ data }) => {
            verifiedUserData = data;
            return {};
          },
        },
      });
    await confirmEmailVerification({ token: rawVerTok, now });
    assert.ok(verifiedUserData.emailVerifiedAt instanceof Date);
  } finally {
    prisma.emailChangeRevokeToken.findUnique = origRevFindUnique;
    prisma.emailVerificationToken.findUnique = origVerFindUnique;
    prisma.$transaction = origTx;
  }
});
