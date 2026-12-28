import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import userRouter from '../src/routes/user.routes.js';
import { requestEmailOtpSchema, verifyEmailOtpSchema } from '../src/validators/userSchemas.js';
import {
  requestEmailUpdateOtp,
  verifyEmailUpdateOtp,
  hashEmailOtp,
  OTP_EXPIRY_MINUTES,
  OTP_RESEND_COOLDOWN_SECONDS,
  MAX_OTP_ATTEMPTS,
} from '../src/services/emailOtpService.js';
import { renderEmailUpdateOtpMessage } from '../src/notifications/templates/index.js';
import { formatDateTimeIST } from '../src/notifications/formatters.js';

test('user.routes mounts self-service email OTP routes before /:userId without roleMiddleware restriction', () => {
  const routes = userRouter.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods),
      handlerCount: layer.route.stack.length,
    }));

  const reqOtpIdx = routes.findIndex((r) => r.path === '/me/email/request-otp' && r.methods.includes('post'));
  const verifyOtpIdx = routes.findIndex((r) => r.path === '/me/email/verify-otp' && r.methods.includes('post'));
  const getByIdIdx = routes.findIndex((r) => r.path === '/:userId' && r.methods.includes('get'));
  const putByIdIdx = routes.findIndex((r) => r.path === '/:userId' && r.methods.includes('put'));

  assert.notEqual(reqOtpIdx, -1, 'POST /me/email/request-otp route should be mounted');
  assert.notEqual(verifyOtpIdx, -1, 'POST /me/email/verify-otp route should be mounted');
  assert.ok(reqOtpIdx < getByIdIdx, '/me/email/request-otp must be registered before /:userId');
  assert.ok(verifyOtpIdx < putByIdIdx, '/me/email/verify-otp must be registered before /:userId');

  // Self-service routes must NOT invoke roleMiddleware (accessible to all authenticated roles)
  const reqOtpLayer = userRouter.stack.find((l) => l.route?.path === '/me/email/request-otp');
  const verifyOtpLayer = userRouter.stack.find((l) => l.route?.path === '/me/email/verify-otp');
  assert.equal(
    reqOtpLayer.route.stack.some((s) => s.handle?.toString().includes('Access forbidden')),
    false
  );
  assert.equal(
    verifyOtpLayer.route.stack.some((s) => s.handle?.toString().includes('Access forbidden')),
    false
  );

  // Admin PUT /:userId must retain roleMiddleware
  const putByIdLayer = userRouter.stack.find((l) => l.route?.path === '/:userId' && l.route.methods.put);
  assert.ok(putByIdLayer, 'PUT /:userId should still be mounted for admins');
  assert.equal(
    putByIdLayer.route.stack.some((s) => s.handle?.toString().includes('Access forbidden')),
    true
  );
});

test('email OTP Zod schemas normalize emails and enforce 6-digit OTP format', () => {
  const validReq = requestEmailOtpSchema.safeParse({ email: '  Student@School.EDU  ' });
  assert.equal(validReq.success, true);
  assert.equal(validReq.data.email, 'student@school.edu');

  const invalidReq = requestEmailOtpSchema.safeParse({ email: 'not-an-email' });
  assert.equal(invalidReq.success, false);

  const validVerify = verifyEmailOtpSchema.safeParse({ otp: '123456', email: ' Student@School.EDU ' });
  assert.equal(validVerify.success, true);
  assert.equal(validVerify.data.otp, '123456');
  assert.equal(validVerify.data.email, 'student@school.edu');

  const badOtp = verifyEmailOtpSchema.safeParse({ otp: '12ab56' });
  assert.equal(badOtp.success, false);
});

test('renderEmailUpdateOtpMessage includes OTP, target email, IST timestamps, expiration, and escapes HTML', () => {
  const issuedAt = new Date('2026-12-28T19:17:01.000Z');
  const expiresAt = new Date(issuedAt.getTime() + 10 * 60 * 1000);
  const rendered = renderEmailUpdateOtpMessage({
    recipientName: '<script>alert(1)</script>',
    newEmail: 'user@school.edu',
    otp: '482913',
    issuedAt,
    expiresAt,
    expiryMinutes: 10,
    schoolName: 'Sunrise & Academy',
    brandColor: '#2563eb',
  });

  const expectedIssued = formatDateTimeIST(issuedAt);
  const expectedExpires = formatDateTimeIST(expiresAt);

  assert.ok(rendered.subject.includes('482913'));
  assert.ok(rendered.html.includes('482913'));
  assert.ok(rendered.html.includes('user@school.edu'));
  assert.ok(rendered.html.includes(expectedIssued));
  assert.ok(rendered.html.includes(expectedExpires));
  assert.ok(rendered.html.includes('10 minutes'));
  assert.ok(rendered.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!rendered.html.includes('<script>alert(1)</script>'));
  assert.ok(rendered.text.includes('482913'));
  assert.ok(rendered.text.includes(expectedIssued));
  assert.ok(rendered.text.includes(expectedExpires));
});

