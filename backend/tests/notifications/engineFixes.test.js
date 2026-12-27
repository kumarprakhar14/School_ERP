// Regression tests for the notification-engine production-readiness fixes
// (2026-12-27): ESM crypto crash, email resolution, missing registry events,
// payload interpolation/validation, in-app adapter, delivery error handling.
import { describe, test } from 'node:test';
import assert from 'node:assert';
import { createHash } from 'node:crypto';

import {
  getEventDefinition,
  isEventRegistered,
  resolveAudienceParams,
} from '../../src/notifications/eventRegistry.js';
import {
  generateResendIdempotencyKey,
  deliverEmail,
} from '../../src/notifications/channels/emailAdapter.js';
import {
  buildInAppMessage,
} from '../../src/notifications/channels/inAppAdapter.js';
import { ADAPTER_REGISTRY } from '../../src/notifications/dispatcher.js';
import { serializeDeliveryError } from '../../src/notifications/deliveryRepository.js';
import { extractEmailAddress, resolveRecipientEmail } from '../../src/notifications/formatters.js';
import { layoutHtml, resolveEmailTemplate } from '../../src/notifications/templates/index.js';
import { renderEmailMessage } from '../../src/notifications/channels/emailAdapter.js';
import prisma from '../../src/utils/db.js';
import { notifyUser } from '../../src/services/notificationService.js';
import { initializeNotificationEngine } from '../../src/notifications/index.js';
import { processNotificationEvent, deliverChannelNotification } from '../../src/notifications/consumer.js';
import { _bypassesPreferences } from '../../src/services/notificationService.js';

describe('Fix: ESM crypto in emailAdapter', () => {
  test('generateResendIdempotencyKey does not throw and is deterministic', () => {
    const k1 = generateResendIdempotencyKey('evt-1', 'user-1', 'email', 0);
    const k2 = generateResendIdempotencyKey('evt-1', 'user-1', 'email', 0);
    assert.equal(k1, k2);
    assert.match(k1, /^resend_[0-9a-f]{64}$/);
    const expected = 'resend_' + createHash('sha256').update('evt-1|user-1|email|0').digest('hex').slice(0, 64);
    assert.equal(k1, expected);
  });
});

describe('Fix: recipient email resolution from dedicated email field', () => {
  test('extracts email from a free-form CSV contact cell (import helper)', () => {
    assert.equal(extractEmailAddress('9876543210, john.doe@school.edu'), 'john.doe@school.edu');
    assert.equal(extractEmailAddress('9876543210'), null);
    assert.equal(extractEmailAddress(null), null);
  });

  test('resolveRecipientEmail uses only the email field', () => {
    assert.equal(resolveRecipientEmail({ email: 'a@b.com', phoneNo: '98765' }), 'a@b.com');
    assert.equal(resolveRecipientEmail({ phoneNo: '98765' }), null);
    assert.equal(resolveRecipientEmail({ email: null }), null);
  });

  test('deliverEmail SKIPs (no provider call) when recipient has no email', async () => {
    const result = await deliverEmail({
      recipient: { userId: 'u1', phoneNo: '9876543210' },
      event: { eventId: 'e1', eventType: 'USER_CREATED', metadata: {}, actor: {}, occurredAt: new Date().toISOString() },
      school: { name: 'Test' },
      attemptNumber: 0,
    });
    assert.equal(result.status, 'SKIPPED');
    assert.equal(result.reason, 'no_email_address');
  });
});

