import test from 'node:test';
import assert from 'node:assert/strict';

import { generateNextErpId, generateBatchErpIds } from '../src/services/erpService.js';

test('generateNextErpId and generateBatchErpIds compare numeric suffixes rather than lexicographical order', async () => {
  const mockDb = {
    user: {
      findMany: async ({ where }) => {
        if (where.role === 'SUPER_ADMIN') {
          return [{ erpId: 'SA999' }, { erpId: 'SA1000' }, { erpId: 'SA002' }];
        }
        return [
          { erpId: '660001' },
          { erpId: '660999' },
          { erpId: '6601000' },
          { erpId: '660CUSTOM' },
        ];
      },
    },
  };

  const nextSa = await generateNextErpId(mockDb, null, null);
  assert.equal(nextSa, 'SA1001');

  const nextSchoolUser = await generateNextErpId(mockDb, 'school-1', '660');
  assert.equal(nextSchoolUser, '6601001');

  const batch = await generateBatchErpIds(mockDb, 'school-1', '660', 3);
  assert.deepEqual(batch, ['6601001', '6601002', '6601003']);
});
