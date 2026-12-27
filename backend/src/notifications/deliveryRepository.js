// Delivery repository - persistence for NotificationDelivery, NotificationDeliveryAttempt,
// NotificationConfig, and user preferences
import prisma from '../utils/db.js';

/**
 * Create a QUEUED delivery record for a recipient/channel combination.
 * Idempotent: unique constraint on (eventId, recipientUserId, channel)
 * prevents duplicate delivery processing.
 *
 * @param {Object} params
 * @returns {Promise<Object>} created delivery record
 */
export async function createNotificationDelivery({
  eventId,
  eventType,
  gate,
  preferenceCategory,
  recipientUserId,
  recipientSchoolId,
  channel,
}) {
  try {
    return await prisma.notificationDelivery.create({
      data: {
        eventId,
        eventType,
        gate,
        preferenceCategory,
        recipientUserId,
        recipientSchoolId,
        channel,
        status: 'QUEUED',
      },
    });
  } catch (err) {
    // Idempotent on step retry: unique (eventId, recipientUserId, channel)
    if (err.code === 'P2002') {
      const existing = await prisma.notificationDelivery.findFirst({
        where: { eventId, recipientUserId, channel },
      });
      if (existing) return existing;
    }
    throw err;
  }
}

/**
 * Get or create school-level notification config.
 * Returns defaults if no explicit config exists (safe defaults).
 *
 * @param {string} schoolId
 * @returns {Promise<Object>}
 */
export async function getSchoolConfig(schoolId) {
  let config = await prisma.notificationConfig.findUnique({
    where: { schoolId },
  });

  if (!config) {
    // Return safe defaults without creating (avoid duplicate writes)
    config = {
      schoolId,
      channelInAppEnabled: true,
      channelEmailEnabled: true,
      channelWhatsappEnabled: false,
    };
  }

  return config;
}

/**
 * Get user notification preferences from User.notificationPreferences (Json?).
 * Returns null if no preferences set (default = all enabled).
 *
 * @param {string} userId
 * @returns {Promise<Object|null>}
 */
export async function getUserPreferences(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { notificationPreferences: true },
  });
  return user?.notificationPreferences ?? null;
}

/**
 * Update a delivery record's status and provider info.
 *
 * @param {string} deliveryId
 * @param {Object} updates
 * @returns {Promise<Object>}
 */
/** Serialize a delivery error object into the String? columns. */
export function serializeDeliveryError(error) {
  if (!error) return null;
  if (typeof error === 'string') return error;
  return JSON.stringify({
    code: error.code || 'DELIVERY_ERROR',
    message: error.message || String(error),
    retryable: Boolean(error.retryable),
  });
}

export async function updateNotificationDelivery(deliveryId, updates) {
  const { lastError, ...rest } = updates || {};
  return prisma.notificationDelivery.update({
    where: { id: deliveryId },
    data: {
      ...rest,
      ...(lastError !== undefined ? { lastError: serializeDeliveryError(lastError) } : {}),
      updatedAt: new Date(),
    },
  });
}

/**
 * Get a delivery record by ID.
 *
 * @param {string} deliveryId
 * @returns {Promise<Object|null>}
 */
export async function getDeliveryById(deliveryId) {
  return prisma.notificationDelivery.findUnique({
    where: { id: deliveryId },
  });
}

/**
 * Get a delivery record by eventId + recipientUserId + channel (the unique constraint).
 *
 * @param {Object} params
 * @returns {Promise<Object|null>}
 */
export async function getDeliveryByEventRecipientChannel({
  eventId,
  recipientUserId,
  channel,
}) {
  return prisma.notificationDelivery.findFirst({
    where: {
      eventId,
      recipientUserId,
      channel,
    },
  });
}

/**
 * Create a delivery attempt history record.
 *
 * @param {Object} params
 * @returns {Promise<Object>}
 */
export async function createNotificationDeliveryAttempt({
  deliveryId,
  attemptNumber,
  providerMessageId,
  providerStatus,
  error,
}) {
  return prisma.notificationDeliveryAttempt.create({
    data: {
      deliveryId,
      attemptNumber,
      providerMessageId,
      providerStatus,
      error: serializeDeliveryError(error),
    },
  });
}

/**
 * Get delivery records by eventId (for auditing).
 *
 * @param {string} eventId
 * @returns {Promise<Array>}
 */
export async function getDeliveriesByEvent(eventId) {
  return prisma.notificationDelivery.findMany({
    where: { eventId },
    orderBy: { createdAt: 'desc' },
  });
}

/**
 * Get delivery records by recipient user (for inbox queries).
 *
 * @param {string} userId
 * @param {Object} options - { channel, status, limit, offset }
 * @returns {Promise<Array>}
 */
export async function getDeliveriesByRecipient(userId, options = {}) {
  const { channel, status, limit = 50, offset = 0 } = options;
  const where = { recipientUserId: userId };
  if (channel) where.channel = channel;
  if (status) where.status = status;

  return prisma.notificationDelivery.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit,
    skip: offset,
  });
}
