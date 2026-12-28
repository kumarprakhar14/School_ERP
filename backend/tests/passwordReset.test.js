import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

import prisma from '../src/utils/db.js';
import userRouter from '../src/routes/user.routes.js';
import authRouter from '../src/routes/auth.routes.js';
import { triggerPasswordResetSchema } from '../src/validators/userSchemas.js';
import { confirmPasswordResetSchema, validateResetTokenQuerySchema } from '../src/validators/authSchemas.js';
import {
  requestUserPasswordReset,
  requestSelfPasswordReset,
  requestForgotPasswordReset,
  validatePasswordResetToken,
  confirmPasswordReset,
  hashResetToken,
  PASSWORD_RESET_EXPIRY_MINUTES,
  PASSWORD_RESET_COOLDOWN_SECONDS,
} from '../src/services/passwordResetService.js';
import { forgotPasswordSchema } from '../src/validators/authSchemas.js';
import { renderPasswordResetMessage } from '../src/notifications/templates/index.js';
import { formatDateTimeIST } from '../src/notifications/formatters.js';

test('routes mount password reset trigger on /users and public validate/confirm on /auth', () => {
  const triggerLayer = userRouter.stack.find(
    (l) => l.route?.path === '/:userId/reset-password' && l.route.methods.post
  );
  assert.ok(triggerLayer, 'POST /users/:userId/reset-password should be mounted');
  assert.equal(
    triggerLayer.route.stack.some((s) => s.handle?.toString().includes('Access forbidden')),
    true,
    'POST /users/:userId/reset-password must restrict access with roleMiddleware'
  );

  const validateLayer = authRouter.stack.find(
    (l) => l.route?.path === '/reset-password/validate' && l.route.methods.get
  );
  const confirmLayer = authRouter.stack.find(
    (l) => l.route?.path === '/reset-password' && l.route.methods.post
  );
  assert.ok(validateLayer, 'GET /auth/reset-password/validate should be mounted');
  assert.ok(confirmLayer, 'POST /auth/reset-password should be mounted');
});

test('triggerPasswordResetSchema rejects password payloads and accepts empty body', () => {
  assert.equal(triggerPasswordResetSchema.safeParse(undefined).success, true);
  assert.equal(triggerPasswordResetSchema.safeParse({}).success, true);
  assert.equal(
    triggerPasswordResetSchema.safeParse({ password: 'newpassword123' }).success,
    false,
    'Reset trigger must NOT accept a new password'
  );

  assert.equal(validateResetTokenQuerySchema.safeParse({ token: 'abc1234567' }).success, true);
  assert.equal(validateResetTokenQuerySchema.safeParse({}).success, false);

  assert.equal(
    confirmPasswordResetSchema.safeParse({ token: 'abc1234567', password: 'secret' }).success,
    true
  );
  assert.equal(
    confirmPasswordResetSchema.safeParse({ token: 'abc1234567', password: '123' }).success,
    false
  );
});

test('renderPasswordResetMessage includes reset link, IST timestamps, validity, and escapes HTML', () => {
  const issuedAt = new Date('2026-12-28T19:30:00.000Z');
  const expiresAt = new Date(issuedAt.getTime() + 30 * 60 * 1000);
  const rendered = renderPasswordResetMessage({
    recipientName: '<img src=x onerror=alert(1)>',
    schoolName: 'Apex & Public',
    brandColor: '#2563eb',
    resetUrl: 'https://app.schoolchakra.com/reset-password?token=tok_abc',
    requestedByName: 'Admin One',
    requestedByRole: 'ADMIN',
    issuedAt,
    expiresAt,
    expiryMinutes: 30,
  });

  assert.ok(rendered.html.includes('https://app.schoolchakra.com/reset-password?token=tok_abc'));
  assert.ok(rendered.html.includes(formatDateTimeIST(issuedAt)));
  assert.ok(rendered.html.includes(formatDateTimeIST(expiresAt)));
  assert.ok(rendered.html.includes('30 minutes'));
  assert.ok(rendered.html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!rendered.html.includes('<img src=x'));
  assert.ok(rendered.text.includes('https://app.schoolchakra.com/reset-password?token=tok_abc'));
  assert.ok(rendered.text.includes(formatDateTimeIST(expiresAt)));
});

