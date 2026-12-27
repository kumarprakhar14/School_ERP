import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import prisma from '../src/utils/db.js';
import { config } from '../src/config/env.js';
import { sanitizeData, signWebhookPayload, reportError } from '../src/services/errorReportingService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('sanitizeData redacts tokens, UTRs, reference numbers, and contact details recursively', () => {
  const input = {
    utr: 'UTR123456789',
    referenceNo: 'REF-99',
    phoneNo: '9876543210',
    email: 'a@b.com',
    auth: {
      refreshToken: 'secret-refresh',
      nested: [{ accessToken: 'jwt-token', safeField: 'hello' }],
    },
  };

  const out = sanitizeData(input);
  assert.equal(out.utr, '[REDACTED]');
  assert.equal(out.referenceNo, '[REDACTED]');
  assert.equal(out.phoneNo, '[REDACTED]');
  assert.equal(out.email, '[REDACTED]');
  assert.equal(out.auth.refreshToken, '[REDACTED]');
  assert.equal(out.auth.nested[0].accessToken, '[REDACTED]');
  assert.equal(out.auth.nested[0].safeField, 'hello');
});

test('reportError preserves original tenant context on shared fingerprints and sends signed timed-out webhook', async () => {
  const origNodeEnv = config.nodeEnv;
  const origUrl = config.errorReportingWebhookUrl;
  const origSecret = config.errorReportingWebhookSecret;
  const origFindFirst = prisma.productionError.findFirst;
  const origUpdate = prisma.productionError.update;
  const origFetch = globalThis.fetch;

  const updateCalls = [];
  const fetchCalls = [];

  config.nodeEnv = 'production';
  config.errorReportingWebhookUrl = 'https://example.invalid/webhook';
  config.errorReportingWebhookSecret = 'super-secret-hmac-key';

  prisma.productionError.findFirst = async () => ({
    id: 'err-existing',
    occurrenceCount: 2,
    schoolId: 'school-a',
  });
  prisma.productionError.update = async (args) => {
    updateCalls.push(args);
    return { id: 'err-existing', occurrenceCount: 3 };
  };
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url, init });
    return { ok: true, status: 200 };
  };

  try {
    const contextStore = new Map([
      ['requestId', 'req-1'],
      ['schoolId', 'school-b'],
      ['schoolName', 'School B'],
      ['userId', 'user-b'],
      ['userRole', 'ADMIN'],
      ['req', { method: 'GET', originalUrl: '/api/boom', body: { utr: 'UTR999' }, query: {}, params: {}, get: () => 'UA' }],
    ]);

    await reportError(new Error('Boom'), contextStore);

    // First update increments occurrenceCount without overwriting tenant fields
    const dedupeUpdate = updateCalls[0].data;
    assert.equal(dedupeUpdate.schoolId, undefined);
    assert.equal(dedupeUpdate.schoolName, undefined);
    assert.equal(dedupeUpdate.userId, undefined);
    assert.equal(dedupeUpdate.userRole, undefined);

    // Webhook call includes HMAC signature, Bearer secret, and AbortSignal timeout
    assert.equal(fetchCalls.length, 1);
    const { headers, body, signal } = fetchCalls[0].init;
    assert.equal(headers.Authorization, 'Bearer super-secret-hmac-key');
    assert.ok(signal);

    const expectedSig = signWebhookPayload(body, 'super-secret-hmac-key', headers['X-Webhook-Timestamp']);
    assert.equal(headers['X-Webhook-Signature'], expectedSig);
    assert.equal(crypto.timingSafeEqual(Buffer.from(headers['X-Webhook-Signature']), Buffer.from(expectedSig)), true);
  } finally {
    config.nodeEnv = origNodeEnv;
    config.errorReportingWebhookUrl = origUrl;
    config.errorReportingWebhookSecret = origSecret;
    prisma.productionError.findFirst = origFindFirst;
    prisma.productionError.update = origUpdate;
    globalThis.fetch = origFetch;
  }
});

test('Error_Reporting_System.json enforces webhook auth, HTML escaping, prompt isolation, and scrubs secrets/pinData', () => {
  const workflowPath = path.join(__dirname, '../src/workflows/Error_Reporting_System.json');
  const raw = fs.readFileSync(workflowPath, 'utf8');
  const workflow = JSON.parse(raw);

  assert.deepEqual(workflow.pinData, {});
  assert.doesNotMatch(raw, /kumarprakharkp143|6602291@rungta|103\.211\.13\.202|HP_15s|JyPL18EB0gh95V3U/);

  const webhook = workflow.nodes.find((n) => n.name === 'Webhook');
  assert.equal(webhook.parameters.authentication, 'headerAuth');

  const verifyNode = workflow.nodes.find((n) => n.name === 'Code (Verify Webhook Signature)');
  assert.ok(verifyNode);
  assert.match(verifyNode.parameters.jsCode, /timingSafeEqual/);

  const geminiNode = workflow.nodes.find((n) => n.name === 'Gemini');
  assert.match(geminiNode.parameters.messages.values[1].content, /<untrusted_incident_json>/);

  const parseIfNode = workflow.nodes.find((n) => n.name === 'IF (AI Parse Success?)');
  assert.ok(parseIfNode);

  const htmlNode = workflow.nodes.find((n) => n.name === 'Prepare HTML Email Content');
  assert.match(htmlNode.parameters.jsCode, /escapeHtml/);
  assert.match(htmlNode.parameters.jsCode, /sanitizeSubject/);
});
