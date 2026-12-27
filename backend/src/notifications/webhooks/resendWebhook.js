// Resend webhook handler - delivery tracking via provider webhooks
// Svix signature verification + idempotent processing
import { config } from '../../config/env.js';
import prisma from '../../utils/db.js';
import { getResend } from '../channels/emailAdapter.js';
import {
  updateNotificationDelivery,
  createNotificationDeliveryAttempt,
} from '../deliveryRepository.js';

/**
 * Verify Resend webhook signature using Svix.
 * Uses raw request body (do not JSON.parse before verification).
 *
 * @param {string} payload - raw request body string
 * @param {Object} headers - request headers (svix-id, svix-timestamp, svix-signature)
 * @returns {Object} verified payload
 */
export async function verifyResendWebhook(payload, headers) {
  const resendClient = await getResend();
  return resendClient.webhooks.verify({
    payload,
    headers: {
      id: headers['svix-id'],
      timestamp: headers['svix-timestamp'],
      signature: headers['svix-signature'],
    },
    webhookSecret: config.resend.webhookSecret,
  });
}

/**
 * Process a verified Resend webhook event.
 * Idempotent: skips if already processed.
 *
 * @param {Object} event - verified webhook event { type, data }
 * @returns {Promise<Object>}
 */
export async function processResendWebhookEvent(event) {
  const { type, data } = event;
  const providerMessageId = data?.email_id;
  const eventType = type; // e.g. 'email.delivered', 'email.bounced'

  if (!providerMessageId) {
    return { status: 'skipped', reason: 'no_email_id' };
  }

  // Idempotency: check if already processed
  const existing = await prisma.notificationDeliveryAttempt.findFirst({
    where: {
      providerMessageId,
      providerStatus: mapResendEventToStatus(type),
    },
    select: { id: true },
  });

  if (existing) {
    return { status: 'skipped', reason: 'already_processed' };
  }

  // Find delivery record by providerMessageId
  const delivery = await prisma.notificationDelivery.findFirst({
    where: { providerMessageId },
  });

  if (!delivery) {
    return { status: 'skipped', reason: 'delivery_not_found' };
  }

  const providerStatus = mapResendEventToStatus(type);

  // Create attempt record
  await createNotificationDeliveryAttempt({
    deliveryId: delivery.id,
    attemptNumber: delivery.attempts + 1,
    providerMessageId,
    providerStatus,
    error: null,
  });

  // Update delivery status based on provider-confirmed state
  let newStatus = delivery.status;
  let confirmedAt = null;

  switch (providerStatus) {
    case 'delivered':
      newStatus = 'SENT';
      confirmedAt = new Date();
      break;
    case 'bounced':
    case 'complained':
    case 'failed':
      newStatus = 'FAILED';
      break;
    case 'suppressed':
      newStatus = 'SUPPRESSED';
      break;
    case 'accepted':
      // email.sent must never regress an already-confirmed SENT delivery.
      newStatus = delivery.status === 'SENT' ? 'SENT' : 'SENDING';
      break;
    default:
      break;
  }

  await updateNotificationDelivery(delivery.id, {
    status: newStatus,
    providerStatus,
    ...(confirmedAt ? { confirmedAt } : {}),
  });

  return { status: 'processed', deliveryId: delivery.id, providerStatus };
}

/**
 * Map Resend webhook event type to internal providerStatus.
 *
 * @param {string} eventType - e.g. 'email.delivered'
 * @returns {string}
 */
function mapResendEventToStatus(eventType) {
  const mapping = {
    'email.sent': 'accepted',
    'email.delivered': 'delivered',
    'email.bounced': 'bounced',
    'email.complained': 'complained',
    'email.failed': 'failed',
    'email.suppressed': 'suppressed',
    'email.opened': 'opened',
    'email.clicked': 'clicked',
    'email.delivery_delayed': 'delayed',
    'email.scheduled': 'scheduled',
  };
  return mapping[eventType] || 'unknown';
}