test('requestUserPasswordReset enforces tenant scope, primary-admin guard, EMAIL_NOT_SET, cooldown, and rollback', async () => {
  const origFindFirst = prisma.user.findFirst;
  const origFindUnique = prisma.user.findUnique;
  const origTokenFindFirst = prisma.passwordResetToken.findFirst;
  const origTokenDelete = prisma.passwordResetToken.delete;
  const origTx = prisma.$transaction;

  try {
    // Non-primary ADMIN cannot reset primary ADMIN password
    prisma.user.findFirst = async () => ({
      id: 'primary-admin-1',
      name: 'Primary Admin',
      erpId: '660001',
      email: 'primary@school.edu',
      role: 'ADMIN',
      schoolId: 'sch-1',
      isPrimary: true,
      isActive: true,
      isArchived: false,
      school: { name: 'Sunrise High', settings: null },
    });
    prisma.user.findUnique = async () => ({ isPrimary: false });

    await assert.rejects(
      () =>
        requestUserPasswordReset({
          actorUser: { userId: 'sub-admin-1', role: 'ADMIN', schoolId: 'sch-1' },
          targetUserId: 'primary-admin-1',
        }),
      (err) => err.statusCode === 403 && err.code === 'PRIMARY_ADMIN_REQUIRED'
    );

    // Tenant isolation: missing user in actor school returns 404
    let seenWhere = null;
    prisma.user.findFirst = async ({ where }) => {
      seenWhere = where;
      return null;
    };
    await assert.rejects(
      () =>
        requestUserPasswordReset({
          actorUser: { userId: 'admin-1', role: 'ADMIN', schoolId: 'sch-1' },
          targetUserId: 'other-school-user',
        }),
      (err) => err.statusCode === 404
    );
    assert.deepEqual(seenWhere, { id: 'other-school-user', schoolId: 'sch-1' });

    // Missing email returns EMAIL_NOT_SET warning error
    prisma.user.findFirst = async () => ({
      id: 'student-1',
      name: 'Aarav',
      erpId: '660010',
      email: null,
      role: 'STUDENT',
      schoolId: 'sch-1',
      isPrimary: false,
      isActive: true,
      isArchived: false,
      school: { name: 'Sunrise High', settings: null },
    });

    await assert.rejects(
      () =>
        requestUserPasswordReset({
          actorUser: { userId: 'admin-1', role: 'ADMIN', schoolId: 'sch-1' },
          targetUserId: 'student-1',
        }),
      (err) => err.statusCode === 400 && err.code === 'EMAIL_NOT_SET'
    );

    // Cooldown enforced
    const now = new Date('2026-12-28T19:40:00.000Z');
    prisma.user.findFirst = async () => ({
      id: 'student-1',
      name: 'Aarav',
      erpId: '660010',
      email: 'aarav@school.edu',
      role: 'STUDENT',
      schoolId: 'sch-1',
      isPrimary: false,
      isActive: true,
      isArchived: false,
      school: { name: 'Sunrise High', settings: { themeColor: '#2563eb' } },
    });
    prisma.passwordResetToken.findFirst = async () => ({
      id: 'tok-prev',
      issuedAt: new Date(now.getTime() - 20 * 1000),
      expiresAt: new Date(now.getTime() + 1780 * 1000),
    });

    await assert.rejects(
      () =>
        requestUserPasswordReset({
          actorUser: { userId: 'admin-1', role: 'ADMIN', schoolId: 'sch-1' },
          targetUserId: 'student-1',
          now,
        }),
      (err) => err.statusCode === 429 && err.retryAfterSeconds === PASSWORD_RESET_COOLDOWN_SECONDS - 20
    );

    // Happy path: stores hashed token, emails reset link, returns masked email without leaking token
    prisma.passwordResetToken.findFirst = async () => null;
    prisma.user.findUnique = async () => ({ name: 'Principal Admin', role: 'ADMIN' });
    let createdRow = null;
    let sentPayload = null;
    prisma.$transaction = async (fn) =>
      fn({
        passwordResetToken: {
          deleteMany: async () => ({ count: 1 }),
          create: async ({ data }) => {
            createdRow = { id: 'tok-new-1', ...data };
            return createdRow;
          },
        },
      });

    const res = await requestUserPasswordReset({
      actorUser: { userId: 'admin-1', role: 'ADMIN', schoolId: 'sch-1' },
      targetUserId: 'student-1',
      now,
      sendResetEmailFn: async (payload) => {
        sentPayload = payload;
        return { providerMessageId: 'msg-1', providerStatus: 'accepted', error: null };
      },
    });

    const urlToken = new URL(sentPayload.resetUrl).searchParams.get('token');
    assert.ok(urlToken && urlToken.length >= 32);
    assert.equal(createdRow.tokenHash, hashResetToken(urlToken));
    assert.notEqual(createdRow.tokenHash, urlToken);
    assert.equal(res.expiresInMinutes, PASSWORD_RESET_EXPIRY_MINUTES);
    assert.equal(res.email, 'aa***@school.edu');
    assert.equal('token' in res, false);
    assert.equal('resetUrl' in res, false);

    // Roll back token row if send fails
    let deletedId = null;
    prisma.passwordResetToken.delete = async ({ where }) => {
      deletedId = where.id;
      return {};
    };
    await assert.rejects(
      () =>
        requestUserPasswordReset({
          actorUser: { userId: 'admin-1', role: 'ADMIN', schoolId: 'sch-1' },
          targetUserId: 'student-1',
          now,
          sendResetEmailFn: async () => ({
            providerMessageId: null,
            providerStatus: 'failed',
            error: { code: 'RESEND_NOT_CONFIGURED', message: 'missing', retryable: false },
          }),
        }),
      (err) => err.statusCode === 503 && err.code === 'EMAIL_SERVICE_UNAVAILABLE'
    );
    assert.equal(deletedId, 'tok-new-1');
  } finally {
    prisma.user.findFirst = origFindFirst;
    prisma.user.findUnique = origFindUnique;
    prisma.passwordResetToken.findFirst = origTokenFindFirst;
    prisma.passwordResetToken.delete = origTokenDelete;
    prisma.$transaction = origTx;
  }
});

