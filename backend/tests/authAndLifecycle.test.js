import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

import prisma from '../src/utils/db.js';
import { login, refreshToken, logout } from '../src/controllers/authController.js';
import { authMiddleware } from '../src/middlewares/authMiddleware.js';
import { schoolValidityMiddleware, schoolActiveMiddleware } from '../src/middlewares/schoolMiddleware.js';
import { generateAccessToken, generateRefreshToken, computePasswordSignature } from '../src/utils/jwt.js';
import searchRouter from '../src/routes/search.routes.js';
import notificationRouter from '../src/routes/notification.routes.js';
import billingRouter from '../src/routes/billing.routes.js';
import authRouter from '../src/routes/auth.routes.js';

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(p) { this.body = p; return this; },
  };
  return res;
};

const captureNext = () => {
  let err = null;
  let called = false;
  const next = (e) => {
    called = true;
    err = e || null;
  };
  return { next, getError: () => err, wasCalled: () => called };
};

test('login verifies password before revealing disabled/archived account status and disambiguates by schoolId', async () => {
  const origFindFirst = prisma.user.findFirst;
  const origFindMany = prisma.user.findMany;
  const hash = await bcrypt.hash('correct-pass', 4);

  try {
    prisma.user.findMany = async () => [{
      id: 'u-1',
      name: 'Disabled User',
      role: 'TEACHER',
      schoolId: 'school-1',
      erpId: '660002',
      passwordHash: hash,
      isActive: false,
      isArchived: false,
      isPrimary: false,
      school: { name: 'Demo', code: '660', status: 'ACTIVE', isArchived: false, validUntil: new Date(Date.now() + 86400000), settings: null },
      studentProfile: null,
      teacherProfile: null,
    }];

    // Wrong password must return Invalid credentials (not Account is disabled)
    const capWrong = captureNext();
    await login({ body: { erpId: '660002', password: 'wrong-pass' } }, createMockRes(), capWrong.next);
    assert.equal(capWrong.getError()?.statusCode, 401);
    assert.equal(capWrong.getError()?.message, 'Invalid credentials');

    // Correct password then hits disabled check
    const capRight = captureNext();
    await login({ body: { erpId: '660002', password: 'correct-pass' } }, createMockRes(), capRight.next);
    assert.equal(capRight.getError()?.statusCode, 401);
    assert.match(capRight.getError()?.message, /disabled/i);

    // Explicit schoolId uses scoped lookup
    let capturedWhere = null;
    prisma.user.findFirst = async ({ where }) => {
      capturedWhere = where;
      return {
        id: 'u-2',
        name: 'Active User',
        role: 'ADMIN',
        schoolId: 'school-2',
        erpId: '660002',
        passwordHash: hash,
        isActive: true,
        isArchived: false,
        isPrimary: true,
        school: { name: 'Demo 2', code: '661', status: 'ACTIVE', isArchived: false, validUntil: new Date(Date.now() + 86400000), settings: null },
        studentProfile: null,
        teacherProfile: null,
      };
    };

    const resOk = createMockRes();
    const capOk = captureNext();
    await login({ body: { erpId: '660002', password: 'correct-pass', schoolId: 'school-2' } }, resOk, capOk.next);
    assert.equal(capOk.getError(), null);
    assert.deepEqual(capturedWhere, { erpId: '660002', schoolId: 'school-2' });
    assert.ok(resOk.body?.token);
    assert.ok(resOk.body?.refreshToken);
  } finally {
    prisma.user.findFirst = origFindFirst;
    prisma.user.findMany = origFindMany;
  }
});

