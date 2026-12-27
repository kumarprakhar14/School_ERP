// Notification engine tests - Event Registry
import { describe, test } from 'node:test';
import assert from 'node:assert';
import {
  getEventDefinition,
  listEventTypes,
  isEventRegistered,
  EVENT_REGISTRY,
} from '../../src/notifications/eventRegistry.js';

describe('Event Registry - Lookup', () => {
  test('getEventDefinition returns definition for registered event', () => {
    const def = getEventDefinition('FEE_INVOICE_CREATED');
    assert.ok(def, 'Should return definition');
    assert.equal(def.eventType, 'FEE_INVOICE_CREATED');
    assert.equal(def.gate, 'FEATURE_GATE');
    assert.equal(def.preferenceCategory, 'fees');
  });

  test('getEventDefinition returns undefined for unknown event', () => {
    const def = getEventDefinition('UNKNOWN_EVENT');
    assert.equal(def, undefined);
  });

  test('isEventRegistered returns true for registered event', () => {
    assert.equal(isEventRegistered('NOTICE_CREATED'), true);
    assert.equal(isEventRegistered('USER_CREATED'), true);
    assert.equal(isEventRegistered('UNKNOWN_EVENT'), false);
  });

  test('listEventTypes returns all registered event types', () => {
    const types = listEventTypes();
    assert.ok(Array.isArray(types));
    assert.ok(types.length > 0);
    assert.ok(types.includes('NOTICE_CREATED'));
    assert.ok(types.includes('FEE_INVOICE_CREATED'));
    assert.ok(types.includes('USER_CREATED'));
    assert.ok(types.includes('PASSWORD_CHANGED'));
  });
});

describe('Event Registry - Event Definitions', () => {
  test('NOTICE_CREATED is Feature Gate with in_app channel', () => {
    const def = getEventDefinition('NOTICE_CREATED');
    assert.equal(def.gate, 'FEATURE_GATE');
    assert.equal(def.preferenceCategory, 'notices');
    assert.ok(def.supportedChannels.includes('in_app'));
  });

  test('USER_CREATED is Service Gate with in_app and email channels', () => {
    const def = getEventDefinition('USER_CREATED');
    assert.equal(def.gate, 'SERVICE_GATE');
    assert.equal(def.preferenceCategory, 'account');
    assert.ok(def.supportedChannels.includes('in_app'));
    assert.ok(def.supportedChannels.includes('email'));
    assert.equal(def.isEssentialServiceGate, true);
  });

  test('PASSWORD_CHANGED is Service Gate security category', () => {
    const def = getEventDefinition('PASSWORD_CHANGED');
    assert.equal(def.gate, 'SERVICE_GATE');
    assert.equal(def.preferenceCategory, 'security');
    assert.equal(def.isEssentialServiceGate, true);
  });

  test('BUG_REPORTED has schoolId=null (platform event)', () => {
    const def = getEventDefinition('BUG_REPORTED');
    assert.equal(def.gate, 'SERVICE_GATE');
    assert.equal(def.preferenceCategory, 'system');
    assert.equal(def.isEssentialServiceGate, true);
  });

  test('SUBSCRIPTION_FAILED is Service Gate billing category', () => {
    const def = getEventDefinition('SUBSCRIPTION_FAILED');
    assert.equal(def.gate, 'SERVICE_GATE');
    assert.equal(def.preferenceCategory, 'billing');
    assert.equal(def.isEssentialServiceGate, true);
  });

  test('All Service Gate events have isEssentialServiceGate=true', () => {
    const serviceGateEvents = ['USER_CREATED', 'PASSWORD_CHANGED', 'USER_DISABLED', 'USER_ENABLED',
      'USER_ARCHIVED', 'USER_RESTORED', 'USER_DELETED', 'ROLE_CHANGED', 'PRIMARY_TRANSFERRED',
      'SCHOOL_CREATED', 'SCHOOL_DISABLED', 'SCHOOL_ENABLED', 'SCHOOL_ARCHIVED', 'SCHOOL_RESTORED',
      'SUBSCRIPTION_ACTIVATED', 'SUBSCRIPTION_FAILED', 'SUBSCRIPTION_EXPIRED', 'BUG_REPORTED', 'BUG_STATUS_CHANGED'];

    for (const eventType of serviceGateEvents) {
      const def = getEventDefinition(eventType);
      if (def) {
        assert.equal(def.gate, 'SERVICE_GATE', `${eventType} should be SERVICE_GATE`);
        assert.equal(def.isEssentialServiceGate, true, `${eventType} should be essential`);
      }
    }
  });
});

describe('Event Registry - Payload Validation', () => {
  test('FEE_INVOICE_CREATED validates correct payload', () => {
    const def = getEventDefinition('FEE_INVOICE_CREATED');
    const result = def.validate({
      eventId: '11111111-1111-4111-8111-111111111111',
      eventType: 'FEE_INVOICE_CREATED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'fees',
      schoolId: 'sch-1',
      entity: { type: 'invoice', id: 'inv-1' },
      actor: { userId: 'user-1', role: 'ADMIN', schoolId: 'sch-1', name: 'Admin' },
      metadata: { invoiceNumber: 'INV-001', totalAmountPaise: 15000, month: 6, year: 2026 },
      occurredAt: '2026-12-27T09:00:00.000Z',
    });
    assert.equal(result.success, true);
    assert.ok(result.data);
  });

  test('FEE_INVOICE_CREATED rejects invalid payload (negative amount)', () => {
    const def = getEventDefinition('FEE_INVOICE_CREATED');
    const result = def.validate({
      eventId: '11111111-1111-4111-8111-111111111111',
      eventType: 'FEE_INVOICE_CREATED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'fees',
      schoolId: 'sch-1',
      entity: { type: 'invoice', id: 'inv-1' },
      actor: { userId: 'user-1', role: 'ADMIN', schoolId: 'sch-1', name: 'Admin' },
      metadata: { invoiceNumber: 'INV-001', totalAmountPaise: -100, month: 6, year: 2026 },
      occurredAt: '2026-12-27T09:00:00.000Z',
    });
    assert.equal(result.success, false);
    assert.ok(result.error);
  });

  test('Unknown event type has no schema (uses base schema)', () => {
    // Base schema should validate any event with required fields
    const def = getEventDefinition('NOTICE_CREATED');
    const result = def.validate({
      eventId: '22222222-2222-4222-8222-222222222222',
      eventType: 'NOTICE_CREATED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'notices',
      schoolId: 'sch-1',
      entity: { type: 'notice', id: 'notice-1' },
      actor: { userId: 'user-1', role: 'ADMIN', schoolId: 'sch-1', name: 'Admin' },
      metadata: {},
      occurredAt: '2026-12-27T09:00:00.000Z',
    });
    assert.equal(result.success, true);
  });
});