test('validatePasswordResetToken rejects invalid/used/expired links immediately and accepts valid token', async () => {
  const origFindUnique = prisma.passwordResetToken.findUnique;
  const now = new Date('2026-12-28T19:45:00.000Z');
  const rawToken = 'valid_opaque_reset_token_1234567890';

  try {
    // Missing/unknown token
    prisma.passwordResetToken.findUnique = async () => null;
    await assert.rejects(
      () => validatePasswordResetToken({ token: rawToken, now }),
      (err) => err.statusCode === 400 && err.code === 'TOKEN_INVALID'
    );

    // Already used
    prisma.passwordResetToken.findUnique = async () => ({
      id: 'tok-1',
      usedAt: new Date(now.getTime() - 60000),
      expiresAt: new Date(now.getTime() + 600000),
      issuedAt: new Date(now.getTime() - 120000),
      user: { name: 'Aarav', erpId: '660010', email: 'aarav@school.edu', isArchived: false, school: { name: 'Sunrise High', isArchived: false } },
    });
    await assert.rejects(
      () => validatePasswordResetToken({ token: rawToken, now }),
      (err) => err.statusCode === 400 && err.code === 'TOKEN_USED'
    );

    // Expired
    prisma.passwordResetToken.findUnique = async () => ({
      id: 'tok-1',
      usedAt: null,
      expiresAt: new Date(now.getTime() - 1000),
      issuedAt: new Date(now.getTime() - 1800000),
      user: { name: 'Aarav', erpId: '660010', email: 'aarav@school.edu', isArchived: false, school: { name: 'Sunrise High', isArchived: false } },
    });
    await assert.rejects(
      () => validatePasswordResetToken({ token: rawToken, now }),
      (err) => err.statusCode === 400 && err.code === 'TOKEN_EXPIRED'
    );

    // Valid
    prisma.passwordResetToken.findUnique = async ({ where }) => {
      assert.equal(where.tokenHash, hashResetToken(rawToken));
      return {
        id: 'tok-1',
        usedAt: null,
        expiresAt: new Date(now.getTime() + 600000),
        issuedAt: new Date(now.getTime() - 120000),
        user: {
          name: 'Aarav',
          erpId: '660010',
          email: 'aarav@school.edu',
          isArchived: false,
          school: { name: 'Sunrise High', isArchived: false, settings: { themeColor: '#2563eb' } },
        },
      };
    };
    const res = await validatePasswordResetToken({ token: rawToken, now });
    assert.equal(res.valid, true);
    assert.equal(res.user.name, 'Aarav');
    assert.equal(res.user.emailMasked, 'aa***@school.edu');
  } finally {
    prisma.passwordResetToken.findUnique = origFindUnique;
  }
});