test('requestEmailUpdateOtp stores hashed OTP with timestamps, sends email, and enforces cooldown/rollback', async () => {
  const origFindUnique = prisma.user.findUnique;
  const origFindFirst = prisma.emailVerificationOtp.findFirst;
  const origDelete = prisma.emailVerificationOtp.delete;
  const origTransaction = prisma.$transaction;

  try {
    prisma.user.findUnique = async () => ({
      id: 'user-1',
      name: 'Riya Sharma',
      email: 'old@school.edu',
      schoolId: 'sch-1',
      isActive: true,
      isArchived: false,
      school: { name: 'Sunrise High', settings: { themeColor: '#2563eb' } },
    });

    // Rejects same email as current email
    await assert.rejects(
      () => requestEmailUpdateOtp({ userId: 'user-1', newEmail: 'OLD@school.edu' }),
      (err) => err.statusCode === 400 && /different from your current email/i.test(err.message)
    );

    // Enforces resend cooldown when an unexpired OTP was issued recently
    const now = new Date('2026-12-28T19:00:00.000Z');
    prisma.emailVerificationOtp.findFirst = async () => ({
      id: 'otp-prev',
      issuedAt: new Date(now.getTime() - 15 * 1000),
      expiresAt: new Date(now.getTime() + 585 * 1000),
    });

    await assert.rejects(
      () => requestEmailUpdateOtp({ userId: 'user-1', newEmail: 'new@school.edu', now }),
      (err) => err.statusCode === 429 && err.retryAfterSeconds === OTP_RESEND_COOLDOWN_SECONDS - 15
    );

    // Happy path: creates hashed OTP, invalidates prior unverified OTPs, sends email with timestamp + expiry
    prisma.emailVerificationOtp.findFirst = async () => null;
    let deletedPrevious = false;
    let createdData = null;
    let sentEmailPayload = null;

    prisma.$transaction = async (fn) => {
      const tx = {
        emailVerificationOtp: {
          deleteMany: async () => {
            deletedPrevious = true;
            return { count: 1 };
          },
          create: async ({ data }) => {
            createdData = { id: 'otp-rec-1', ...data };
            return createdData;
          },
        },
      };
      return fn(tx);
    };

    const result = await requestEmailUpdateOtp({
      userId: 'user-1',
      newEmail: '  New@School.EDU ',
      now,
      sendOtpEmailFn: async (payload) => {
        sentEmailPayload = payload;
        return { providerMessageId: 'msg-123', providerStatus: 'accepted', error: null };
      },
    });

    assert.equal(deletedPrevious, true);
    assert.ok(createdData);
    assert.equal(createdData.email, 'new@school.edu');
    assert.match(sentEmailPayload.otp, /^\d{6}$/);
    assert.notEqual(createdData.otpHash, sentEmailPayload.otp, 'OTP must be hashed before storing');
    assert.equal(
      createdData.otpHash,
      hashEmailOtp('user-1', 'new@school.edu', sentEmailPayload.otp)
    );
    assert.equal(result.email, 'new@school.edu');
    assert.equal(result.issuedAt, now.toISOString());
    assert.equal(
      result.expiresAt,
      new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString()
    );
    assert.equal('otp' in result, false, 'API response must never leak OTP');

    // Rolls back OTP record if sending fails so user is not blocked by cooldown
    let rolledBackId = null;
    prisma.emailVerificationOtp.delete = async ({ where }) => {
      rolledBackId = where.id;
      return {};
    };

    await assert.rejects(
      () =>
        requestEmailUpdateOtp({
          userId: 'user-1',
          newEmail: 'new@school.edu',
          now,
          sendOtpEmailFn: async () => ({
            providerMessageId: null,
            providerStatus: 'failed',
            error: { code: 'RESEND_NOT_CONFIGURED', message: 'Not configured', retryable: false },
          }),
        }),
      (err) => err.statusCode === 503
    );
    assert.equal(rolledBackId, 'otp-rec-1');
  } finally {
    prisma.user.findUnique = origFindUnique;
    prisma.emailVerificationOtp.findFirst = origFindFirst;
    prisma.emailVerificationOtp.delete = origDelete;
    prisma.$transaction = origTransaction;
  }
});