describe('Fix: event registry completeness + payload validation', () => {
  const emittedByControllers = [
    'ACADEMIC_CALENDAR_OVERRIDE_CREATED', 'ACADEMIC_CALENDAR_OVERRIDE_UPDATED', 'ACADEMIC_CALENDAR_OVERRIDE_DELETED',
    'ASSIGNMENT_CREATED', 'ASSIGNMENT_SUBMITTED',
    'ATTENDANCE_MARKED', 'ATTENDANCE_LOCKED', 'ATTENDANCE_UNLOCKED', 'ATTENDANCE_SAVED',
    'BUG_REPORTED', 'BUG_STATUS_CHANGED',
    'CLASS_CREATED', 'SECTION_CREATED', 'SECTION_DELETED',
    'FEE_INVOICE_CREATED', 'FEE_INVOICE_DELETED', 'FEE_INVOICE_UPDATED',
    'FEE_PAYMENT_RECORDED', 'FEE_PAYMENT_UPDATED', 'FEE_PAYMENT_DELETED', 'FEE_PAYMENT_VERIFIED', 'FEE_UPI_PAYMENT_SUBMITTED',
    'NOTICE_CREATED', 'NOTICE_UPDATED', 'NOTICE_DELETED',
    'PASSWORD_CHANGED', 'PRIMARY_TRANSFERRED',
    'ROLE_CHANGED',
    'SCHOOL_CREATED', 'SCHOOL_DISABLED', 'SCHOOL_ENABLED', 'SCHOOL_ARCHIVED', 'SCHOOL_RESTORED',
    'SUBJECT_CREATED', 'SUBJECT_ARCHIVED',
    'TIMETABLE_ENTRY_CREATED', 'TIMETABLE_ENTRY_UPDATED', 'TIMETABLE_ENTRY_DELETED',
    'USER_CREATED', 'USER_DISABLED', 'USER_ENABLED', 'USER_ARCHIVED', 'USER_RESTORED', 'USER_DELETED',
  ];

  test('every controller-emitted event type is registered', () => {
    const missing = emittedByControllers.filter((t) => !isEventRegistered(t));
    assert.deepEqual(missing, [], `missing: ${missing.join(', ')}`);
  });

  test('controller-style payload validates (hash eventId, actor without name)', () => {
    const def = getEventDefinition('NOTICE_CREATED');
    const hash = createHash('sha256').update('x').digest('hex');
    const result = def.validate({
      eventId: hash,
      eventType: 'NOTICE_CREATED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'notices',
      schoolId: 'sch-1',
      entity: { type: 'notice', id: 'n1' },
      actor: { userId: 'u1', role: 'ADMIN', schoolId: 'sch-1' },
      metadata: { title: 'Hi' },
      occurredAt: '2026-12-27T09:00:00.000Z',
    });
    assert.equal(result.success, true, result.error);
  });

  test('BUG_REPORTED and SCHOOL_CREATED target platform admins', () => {
    assert.equal(getEventDefinition('BUG_REPORTED').audienceResolver.strategy, 'platformAdmins');
    assert.equal(getEventDefinition('SCHOOL_CREATED').audienceResolver.strategy, 'platformAdmins');
  });

  test('USER_DELETED targets school admins; USER_DISABLED allows inactive target', () => {
    assert.equal(getEventDefinition('USER_DELETED').audienceResolver.strategy, 'schoolAdminsOrPlatform');
    assert.equal(getEventDefinition('USER_DISABLED').audienceResolver.params.allowInactive, true);
  });

  test('deleted fee entities resolve via metadata.studentId snapshot, not entity lookup', () => {
    for (const t of ['FEE_INVOICE_DELETED', 'FEE_PAYMENT_DELETED']) {
      const def = getEventDefinition(t);
      assert.equal(def.audienceResolver.strategy, 'singleUser', t);
      assert.equal(def.audienceResolver.params.userId, '${metadata.studentId}', t);
    }
  });

  test('attendance lock/unlock/save target TEACHER/ADMIN; marked stays section students', () => {
    for (const t of ['ATTENDANCE_LOCKED', 'ATTENDANCE_UNLOCKED', 'ATTENDANCE_SAVED']) {
      const def = getEventDefinition(t);
      assert.equal(def.audienceResolver.strategy, 'schoolByRoles', t);
      assert.deepEqual(def.audienceResolver.params.roles, ['TEACHER', 'ADMIN'], t);
    }
    assert.equal(getEventDefinition('ATTENDANCE_MARKED').audienceResolver.strategy, 'sectionStudents');
  });

  test('school lifecycle events target the affected school admins', () => {
    for (const t of ['SCHOOL_DISABLED', 'SCHOOL_ENABLED', 'SCHOOL_ARCHIVED', 'SCHOOL_RESTORED']) {
      const def = getEventDefinition(t);
      assert.equal(def.audienceResolver.strategy, 'configurableGroup', t);
      assert.equal(def.audienceResolver.params.groupKey, 'school_admins', t);
    }
    // SCHOOL_CREATED remains a platform event
    assert.equal(getEventDefinition('SCHOOL_CREATED').audienceResolver.strategy, 'platformAdmins');
  });
});

