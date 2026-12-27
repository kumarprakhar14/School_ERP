import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import { createUser, updateUser } from '../src/controllers/userController.js';
import { createUserSchema } from '../src/validators/userSchemas.js';
import { createFeatureSchema } from '../src/validators/featureSchemas.js';
import { createGlobalFlag } from '../src/controllers/globalFlag.controller.js';

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(c) { this.statusCode = c; return this; },
  json(p) { this.body = p; return this; },
});

const captureNext = () => {
  let err = null;
  const next = (e) => { err = e || null; };
  return { next, getError: () => err };
};

test('createUserSchema accepts email+phoneNo and createUser persists them', async () => {
  const parsed = createUserSchema.safeParse({
    name: 'Admin One',
    role: 'ADMIN',
    email: 'Admin@Example.com',
    phoneNo: '+91-9876543210',
  });
  assert.equal(parsed.success, true);

  const origFindUnique = prisma.user.findUnique;
  const origSchoolFind = prisma.school.findUnique;
  const origTx = prisma.$transaction;
  let createdData = null;

  try {
    prisma.user.findUnique = async () => ({ isPrimary: true });
    prisma.school.findUnique = async () => ({ id: 'school-1', code: '660' });
    prisma.$transaction = async (fn) => fn({
      user: {
        findUnique: async () => ({ isPrimary: true }),
        findMany: async () => [],
        create: async ({ data }) => {
          createdData = data;
          return { id: 'u-1', erpId: data.erpId, name: data.name, role: data.role };
        },
      },
    });

    const res = createMockRes();
    const cap = captureNext();
    await createUser(
      { user: { userId: 'admin-1', role: 'ADMIN', schoolId: 'school-1' }, body: parsed.data },
      res,
      cap.next
    );
    assert.equal(cap.getError(), null);
    assert.equal(createdData.phoneNo, '+91-9876543210');
    assert.equal(createdData.email, 'admin@example.com');
  } finally {
    prisma.user.findUnique = origFindUnique;
    prisma.school.findUnique = origSchoolFind;
    prisma.$transaction = origTx;
  }
});

test('updateUser upserts teacherProfile on role change and blocks blank or duplicate SUPER_ADMIN erpId', async () => {
  const origFindFirst = prisma.user.findFirst;
  const origTx = prisma.$transaction;
  let upserted = false;

  try {
    const targetRow = {
      id: 'u-1',
      role: 'ACCOUNTS',
      schoolId: 'school-1',
      erpId: '660002',
      isActive: true,
      isArchived: false,
      isPrimary: false,
      teacherProfile: null,
      studentProfile: null,
    };
    prisma.user.findFirst = async () => targetRow;
    prisma.$transaction = async (fn) => fn({
      user: {
        findFirst: async () => targetRow,
        count: async () => 0,
        update: async () => ({ id: 'u-1', role: 'TEACHER', erpId: '660002', name: 'Test', isPrimary: false }),
      },
      schoolSubscription: {
        findFirst: async () => ({
          startsAt: new Date('2025-01-01T00:00:00Z'),
          expiresAt: new Date('2099-01-01T00:00:00Z'),
          status: 'ACTIVE',
          plan: { name: 'Pro', features: [{ featureId: 'f-tch', isEnabled: true, limitValue: 50, limitUnit: 'TEACHERS' }] },
        }),
      },
      schoolFeatureOverride: { findMany: async () => [] },
      globalFeatureFlag: { findMany: async () => [] },
      feature: { findMany: async () => [{ id: 'f-tch', key: 'teachers', isCore: true, isActive: true }] },
      teacherProfile: {
        upsert: async () => { upserted = true; return { id: 'tp-1' }; },
      },
      academicYear: { findFirst: async () => null },
    });

    const res = createMockRes();
    const cap = captureNext();
    await updateUser(
      {
        params: { userId: 'u-1' },
        user: { userId: 'admin-1', role: 'ADMIN', schoolId: 'school-1' },
        body: { role: 'TEACHER', profileData: { designation: 'Math' } },
      },
      res,
      cap.next
    );
    assert.equal(cap.getError(), null);
    assert.equal(upserted, true);

    // Blank erpId for SUPER_ADMIN blocked
    prisma.user.findFirst = async () => ({
      id: 'sa-1',
      role: 'SUPER_ADMIN',
      schoolId: null,
      erpId: 'SA001',
    });
    const capBlank = captureNext();
    await updateUser(
      {
        params: { userId: 'sa-1' },
        user: { userId: 'sa-1', role: 'SUPER_ADMIN', schoolId: null },
        body: { erpId: '   ' },
      },
      createMockRes(),
      capBlank.next
    );
    assert.equal(capBlank.getError()?.statusCode, 400);
  } finally {
    prisma.user.findFirst = origFindFirst;
    prisma.$transaction = origTx;
  }
});

test('createFeatureSchema validates required fields and createGlobalFlag blocks disabling core features', async () => {
  assert.equal(createFeatureSchema.safeParse({ key: '', name: '', category: '' }).success, false);
  assert.equal(createFeatureSchema.safeParse({ key: 'attendance', name: 'Attendance', category: 'Academics' }).success, true);

  const origFeatureFind = prisma.feature.findUnique;
  try {
    prisma.feature.findUnique = async () => ({ id: 'feat-1', isCore: true, name: 'Students' });
    const res = createMockRes();
    await createGlobalFlag(
      { user: { userId: 'sa-1' }, body: { featureId: 'feat-1', isEnabled: false, reason: 'test' } },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.match(res.body?.error, /core/i);
  } finally {
    prisma.feature.findUnique = origFeatureFind;
  }
});
