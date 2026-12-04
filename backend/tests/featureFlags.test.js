import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluateAccess, resolveAllFeatures } from '../src/services/featureEvaluator.js';
import { loadFeatureContext, ACTIVE_SUBSCRIPTION_STATUSES } from '../src/services/featureContextLoader.js';
import { requireFeature } from '../src/middlewares/feature.middleware.js';

const NOW = new Date('2026-06-01T12:00:00.000Z');
const FUTURE = new Date('2026-07-01T12:00:00.000Z');
const PAST = new Date('2026-05-01T12:00:00.000Z');

const baseFeatures = [
  { id: 'f-att', key: 'attendance', name: 'Attendance', isCore: false, isActive: true },
  { id: 'f-fee', key: 'fees', name: 'Fees', isCore: false, isActive: true },
  { id: 'f-core', key: 'dashboard', name: 'Dashboard', isCore: true, isActive: true },
  { id: 'f-off', key: 'legacy', name: 'Legacy', isCore: false, isActive: false },
];

const makeContext = (overrides = {}) => ({
  schoolId: 'school-1',
  activeSubscription: {
    id: 'sub-1',
    status: 'ACTIVE',
    plan: { id: 'plan-1', name: 'Starter' },
  },
  plan: { id: 'plan-1', name: 'Starter' },
  planFeatures: [
    { featureId: 'f-att', isEnabled: true, limitValue: 500, limitUnit: 'STUDENTS' },
    { featureId: 'f-fee', isEnabled: false, limitValue: null, limitUnit: null },
  ],
  schoolOverrides: [],
  globalFlags: [],
  allSystemFeatures: baseFeatures,
  ...overrides,
});

test('evaluateAccess rejects unknown or inactive features', () => {
  const ctx = makeContext();
  assert.equal(evaluateAccess(ctx, 'missing', NOW).code, 'FEATURE_NOT_FOUND');
  assert.equal(evaluateAccess(ctx, 'legacy', NOW).code, 'FEATURE_NOT_FOUND');
});

test('evaluateAccess honors GlobalFeatureFlag for both disable and force-enable', () => {
  const disabledCtx = makeContext({
    globalFlags: [{ featureId: 'f-att', isEnabled: false, isActive: true, reason: 'Maintenance' }],
  });
  const disabled = evaluateAccess(disabledCtx, 'attendance', NOW);
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.source, 'GLOBAL_FLAG');
  assert.equal(disabled.code, 'GLOBAL_DISABLED');

  // Force-enable should grant access even without a subscription
  const enabledCtx = makeContext({
    activeSubscription: null,
    planFeatures: [],
    globalFlags: [{ featureId: 'f-fee', isEnabled: true, isActive: true, reason: 'Promo weekend' }],
  });
  const enabled = evaluateAccess(enabledCtx, 'fees', NOW);
  assert.equal(enabled.enabled, true);
  assert.equal(enabled.source, 'GLOBAL_FLAG');
  assert.equal(enabled.code, 'GLOBAL_ENABLED');

  // Archived global flag must be ignored defensively
  const archivedFlagCtx = makeContext({
    globalFlags: [{ featureId: 'f-att', isEnabled: false, isActive: false, reason: 'Old flag' }],
  });
  const afterArchive = evaluateAccess(archivedFlagCtx, 'attendance', NOW);
  assert.equal(afterArchive.enabled, true);
  assert.equal(afterArchive.code, 'FEATURE_INCLUDED');
});

test('evaluateAccess ignores archived or expired overrides and inherits plan limitUnit', () => {
  const ctx = makeContext({
    schoolOverrides: [
      { featureId: 'f-att', isEnabled: false, isActive: false, expiresAt: FUTURE },
      { featureId: 'f-fee', isEnabled: true, isActive: true, expiresAt: PAST },
    ],
  });
  assert.equal(evaluateAccess(ctx, 'attendance', NOW).enabled, true);
  assert.equal(evaluateAccess(ctx, 'fees', NOW).enabled, false);

  const validOverrideCtx = makeContext({
    schoolOverrides: [
      { featureId: 'f-att', isEnabled: true, isActive: true, limitValue: 0, expiresAt: FUTURE },
    ],
  });
  const res = evaluateAccess(validOverrideCtx, 'attendance', NOW);
  assert.equal(res.enabled, true);
  assert.equal(res.source, 'SCHOOL_OVERRIDE');
  assert.deepEqual(res.limit, { value: 0, unit: 'STUDENTS' });
});