test('verifyEmailUpdateOtp validates expiration, attempts, email match, and updates user email atomically', async () => {
  const origFindFirst = prisma.emailVerificationOtp.findFirst;
  const origUpdate = prisma.emailVerificationOtp.update;
  const origTransaction = prisma.$transaction;

  try {
    const now = new Date('2026-12-28T19:05:00.000Z');
    const validOtp = '654321';
    const validRecord = {
      id: 'otp-1',
      userId: 'user-1',
      email: 'verified@school.edu',
      otpHash: hashEmailOtp('user-1', 'verified@school.edu', validOtp),
      attempts: 0,
      issuedAt: new Date(now.getTime() - 60 * 1000),
      expiresAt: new Date(now.getTime() + 9 * 60 * 1000),
      verifiedAt: null,
    };

    // Expired OTP rejected
    prisma.emailVerificationOtp.findFirst = async () => ({
      ...validRecord,
      expiresAt: new Date(now.getTime() - 1000),
    });
    await assert.rejects(
      () => verifyEmailUpdateOtp({ userId: 'user-1', otp: validOtp, now }),
      (err) => err.statusCode === 400 && /expired/i.test(err.message)
    );

    // Email mismatch rejected
    prisma.emailVerificationOtp.findFirst = async () => validRecord;
    await assert.rejects(
      () => verifyEmailUpdateOtp({ userId: 'user-1', otp: validOtp, email: 'other@school.edu', now }),
      (err) => err.statusCode === 400 && /does not match/i.test(err.message)
    );

    // Wrong OTP increments attempts and reports remaining attempts
    let incremented = false;
    prisma.emailVerificationOtp.update = async () => {
      incremented = true;
      return { attempts: 1 };
    };
    await assert.rejects(
      () => verifyEmailUpdateOtp({ userId: 'user-1', otp: '000000', now }),
      (err) => err.statusCode === 400 && err.message.includes(`${MAX_OTP_ATTEMPTS - 1} attempts remaining`)
    );
    assert.equal(incremented, true);

    // Exceeded max attempts rejected
    prisma.emailVerificationOtp.findFirst = async () => ({
      ...validRecord,
      attempts: MAX_OTP_ATTEMPTS,
    });
    await assert.rejects(
      () => verifyEmailUpdateOtp({ userId: 'user-1', otp: validOtp, now }),
      (err) => err.statusCode === 400 && /too many invalid otp attempts/i.test(err.message)
    );

    // Valid OTP updates user email atomically and marks OTP verified
    prisma.emailVerificationOtp.findFirst = async () => validRecord;
    let updatedUserEmail = null;
    let claimedOtpId = null;

    prisma.$transaction = async (fn) => {
      const tx = {
        emailVerificationOtp: {
          updateMany: async ({ where }) => {
            claimedOtpId = where.id;
            return { count: 1 };
          },
          deleteMany: async () => ({ count: 0 }),
        },
        user: {
          update: async ({ data }) => {
            updatedUserEmail = data.email;
            return {
              id: 'user-1',
              erpId: '660005',
              name: 'Riya Sharma',
              role: 'STUDENT',
              email: data.email,
              phoneNo: '9876543210',
              isPrimary: false,
            };
          },
        },
      };
      return fn(tx);
    };

    const res = await verifyEmailUpdateOtp({
      userId: 'user-1',
      otp: validOtp,
      email: 'verified@school.edu',
      now,
    });

    assert.equal(claimedOtpId, 'otp-1');
    assert.equal(updatedUserEmail, 'verified@school.edu');
    assert.equal(res.email, 'verified@school.edu');
    assert.equal(res.verifiedAt, now.toISOString());
    assert.equal(res.user.email, 'verified@school.edu');
  } finally {
    prisma.emailVerificationOtp.findFirst = origFindFirst;
    prisma.emailVerificationOtp.update = origUpdate;
    prisma.$transaction = origTransaction;
  }
});