test('confirmPasswordReset atomically consumes token and hashes new password', async () => {
  const origFindUnique = prisma.passwordResetToken.findUnique;
  const origTx = prisma.$transaction;
  const origOutboxCreate = prisma.notificationOutbox.create;
  const now = new Date('2026-12-28T19:45:00.000Z');
  const rawToken = 'valid_opaque_reset_token_9876543210';

  try {
    prisma.notificationOutbox.create = async () => ({ id: 'outbox-1' });
    prisma.passwordResetToken.findUnique = async () => ({
      id: 'tok-1',
      usedAt: null,
      expiresAt: new Date(now.getTime() + 600000),
      issuedAt: new Date(now.getTime() - 60000),
      user: { id: 'student-1', role: 'STUDENT', schoolId: 'sch-1', isArchived: false, school: { isArchived: false } },
    });

    let claimed = false;
    let savedHash = null;
    prisma.$transaction = async (fn) =>
      fn({
        passwordResetToken: {
          updateMany: async () => {
            claimed = true;
            return { count: 1 };
          },
          deleteMany: async () => ({ count: 0 }),
        },
        user: {
          update: async ({ data }) => {
            savedHash = data.passwordHash;
            return {};
          },
        },
      });

    const res = await confirmPasswordReset({ token: rawToken, password: 'newStrongPassword1', now });
    assert.equal(claimed, true);
    assert.ok(savedHash && (await bcrypt.compare('newStrongPassword1', savedHash)));
    assert.match(res.message, /reset successfully/i);
  } finally {
    prisma.passwordResetToken.findUnique = origFindUnique;
    prisma.$transaction = origTx;
    prisma.notificationOutbox.create = origOutboxCreate;
  }
});

