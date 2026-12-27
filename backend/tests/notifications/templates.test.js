// Notification engine tests - Templates
import { describe, test } from 'node:test';
import assert from 'node:assert';
import {
  resolveEmailTemplate,
  mapTemplateVariables,
  layoutHtml,
  layoutText,
  buttonHtml,
} from '../../src/notifications/templates/index.js';

describe('Templates - Resolution', () => {
  test('resolveEmailTemplate returns template for registered event', () => {
    const template = resolveEmailTemplate('PASSWORD_CHANGED');
    assert.ok(template, 'Should return template for PASSWORD_CHANGED');
    assert.ok(template.html, 'Should have html renderer');
    assert.ok(template.text, 'Should have text renderer');
    assert.ok(template.subject, 'Should have subject');
  });

  test('resolveEmailTemplate returns undefined for unknown event', () => {
    const template = resolveEmailTemplate('UNKNOWN_EVENT');
    assert.equal(template, undefined);
  });
});

describe('Templates - Layout', () => {
  test('layoutHtml produces HTML with branding', () => {
    const html = layoutHtml({
      body: '<p>Test body</p>',
      schoolName: 'Test School',
      brandColor: '#3b82f6',
    });
    assert.ok(html.includes('Test School'), 'Should include school name');
    assert.ok(html.includes('#3b82f6'), 'Should include brand color');
    assert.ok(html.includes('<p>Test body</p>'), 'Should include body');
  });

  test('layoutText produces plain text', () => {
    const text = layoutText({
      body: 'Test body',
      schoolName: 'Test School',
    });
    assert.ok(text.includes('Test School'), 'Should include school name');
    assert.ok(text.includes('Test body'), 'Should include body');
    assert.ok(!text.includes('<'), 'Should not contain HTML tags');
  });

  test('buttonHtml produces clickable button', () => {
    const btn = buttonHtml({ text: 'Click Me', url: 'https://example.com', brandColor: '#3b82f6' });
    assert.ok(btn.includes('https://example.com'), 'Should include URL');
    assert.ok(btn.includes('Click Me'), 'Should include button text');
    assert.ok(btn.includes('#3b82f6'), 'Should include brand color');
  });
});

describe('Templates - Variable Mapping', () => {
  const baseEvent = {
    eventType: 'FEE_INVOICE_CREATED',
    gate: 'FEATURE_GATE',
    preferenceCategory: 'fees',
    schoolId: 'sch-1',
    actor: { name: 'Admin User', role: 'ADMIN' },
    metadata: { invoiceNumber: 'INV-001', totalAmountPaise: 15000, month: 6, year: 2026, dueDate: '2026-12-31' },
    occurredAt: '2026-12-27T09:00:00.000Z',
  };

  const recipient = { userId: 'user-1', name: 'John Doe', role: 'STUDENT', email: 'john@example.com' };
  const school = { name: 'Test School', themeColor: '#3b82f6' };

  test('mapTemplateVariables for FEE_INVOICE_CREATED', () => {
    const vars = mapTemplateVariables(baseEvent, recipient, school);
    assert.equal(vars.recipientName, 'John Doe');
    assert.equal(vars.schoolName, 'Test School');
    assert.equal(vars.actorName, 'Admin User');
    assert.equal(vars.invoiceNumber, 'INV-001');
    assert.equal(vars.amount, '₹150.00');
    assert.ok(vars.dueDate, 'Should have due date');
  });

  test('mapTemplateVariables for PASSWORD_CHANGED', () => {
    const event = { ...baseEvent, eventType: 'PASSWORD_CHANGED', metadata: {} };
    const vars = mapTemplateVariables(event, recipient, school);
    assert.equal(vars.recipientName, 'John Doe');
    assert.equal(vars.actorName, 'Admin User');
  });

  test('mapTemplateVariables for USER_CREATED', () => {
    const event = { ...baseEvent, eventType: 'USER_CREATED', metadata: { role: 'TEACHER' } };
    const vars = mapTemplateVariables(event, recipient, school);
    assert.equal(vars.role, 'TEACHER');
  });

  test('mapTemplateVariables uses defaults for missing school', () => {
    const vars = mapTemplateVariables(baseEvent, recipient, null);
    assert.equal(vars.schoolName, 'SchoolChakra');
    assert.equal(vars.brandColor, '#3b82f6');
  });
});