test('evaluateAccess guarantees core features remain enabled even without subscription or disabled override', () => {
  const ctx = makeContext({
    activeSubscription: null,
    planFeatures: [],
    schoolOverrides: [
      { featureId: 'f-core', isEnabled: false, isActive: true },
    ],
  });
  const res = evaluateAccess(ctx, 'dashboard', NOW);
  assert.equal(res.enabled, true);
  assert.equal(res.source, 'CORE');
  assert.equal(res.code, 'CORE_FEATURE');
});

test('evaluateAccess handles plan feature states and 0 limits', () => {
  const ctx = makeContext({
    planFeatures: [
      { featureId: 'f-att', isEnabled: true, limitValue: 0, limitUnit: 'STUDENTS' },
      { featureId: 'f-fee', isEnabled: false, limitValue: null, limitUnit: null },
    ],
  });

  const att = evaluateAccess(ctx, 'attendance', NOW);
  assert.equal(att.enabled, true);
  assert.deepEqual(att.limit, { value: 0, unit: 'STUDENTS' });

  const fee = evaluateAccess(ctx, 'fees', NOW);
  assert.equal(fee.enabled, false);
  assert.equal(fee.code, 'FEATURE_DISABLED_IN_PLAN');

  const noSub = evaluateAccess(makeContext({ activeSubscription: null }), 'attendance', NOW);
  assert.equal(noSub.enabled, false);
  assert.equal(noSub.code, 'NO_ACTIVE_SUBSCRIPTION');

  const all = resolveAllFeatures(ctx, NOW);
  assert.equal(Object.keys(all).length, baseFeatures.length);
  assert.equal(all.dashboard.enabled, true);
});

test('loadFeatureContext passes active, start-date, and status filters to Prisma queries', async () => {
  const recordedCalls = {};
  const mockDb = {
    schoolSubscription: {
      findFirst: async (args) => {
        recordedCalls.subscription = args;
        return null;
      },
    },
    schoolFeatureOverride: {
      findMany: async (args) => {
        recordedCalls.overrides = args;
        return [];
      },
    },
    globalFeatureFlag: {
      findMany: async (args) => {
        recordedCalls.globalFlags = args;
        return [];
      },
    },
    feature: {
      findMany: async (args) => {
        recordedCalls.features = args;
        return [];
      },
    },
  };

  await loadFeatureContext('school-123', { db: mockDb, now: NOW, bypassCache: true });

  assert.deepEqual(recordedCalls.subscription.where.status, { in: ACTIVE_SUBSCRIPTION_STATUSES });
  assert.deepEqual(recordedCalls.subscription.where.AND[0], { startsAt: { lte: NOW } });
  assert.equal(recordedCalls.overrides.where.isActive, true);
  assert.equal(recordedCalls.globalFlags.where.isActive, true);
  assert.equal(recordedCalls.features.where.isActive, true);
});

test('requireFeature enforces configuration, school context, and SUPER_ADMIN bypass', async () => {
  assert.throws(() => requireFeature(), /non-empty feature key/);

  const middleware = requireFeature('attendance');

  // SUPER_ADMIN without schoolId passes through
  let nextCalled = false;
  await middleware({ user: { role: 'SUPER_ADMIN', schoolId: null } }, {}, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);

  // Non-super-admin without schoolId gets 403 MISSING_SCHOOL_CONTEXT
  let statusCode = null;
  let jsonBody = null;
  await middleware(
    { user: { role: 'ADMIN', schoolId: null } },
    {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        jsonBody = body;
      },
    },
    () => {}
  );
  assert.equal(statusCode, 403);
  assert.equal(jsonBody.code, 'MISSING_SCHOOL_CONTEXT');
});