test('self-service password reset routes are mounted and enforce missing-email warning and shared security logic', async () => {
  const selfResetLayer = userRouter.stack.find(
    (l) => l.route?.path === '/me/password-reset' && l.route.methods.post
  );
  const getByIdIdx = userRouter.stack.findIndex(
    (l) => l.route?.path === '/:userId' && l.route.methods.get
  );
  const selfResetIdx = userRouter.stack.findIndex(
    (l) => l.route?.path === '/me/password-reset' && l.route.methods.post
  );
  assert.ok(selfResetLayer, 'POST /users/me/password-reset should be mounted');
  assert.ok(selfResetIdx < getByIdIdx, '/me/password-reset must be mounted before /:userId');
  assert.equal(
    selfResetLayer.route.stack.some((s) => s.handle?.toString().includes('Access forbidden')),
    false,
    '/me/password-reset must be accessible to all authenticated roles'
  );

  const forgotLayer = authRouter.stack.find(
    (l) => l.route?.path === '/forgot-password' && l.route.methods.post
  );
  assert.ok(forgotLayer, 'POST /auth/forgot-password should be mounted');
  assert.equal(forgotPasswordSchema.safeParse({ erpId: '660010' }).success, true);
  assert.equal(forgotPasswordSchema.safeParse({ erpId: '' }).success, false);

  const origFindUnique = prisma.user.findUnique;
  const origFindMany = prisma.user.findMany;
  const origTokenFindFirst = prisma.passwordResetToken.findFirst;
  const origTx = prisma.$transaction;

  try {
    // Logged-in self-service with no email -> EMAIL_NOT_SET warning
    prisma.user.findUnique = async () => ({
      id: 'teacher-1',
      name: 'Meera',
      erpId: '660003',
      email: null,
      role: 'TEACHER',
      schoolId: 'sch-1',
      isPrimary: false,
      isActive: true,
      isArchived: false,
      school: { name: 'Sunrise High', isArchived: false, settings: null },
    });

    await assert.rejects(
      () => requestSelfPasswordReset({ actorUser: { userId: 'teacher-1', role: 'TEACHER', schoolId: 'sch-1' } }),
      (err) => err.statusCode === 400 && err.code === 'EMAIL_NOT_SET'
    );

    // Forgot-password ambiguous ERP ID -> SCHOOL_ID_REQUIRED
    prisma.user.findMany = async () => [
      { id: 'u1', email: 'a@x.com' },
      { id: 'u2', email: 'b@y.com' },
    ];
    await assert.rejects(
      () => requestForgotPasswordReset({ erpId: '100001' }),
      (err) => err.statusCode === 400 && err.code === 'SCHOOL_ID_REQUIRED'
    );

    // Forgot-password nonexistent ERP ID -> generic 200 (no leak)
    prisma.user.findMany = async () => [];
    const unknownRes = await requestForgotPasswordReset({ erpId: '999999' });
    assert.match(unknownRes.message, /if an account with that erp id exists/i);

    // Forgot-password user without email -> EMAIL_NOT_SET warning
    prisma.user.findMany = async () => [
      {
        id: 'student-2',
        name: 'Kabir',
        erpId: '660020',
        email: '',
        role: 'STUDENT',
        schoolId: 'sch-1',
        isPrimary: false,
        isActive: true,
        isArchived: false,
        school: { name: 'Sunrise High', isArchived: false, settings: null },
      },
    ];
    await assert.rejects(
      () => requestForgotPasswordReset({ erpId: '660020' }),
      (err) => err.statusCode === 400 && err.code === 'EMAIL_NOT_SET'
    );

    // Forgot-password happy path sends reset link and does not leak token or email
    const now = new Date('2026-12-28T20:00:00.000Z');
    prisma.user.findMany = async () => [
      {
        id: 'student-2',
        name: 'Kabir',
        erpId: '660020',
        email: 'kabir@school.edu',
        role: 'STUDENT',
        schoolId: 'sch-1',
        isPrimary: false,
        isActive: true,
        isArchived: false,
        school: { name: 'Sunrise High', isArchived: false, settings: null },
      },
    ];
    prisma.passwordResetToken.findFirst = async () => null;
    let sentPayload = null;
    prisma.$transaction = async (fn) =>
      fn({
        passwordResetToken: {
          deleteMany: async () => ({ count: 0 }),
          create: async ({ data }) => ({ id: 'tok-forgot-1', ...data }),
        },
      });

    const okRes = await requestForgotPasswordReset({
      erpId: '660020',
      now,
      sendResetEmailFn: async (payload) => {
        sentPayload = payload;
        return { providerMessageId: 'msg-forgot', providerStatus: 'accepted', error: null };
      },
    });
    assert.ok(sentPayload?.resetUrl?.includes('/reset-password?token='));
    assert.equal(sentPayload.requestedByRole, 'SELF');
    assert.equal('email' in okRes, false);
    assert.equal('token' in okRes, false);
  } finally {
    prisma.user.findUnique = origFindUnique;
    prisma.user.findMany = origFindMany;
    prisma.passwordResetToken.findFirst = origTokenFindFirst;
    prisma.$transaction = origTx;
  }
});