describe('Fix: audience params interpolation', () => {
  test('resolves ${entity.id} and ${metadata.sectionId}', () => {
    const payload = { entity: { type: 'invoice', id: 'inv-9' }, metadata: { sectionId: 'sec-3' } };
    assert.deepEqual(
      resolveAudienceParams({ entityId: '${entity.id}', sectionId: '${metadata.sectionId}', keep: 5 }, payload),
      { entityId: 'inv-9', sectionId: 'sec-3', keep: 5 }
    );
  });

  test('unresolved placeholder becomes undefined (resolver guards return [])', () => {
    const out = resolveAudienceParams({ sectionId: '${metadata.sectionId}' }, { metadata: {} });
    assert.equal(out.sectionId, undefined);
  });
});

describe('Fix: in-app adapter + dispatcher wiring', () => {
  test('dispatcher registers in_app adapter', () => {
    assert.equal(typeof ADAPTER_REGISTRY['in_app'], 'function');
    assert.equal(typeof ADAPTER_REGISTRY['email'], 'function');
  });

  test('buildInAppMessage maps legacy titles/categories', () => {
    const msg = buildInAppMessage({ eventType: 'NOTICE_CREATED', preferenceCategory: 'notices', metadata: { title: 'Holiday Notice' } });
    assert.match(msg.title, /Notice/);
    assert.match(msg.body, /Holiday Notice/);
    assert.equal(msg.category, 'notices');
  });
});

describe('Fix: delivery error serialization (String? column)', () => {
  test('object error serializes to JSON string', () => {
    const s = serializeDeliveryError({ code: 'RESEND_500', message: 'boom', retryable: true });
    assert.equal(typeof s, 'string');
    assert.deepEqual(JSON.parse(s), { code: 'RESEND_500', message: 'boom', retryable: true });
  });
  test('string passes through, null stays null', () => {
    assert.equal(serializeDeliveryError('plain'), 'plain');
    assert.equal(serializeDeliveryError(null), null);
  });
});

describe('Fix: template layout + missing templates', () => {
  test('layoutHtml closes body/html and escapes school name', () => {
    const html = layoutHtml({ body: '<p>hi</p>', schoolName: '<script>alert(1)</script>', brandColor: '#3b82f6' });
    assert.ok(html.includes('</body>') && html.includes('</html>'));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('&lt;script&gt;'));
  });

  test('FEE_PAYMENT_RECORDED / NOTICE_CREATED / ASSIGNMENT_CREATED templates exist', () => {
    for (const t of ['FEE_PAYMENT_RECORDED', 'NOTICE_CREATED', 'ASSIGNMENT_CREATED']) {
      assert.ok(resolveEmailTemplate(t), `${t} template missing`);
    }
  });
});

