// Notification engine tests - Outbox repository
import { describe, test } from 'node:test';
import assert from 'node:assert';
import {
  generateIdempotencyKey,
} from '../../src/notifications/outbox/repository.js';

describe('Outbox Repository - Idempotency Key Generation', () => {
  test('generateIdempotencyKey produces deterministic SHA-256 hash', () => {
    const key1 = generateIdempotencyKey('FEE_INVOICE_CREATED', 'invoice', 'inv-1', 0);
    const key2 = generateIdempotencyKey('FEE_INVOICE_CREATED', 'invoice', 'inv-1', 0);
    assert.equal(key1, key2, 'Same inputs should produce same key');
    assert.equal(key1.length, 64, 'SHA-256 hex digest should be 64 chars');
  });

  test('generateIdempotencyKey distinguishes sequence index', () => {
    const key1 = generateIdempotencyKey('FEE_INVOICE_CREATED', 'invoice', 'inv-1', 0);
    const key2 = generateIdempotencyKey('FEE_INVOICE_CREATED', 'invoice', 'inv-1', 1);
    assert.notEqual(key1, key2, 'Different sequence indexes should produce different keys');
  });

  test('generateIdempotencyKey distinguishes different entities', () => {
    const key1 = generateIdempotencyKey('FEE_INVOICE_CREATED', 'invoice', 'inv-1', 0);
    const key2 = generateIdempotencyKey('FEE_INVOICE_CREATED', 'invoice', 'inv-2', 0);
    assert.notEqual(key1, key2, 'Different entity IDs should produce different keys');
  });

  test('generateIdempotencyKey distinguishes different event types', () => {
    const key1 = generateIdempotencyKey('FEE_INVOICE_CREATED', 'invoice', 'inv-1', 0);
    const key2 = generateIdempotencyKey('FEE_PAYMENT_RECORDED', 'payment', 'inv-1', 0);
    assert.notEqual(key1, key2, 'Different event types should produce different keys');
  });
});
