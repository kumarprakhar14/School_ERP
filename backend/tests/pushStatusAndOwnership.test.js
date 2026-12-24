import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import { isSubscriptionOwnedByUser } from '../src/services/notificationService.js';
import { getSubscriptionStatus } from '../src/controllers/pushNotificationController.js';

test('isSubscriptionOwnedByUser returns true only when endpoint belongs to requesting user', async () => {
  const origFindUnique = prisma.pushSubscription.findUnique;

  try {
    prisma.pushSubscription.findUnique = async ({ where }) => {
      if (where.endpoint === 'https://fcm.googleapis.com/fcm/send/owned') {
        return { userId: 'user-a' };
      }
      if (where.endpoint === 'https://fcm.googleapis.com/fcm/send/other') {
        return { userId: 'user-b' };
      }
      return null;
    };

    assert.equal(await isSubscriptionOwnedByUser('user-a', 'https://fcm.googleapis.com/fcm/send/owned'), true);
    assert.equal(await isSubscriptionOwnedByUser('user-a', 'https://fcm.googleapis.com/fcm/send/other'), false);
    assert.equal(await isSubscriptionOwnedByUser('user-a', 'https://fcm.googleapis.com/fcm/send/missing'), false);
    assert.equal(await isSubscriptionOwnedByUser('', 'https://fcm.googleapis.com/fcm/send/owned'), false);
  } finally {
    prisma.pushSubscription.findUnique = origFindUnique;
  }
});

test('getSubscriptionStatus returns subscribed boolean without leaking owner identity', async () => {
  const origFindUnique = prisma.pushSubscription.findUnique;

  const invoke = async (userId, body) => {
    let statusCode = 200;
    let payload = null;
    const req = { user: { userId }, body };
    const res = {
      status(code) { statusCode = code; return this; },
      json(data) { payload = data; return this; },
    };
    let nextErr = null;
    await getSubscriptionStatus(req, res, (err) => { nextErr = err; });
    assert.equal(nextErr, null);
    return { statusCode, payload };
  };

  try {
    prisma.pushSubscription.findUnique = async ({ where }) =>
      where.endpoint === 'https://push.example/sub-a' ? { userId: 'user-a' } : null;

    const owned = await invoke('user-a', { endpoint: 'https://push.example/sub-a' });
    assert.equal(owned.statusCode, 200);
    assert.deepEqual(owned.payload, { subscribed: true });

    const other = await invoke('user-b', { endpoint: 'https://push.example/sub-a' });
    assert.equal(other.statusCode, 200);
    assert.deepEqual(other.payload, { subscribed: false });

    const missing = await invoke('user-a', {});
    assert.equal(missing.statusCode, 400);
  } finally {
    prisma.pushSubscription.findUnique = origFindUnique;
  }
});