describe('Fix: Service Gate preference bypass (never user-configurable)', () => {
  test('_bypassesPreferences is true for SERVICE_GATE / explicit bypass only', () => {
    assert.equal(_bypassesPreferences({ gate: 'SERVICE_GATE' }), true);
    assert.equal(_bypassesPreferences({ bypassPreferences: true }), true);
    assert.equal(_bypassesPreferences({}, { bypassPreferences: true }), true);
    assert.equal(_bypassesPreferences({ gate: 'FEATURE_GATE', category: 'account' }), false);
    assert.equal(_bypassesPreferences({ category: 'account' }), false);
  });

  test('buildInAppMessage flags SERVICE_GATE bypass, not FEATURE_GATE', () => {
    const svc = buildInAppMessage({ eventType: 'PASSWORD_CHANGED', gate: 'SERVICE_GATE', preferenceCategory: 'security', metadata: {} });
    assert.equal(svc.bypassPreferences, true);
    assert.equal(svc.gate, 'SERVICE_GATE');
    const feat = buildInAppMessage({ eventType: 'NOTICE_CREATED', gate: 'FEATURE_GATE', preferenceCategory: 'notices', metadata: {} });
    assert.equal(feat.bypassPreferences, false);
  });

  test('Resend idempotency key increments per attempt', () => {
    const a0 = generateResendIdempotencyKey('evt-1', 'user-1', 'email', 0);
    const a1 = generateResendIdempotencyKey('evt-1', 'user-1', 'email', 1);
    const a2 = generateResendIdempotencyKey('evt-1', 'user-1', 'email', 2);
    assert.notEqual(a0, a1);
    assert.notEqual(a1, a2);
  });
});

describe('Fix: per-template HTML escaping at render boundary', () => {
  test('vars.title is escaped in HTML body but raw in text/subject', () => {
    const msg = renderEmailMessage('NOTICE_CREATED', {
      recipientName: '<b>Evil</b>',
      title: '<script>alert(1)</script>',
      schoolName: 'Test School',
      actionUrl: 'https://app.schoolchakra.com/notifications',
    });
    assert.ok(!msg.html.includes('<script>alert(1)</script>'), 'script tag must be escaped in html');
    assert.ok(msg.html.includes('&lt;script&gt;'));
    assert.ok(!msg.html.includes('<b>Evil</b>'));
    assert.ok(msg.text.includes('<script>alert(1)</script>'), 'plain text keeps raw value');
  });
});

describe('Fix: shared NotificationLog per broadcast event (DB)', () => {
  test('two recipients, same eventId -> 1 EVENT log + 2 UserNotifications', async () => {
    const marker = 'SHAREDLOG-' + Date.now();
    const users = [];
    try {
      for (let i = 0; i < 2; i++) {
        users.push(await prisma.user.create({
          data: {
            erpId: marker + '-' + i,
            passwordHash: 'x',
            role: 'SUPER_ADMIN',
            name: 'SharedLog ' + i,
          },
        }));
      }
      const payload = { title: marker, body: 'hello', category: 'system', gate: 'SERVICE_GATE', bypassPreferences: true };
      for (const u of users) {
        await notifyUser(u.id, payload, { entityType: 'notice', entityId: 'e-shared', eventId: marker });
      }
      const logs = await prisma.notificationLog.findMany({ where: { targetType: 'EVENT', targetId: marker } });
      assert.equal(logs.length, 1, `expected 1 shared log, got ${logs.length}`);
      const rows = await prisma.userNotification.findMany({ where: { notificationLogId: logs[0].id } });
      assert.equal(rows.length, 2);
    } finally {
      for (const u of users) {
        await prisma.userNotification.deleteMany({ where: { userId: u.id } }).catch(() => {});
        await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
      }
      await prisma.notificationLog.deleteMany({ where: { targetId: marker } }).catch(() => {});
    }
  });
});

describe('Fix: barrel export + consumer definitions import cleanly', () => {
  test('initializeNotificationEngine is a function (no self-import SyntaxError)', () => {
    assert.equal(typeof initializeNotificationEngine, 'function');
  });
  test('Inngest consumer functions are defined', () => {
    assert.ok(processNotificationEvent);
    assert.ok(deliverChannelNotification);
  });
});
