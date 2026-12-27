// Notification engine tests - Channel Dispatcher
import { describe, test } from 'node:test';
import assert from 'node:assert';
import { dispatchDeliveries, registerChannelAdapter, ADAPTER_REGISTRY } from '../../src/notifications/dispatcher.js';

describe('Dispatcher - Adapter Registry', () => {
  test('ADAPTER_REGISTRY has email adapter pre-registered', () => {
    assert.ok(ADAPTER_REGISTRY['email'], 'Email adapter should be pre-registered');
  });

  test('registerChannelAdapter adds adapter', () => {
    const fakeAdapter = async () => ({ status: 'SENT' });
    registerChannelAdapter('test_channel', fakeAdapter);
    assert.equal(ADAPTER_REGISTRY['test_channel'], fakeAdapter);
    // Clean up
    delete ADAPTER_REGISTRY['test_channel'];
  });
});

describe('Dispatcher - Delivery Execution', () => {
  test('dispatches to registered adapter successfully', async () => {
    registerChannelAdapter('test_email', async () => ({ status: 'SENT', providerMessageId: 'msg-1' }));

    const results = await dispatchDeliveries({
      deliveries: [
        {
          recipient: { userId: 'user-1', schoolId: 'sch-1', role: 'STUDENT' },
          channel: 'test_email',
          event: { eventType: 'TEST_EVENT', gate: 'FEATURE_GATE', preferenceCategory: 'test', schoolId: 'sch-1' },
          school: { id: 'sch-1', name: 'Test School' },
          attemptNumber: 0,
        },
      ],
    });

    assert.equal(results.length, 1);
    assert.equal(results[0].channel, 'test_email');
    assert.equal(results[0].result.status, 'SENT');

    // Clean up
    delete ADAPTER_REGISTRY['test_email'];
  });

  test('handles missing adapter gracefully', async () => {
    const results = await dispatchDeliveries({
      deliveries: [
        {
          recipient: { userId: 'user-1', schoolId: 'sch-1', role: 'STUDENT' },
          channel: 'nonexistent_channel',
          event: { eventType: 'TEST_EVENT', gate: 'FEATURE_GATE', preferenceCategory: 'test', schoolId: 'sch-1' },
          school: { id: 'sch-1', name: 'Test School' },
          attemptNumber: 0,
        },
      ],
    });

    assert.equal(results.length, 1);
    assert.equal(results[0].result.status, 'FAILED');
    assert.ok(results[0].result.reason.includes('no_adapter_for_channel'));
  });

  test('executes channels in parallel - one failure does not block another', async () => {
    registerChannelAdapter('channel_a', async () => ({ status: 'SENT' }));
    registerChannelAdapter('channel_b', async () => { throw new Error('Channel B failed'); });

    const results = await dispatchDeliveries({
      deliveries: [
        {
          recipient: { userId: 'user-1', schoolId: 'sch-1', role: 'STUDENT' },
          channel: 'channel_a',
          event: { eventType: 'TEST_EVENT', gate: 'FEATURE_GATE', preferenceCategory: 'test', schoolId: 'sch-1' },
          school: { id: 'sch-1', name: 'Test School' },
          attemptNumber: 0,
        },
        {
          recipient: { userId: 'user-1', schoolId: 'sch-1', role: 'STUDENT' },
          channel: 'channel_b',
          event: { eventType: 'TEST_EVENT', gate: 'FEATURE_GATE', preferenceCategory: 'test', schoolId: 'sch-1' },
          school: { id: 'sch-1', name: 'Test School' },
          attemptNumber: 0,
        },
      ],
    });

    assert.equal(results.length, 2);
    const sent = results.find(r => r.channel === 'channel_a');
    const failed = results.find(r => r.channel === 'channel_b');
    assert.equal(sent.result.status, 'SENT');
    assert.equal(failed.result.status, 'FAILED');

    // Clean up
    delete ADAPTER_REGISTRY['channel_a'];
    delete ADAPTER_REGISTRY['channel_b'];
  });

  test('handles adapter throwing unhandled error', async () => {
    registerChannelAdapter('crash_channel', async () => { throw new Error('Unexpected crash'); });

    const results = await dispatchDeliveries({
      deliveries: [
        {
          recipient: { userId: 'user-1', schoolId: 'sch-1', role: 'STUDENT' },
          channel: 'crash_channel',
          event: { eventType: 'TEST_EVENT', gate: 'FEATURE_GATE', preferenceCategory: 'test', schoolId: 'sch-1' },
          school: { id: 'sch-1', name: 'Test School' },
          attemptNumber: 0,
        },
      ],
    });

    assert.equal(results.length, 1);
    assert.equal(results[0].result.status, 'FAILED');
    assert.ok(results[0].result.error.retryable === true);

    delete ADAPTER_REGISTRY['crash_channel'];
  });
});