test('refreshToken uses authoritative DB role/schoolId, rejects INACTIVE schools, and rotates/revokes JTIs', async () => {
  const origFindUnique = prisma.user.findUnique;
  const hash = 'fake-hash-123';
  const pwSig = computePasswordSignature(hash);

  try {
    // Token claims TEACHER in school-old, DB says ADMIN in school-new
    const rt = generateRefreshToken('u-1', 'school-old', 'TEACHER', { pwSig });

    prisma.user.findUnique = async () => ({
      id: 'u-1',
      role: 'ADMIN',
      schoolId: 'school-new',
      passwordHash: hash,
      isActive: true,
      isArchived: false,
      school: { status: 'ACTIVE', isArchived: false, validUntil: new Date(Date.now() + 86400000) },
    });

    const res1 = createMockRes();
    await refreshToken({ body: { refreshToken: rt } }, res1, () => {});
    assert.equal(res1.statusCode, 200);
    assert.ok(res1.body?.token);
    assert.ok(res1.body?.refreshToken);

    // Decode issued access token payload (base64url) to verify DB role/schoolId
    const payload = JSON.parse(Buffer.from(res1.body.token.split('.')[1], 'base64url').toString());
    assert.equal(payload.role, 'ADMIN');
    assert.equal(payload.schoolId, 'school-new');

    // Reusing old refresh token must fail (rotation)
    const resReuse = createMockRes();
    await refreshToken({ body: { refreshToken: rt } }, resReuse, () => {});
    assert.equal(resReuse.statusCode, 401);
    assert.equal(resReuse.body?.code, 'TOKEN_REVOKED');

    // Logout revokes the rotated refresh token
    await logout({ body: { refreshToken: res1.body.refreshToken } }, createMockRes(), () => {});
    const resAfterLogout = createMockRes();
    await refreshToken({ body: { refreshToken: res1.body.refreshToken } }, resAfterLogout, () => {});
    assert.equal(resAfterLogout.statusCode, 401);

    // INACTIVE school is rejected on refresh
    const rt2 = generateRefreshToken('u-1', 'school-new', 'ADMIN', { pwSig });
    prisma.user.findUnique = async () => ({
      id: 'u-1',
      role: 'ADMIN',
      schoolId: 'school-new',
      passwordHash: hash,
      isActive: true,
      isArchived: false,
      school: { status: 'INACTIVE', isArchived: false, validUntil: new Date(Date.now() + 86400000) },
    });
    const resInactive = createMockRes();
    await refreshToken({ body: { refreshToken: rt2 } }, resInactive, () => {});
    assert.equal(resInactive.statusCode, 401);
    assert.equal(resInactive.body?.code, 'SCHOOL_INACTIVE');
  } finally {
    prisma.user.findUnique = origFindUnique;
  }
});

test('authMiddleware and school middlewares enforce DB role, INACTIVE/archived schools, and billing renewal bypass', async () => {
  const origUserFind = prisma.user.findUnique;
  const origSchoolFind = prisma.school.findUnique;

  try {
    const token = generateAccessToken('u-1', 'school-old', 'ADMIN');
    prisma.user.findUnique = async () => ({
      id: 'u-1',
      role: 'TEACHER',
      schoolId: 'school-real',
      isActive: true,
      isArchived: false,
      school: { name: 'Real School', status: 'ACTIVE', isArchived: false },
    });

    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = createMockRes();
    const cap = captureNext();
    await authMiddleware(req, res, cap.next);
    assert.equal(cap.wasCalled(), true);
    assert.equal(req.user.role, 'TEACHER');
    assert.equal(req.user.schoolId, 'school-real');

    // Archived school rejected at authMiddleware
    prisma.user.findUnique = async () => ({
      id: 'u-1',
      role: 'TEACHER',
      schoolId: 'school-real',
      isActive: true,
      isArchived: false,
      school: { name: 'Real School', status: 'ACTIVE', isArchived: true },
    });
    const resArch = createMockRes();
    await authMiddleware({ headers: { authorization: `Bearer ${token}` } }, resArch, () => {});
    assert.equal(resArch.statusCode, 401);
    assert.equal(resArch.body?.code, 'SCHOOL_ARCHIVED');

    // schoolValidityMiddleware rejects INACTIVE
    prisma.school.findUnique = async () => ({
      validUntil: new Date(Date.now() + 86400000),
      status: 'INACTIVE',
      isArchived: false,
    });
    const resVal = createMockRes();
    await schoolValidityMiddleware({ user: { role: 'ADMIN', schoolId: 'school-real' } }, resVal, () => {});
    assert.equal(resVal.statusCode, 401);
    assert.equal(resVal.body?.code, 'SCHOOL_INACTIVE');

    // schoolActiveMiddleware allows expired ADMIN so they can renew billing, while blocking INACTIVE
    prisma.school.findUnique = async () => ({
      validUntil: new Date(Date.now() - 86400000),
      status: 'ACTIVE',
      isArchived: false,
    });
    const capBill = captureNext();
    await schoolActiveMiddleware({ user: { role: 'ADMIN', schoolId: 'school-real' } }, createMockRes(), capBill.next);
    assert.equal(capBill.wasCalled(), true);

    // Verify route mounting
    assert.ok(searchRouter.stack.some((l) => l.handle === schoolValidityMiddleware));
    assert.ok(notificationRouter.stack.some((l) => l.handle === schoolValidityMiddleware));
    assert.ok(billingRouter.stack.some((l) => l.handle === schoolActiveMiddleware));
    assert.ok(authRouter.stack.some((l) => l.route?.path === '/logout'));
  } finally {
    prisma.user.findUnique = origUserFind;
    prisma.school.findUnique = origSchoolFind;
  }
});
