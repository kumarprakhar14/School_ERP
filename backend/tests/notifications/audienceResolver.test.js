// Notification engine tests - Audience Resolver
import { describe, test } from 'node:test';
import assert from 'node:assert';
import { resolveAudience } from '../../src/notifications/audienceResolver.js';

// Mock prisma
const mockPrisma = {
  user: {
    findUnique: null,
    findMany: null,
  },
  studentProfile: {
    findMany: null,
  },
  feeInvoice: {
    findUnique: null,
  },
  payment: {
    findUnique: null,
  },
  notice: {
    findUnique: null,
  },
  bugReport: {
    findUnique: null,
  },
};

// We need to inject the mock. Since the module imports prisma directly,
// we'll test the exported functions by mocking the module.
// For simplicity, test that resolveAudience dispatches correctly.

describe('Audience Resolver - Dispatch', () => {
  test('resolveAudience with unknown strategy returns empty array', async () => {
    const result = await resolveAudience({ strategy: 'unknownStrategy', params: {}, schoolId: 'sch-1' });
    assert.equal(result.length, 0);
  });

  test('resolveAudience with singleUser and no userId returns empty', async () => {
    const result = await resolveAudience({ strategy: 'singleUser', params: {}, schoolId: 'sch-1' });
    assert.equal(result.length, 0);
  });

  test('resolveAudience with schoolByRoles and no schoolId returns empty', async () => {
    const result = await resolveAudience({ strategy: 'schoolByRoles', params: { roles: ['ADMIN'] }, schoolId: null });
    assert.equal(result.length, 0);
  });

  test('resolveAudience with sectionStudents and no sectionId returns empty', async () => {
    const result = await resolveAudience({ strategy: 'sectionStudents', params: {}, schoolId: 'sch-1' });
    assert.equal(result.length, 0);
  });

  test('resolveAudience with entityAssociated and no entity type returns empty', async () => {
    const result = await resolveAudience({ strategy: 'entityAssociated', params: {}, schoolId: 'sch-1' });
    assert.equal(result.length, 0);
  });

  test('resolveAudience with configurableGroup and no schoolId returns empty', async () => {
    const result = await resolveAudience({ strategy: 'configurableGroup', params: { groupKey: 'billing_team' }, schoolId: null });
    assert.equal(result.length, 0);
  });
});
