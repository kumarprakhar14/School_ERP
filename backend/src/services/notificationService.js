import dns from 'dns/promises';
import net from 'net';
import webpush from 'web-push';
import { config } from '../config/env.js';
import prisma from '../utils/db.js';
import { BadRequestError, ForbiddenError } from '../errors/index.js';
import { isSafePushEndpointUrl, isPrivateOrReservedIp } from '../validators/pushNotificationSchemas.js';

/**
 * Push Notification Service
 *
 * Central service for all push notification operations.
 * No controller should call web-push directly — always use this service.
 *
 * Notification categories (for user preferences):
 *   - notices
 *   - assignments
 *   - fees
 *
 * Entity routing:
 *   Controllers pass { entityType, entityId } when triggering a notification.
 *   The service resolves this into a URL for the web push payload, and
 *   persists entityType + entityId in NotificationLog for in-app click routing.
 *
 *   Supported entityType values:
 *     "notice"      → /
 *     "assignment"  → /assignments
 *     "invoice"     → /fees
 *     "payment"     → /fees
 */

// Default preferences when user has no overrides (all enabled).
// Categories mirror eventRegistry preferenceCategory values.
const DEFAULT_PREFERENCES = {
  notices: true,
  assignments: true,
  fees: true,
  attendance: true,
  academics: true,
  account: true,
  security: true,
  billing: true,
  system: true,
  reports: true,
};

/**
 * Resolve a frontend route from an entity type and id.
 * This is the single source of truth for entity → URL mapping on the backend.
 * Used exclusively to build the web push click URL.
 *
 * @param {string|undefined} entityType
 * @param {string|undefined} entityId
 * @returns {string} absolute path
 */
const resolveEntityUrl = (entityType, entityId) => {
  switch (entityType) {
    case 'notice':      return '/';
    case 'assignment':  return '/assignments';
    case 'invoice':     return '/fees';
    case 'payment':     return '/fees';
    default:            return '/notifications';
  }
};

/**
 * Initialize web-push with VAPID credentials.
 * Must be called once at server startup.
 */
const initializeWebPush = () => {
  webpush.setVapidDetails(
    config.vapid.subject,
    config.vapid.publicKey,
    config.vapid.privateKey
  );
  console.log('[Push] Web push initialized');
};

// ---------------------------------------------------------------------------
// SUBSCRIPTION MANAGEMENT
// ---------------------------------------------------------------------------

const assertSafePushEndpoint = async (endpoint) => {
  if (!isSafePushEndpointUrl(endpoint)) {
    throw new BadRequestError('Invalid or disallowed push subscription endpoint');
  }
  const hostname = new URL(endpoint).hostname.replace(/^\[|\]$/g, '');
  if (!net.isIP(hostname)) {
    try {
      const addresses = await dns.lookup(hostname, { all: true });
      if (!addresses.length || addresses.some((a) => isPrivateOrReservedIp(a.address))) {
        throw new BadRequestError('Push subscription endpoint resolves to a disallowed IP address');
      }
    } catch (err) {
      if (err instanceof BadRequestError) throw err;
      throw new BadRequestError('Unable to resolve push subscription endpoint host');
    }
  }
};

/**
 * Save or update a user's push subscription.
 * Prevents overwriting another user's existing subscription endpoint.
 */
const saveSubscription = async (userId, schoolId, subscriptionPayload) => {
  const { endpoint } = subscriptionPayload;
  await assertSafePushEndpoint(endpoint);

  const existing = await prisma.pushSubscription.findUnique({
    where: { endpoint },
    select: { id: true, userId: true },
  });

  if (existing && existing.userId !== userId) {
    throw new ForbiddenError('Subscription endpoint is already registered to another user');
  }

  if (existing) {
    await prisma.pushSubscription.update({
      where: { endpoint },
      data: {
        schoolId,
        subscription: subscriptionPayload,
      },
    });
    return;
  }

  await prisma.pushSubscription.create({
    data: {
      userId,
      schoolId,
      endpoint,
      subscription: subscriptionPayload,
    },
  });
};

/**
 * Check whether an endpoint is currently registered to the given user.
 */
const isSubscriptionOwnedByUser = async (userId, endpoint) => {
  if (!userId || !endpoint) return false;
  const existing = await prisma.pushSubscription.findUnique({
    where: { endpoint },
    select: { userId: true },
  });
  return Boolean(existing && existing.userId === userId);
};

/**
 * Remove a subscription by endpoint.
 * Called when a user explicitly disables notifications from settings.
 */
const removeSubscription = async (userId, endpoint) => {
  await prisma.pushSubscription.deleteMany({
    where: { userId, endpoint },
  });
};

// ---------------------------------------------------------------------------
// NOTIFICATION DELIVERY
// ---------------------------------------------------------------------------

/**
 * Service Gate notifications are essential/system notifications and must
 * NEVER be suppressed by User.notificationPreferences — on any channel.
 * Bypass when explicitly requested or when payload carries the gate.
 */
const _bypassesPreferences = (payload = {}, entity = {}) =>
  payload.bypassPreferences === true ||
  entity.bypassPreferences === true ||
  payload.gate === 'SERVICE_GATE';

/**
 * Send a push notification to a specific user (all their devices).
 * @param {string} userId
 * @param {Object} payload       - { title, body, category, gate?, bypassPreferences? }
 * @param {Object} [entity]      - { entityType, entityId, bypassPreferences? }
 */
const notifyUser = async (userId, payload, entity = {}) => {
  if (!_bypassesPreferences(payload, entity) && payload.category) {
    const shouldSend = await _checkPreference(userId, payload.category);
    if (!shouldSend) return;
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
  });

  const sentCount = await _sendToSubscriptions(subscriptions, payload, entity);
  await _logNotification(null, payload.title, payload.body, 'USER', userId, sentCount, [userId], entity);
};

/**
 * Send a push notification to all users in a school matching given roles.
 * @param {string}   schoolId
 * @param {string[]} roles    - Array of UserRole values
 * @param {Object}   payload  - { title, body, category }
 * @param {Object}   [entity] - { entityType, entityId }
 */
const notifySchoolByRoles = async (schoolId, roles, payload, entity = {}) => {
  const users = await prisma.user.findMany({
    where: { schoolId, role: { in: roles }, isActive: true, isArchived: false },
    select: { id: true, notificationPreferences: true },
  });

  // Filter by user preferences (Service Gate bypasses — never suppressed)
  const eligibleUserIds = users
    .filter(u => _bypassesPreferences(payload) || _checkPreferenceSync(u.notificationPreferences, payload.category))
    .map(u => u.id);

  if (eligibleUserIds.length === 0) return;

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: { in: eligibleUserIds }, schoolId },
  });

  const sentCount = await _sendToSubscriptions(subscriptions, payload, entity);
  await _logNotification(schoolId, payload.title, payload.body, 'ROLE', roles.join(','), sentCount, eligibleUserIds, entity);
};

/**
 * Send a push notification to all students in a specific section.
 * @param {string} sectionId
 * @param {Object} payload   - { title, body, category }
 * @param {Object} [entity]  - { entityType, entityId }
 */
const notifySection = async (sectionId, payload, entity = {}) => {
  const studentProfiles = await prisma.studentProfile.findMany({
    where: {
      sectionId,
      user: { isActive: true, isArchived: false },
    },
    select: {
      user: {
        select: { id: true, schoolId: true, notificationPreferences: true }
      }
    },
  });

  const eligibleUserIds = studentProfiles
    .filter(sp => _bypassesPreferences(payload) || _checkPreferenceSync(sp.user.notificationPreferences, payload.category))
    .map(sp => sp.user.id);

  if (eligibleUserIds.length === 0) return;

  const schoolId = studentProfiles[0]?.user?.schoolId || null;

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: { in: eligibleUserIds } },
  });

  const sentCount = await _sendToSubscriptions(subscriptions, payload, entity);
  await _logNotification(schoolId, payload.title, payload.body, 'SECTION', sectionId, sentCount, eligibleUserIds, entity);
};

/**
 * Send a push notification to everyone in a school.
 * @param {string} schoolId
 * @param {Object} payload   - { title, body, category }
 * @param {Object} [entity]  - { entityType, entityId }
 */
const notifySchool = async (schoolId, payload, entity = {}) => {
  const users = await prisma.user.findMany({
    where: { schoolId, isActive: true, isArchived: false },
    select: { id: true, notificationPreferences: true },
  });

  const eligibleUserIds = users
    .filter(u => _bypassesPreferences(payload) || _checkPreferenceSync(u.notificationPreferences, payload.category))
    .map(u => u.id);

  if (eligibleUserIds.length === 0) return;

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { schoolId, userId: { in: eligibleUserIds } },
  });

  const sentCount = await _sendToSubscriptions(subscriptions, payload, entity);
  await _logNotification(schoolId, payload.title, payload.body, 'SCHOOL', schoolId, sentCount, eligibleUserIds, entity);
};

// ---------------------------------------------------------------------------
// INTERNAL HELPERS
// ---------------------------------------------------------------------------

/**
 * Send push notifications to a list of subscription records.
 * The click URL is resolved from entityType/entityId — no hardcoded url in payload.
 * Auto-cleans expired/invalid subscriptions (410 Gone, 404 Not Found).
 * @returns {number} Number of successfully sent notifications
 */
const _sendToSubscriptions = async (subscriptions, payload, entity = {}) => {
  if (subscriptions.length === 0) return 0;

  const resolvedUrl = resolveEntityUrl(entity.entityType, entity.entityId);

  const notificationPayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: resolvedUrl,
    icon: '/web-app-manifest-192x192.png',
  });

  let sentCount = 0;
  const staleEndpoints = [];

  await Promise.allSettled(
    subscriptions.map(sub =>
      webpush.sendNotification(sub.subscription, notificationPayload)
        .then(() => { sentCount++; })
        .catch(err => {
          if (err.statusCode === 410 || err.statusCode === 404) {
            // Subscription expired or invalid — mark for cleanup
            staleEndpoints.push(sub.endpoint);
          } else {
            console.error(`[Push] Failed to send to ${sub.endpoint}:`, err.statusCode || err.message);
          }
        })
    )
  );

  // Auto-clean stale subscriptions
  if (staleEndpoints.length > 0) {
    await prisma.pushSubscription.deleteMany({
      where: { endpoint: { in: staleEndpoints } },
    });
    console.log(`[Push] Cleaned ${staleEndpoints.length} stale subscription(s)`);
  }

  return sentCount;
};

/**
 * Log a sent notification for audit trail and create in-app UserNotifications.
 * entityType + entityId are persisted for frontend click-routing.
 */
const _logNotification = async (schoolId, title, body, targetType, targetId, sentCount, userIds = [], entity = {}) => {
  try {
    // Shared-log mode (notification engine broadcasts): when the caller
    // passes a stable per-event key (entity.eventId = outbox event id, same
    // for every recipient of one event), reuse ONE NotificationLog row for
    // the whole broadcast and attach each recipient's UserNotification to
    // it — instead of N near-identical log rows. Keyed via the free-form
    // targetType/targetId columns ('EVENT' / eventId) so no schema change
    // is needed; entityType/entityId keep their click-routing meaning.
    const sharedKey = entity.eventId || null;
    if (sharedKey) {
      const existing = await prisma.notificationLog.findFirst({
        where: { targetType: 'EVENT', targetId: sharedKey },
        select: { id: true },
      });

      if (existing) {
        if (sentCount) {
          await prisma.notificationLog.update({
            where: { id: existing.id },
            data: { sentCount: { increment: sentCount } },
          });
        }
        if (userIds.length > 0) {
          const already = await prisma.userNotification.findMany({
            where: { notificationLogId: existing.id, userId: { in: userIds } },
            select: { userId: true },
          });
          const have = new Set(already.map(r => r.userId));
          const fresh = userIds.filter(id => !have.has(id));
          if (fresh.length > 0) {
            await prisma.userNotification.createMany({
              data: fresh.map(userId => ({ userId, notificationLogId: existing.id })),
            });
          }
        }
        return;
      }
      targetType = 'EVENT';
      targetId = sharedKey;
    }

    const notificationLog = await prisma.notificationLog.create({
      data: {
        schoolId,
        title,
        body,
        entityType: entity.entityType ?? null,
        entityId: entity.entityId ?? null,
        targetType,
        targetId,
        sentCount,
      },
    });

    if (userIds.length > 0) {
      await prisma.userNotification.createMany({
        data: userIds.map(userId => ({
          userId,
          notificationLogId: notificationLog.id,
        })),
      });
    }
  } catch (err) {
    // Logging failure should never crash the app
    console.error('[Push] Failed to log notification:', err.message);
  }
};

/**
 * Check if a user's notification preferences allow a specific category.
 * Async version — fetches preferences from DB by userId.
 */
const _checkPreference = async (userId, category) => {
  if (!category) return true;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { notificationPreferences: true },
  });

  return _checkPreferenceSync(user?.notificationPreferences, category);
};

/**
 * Check preferences synchronously when preferences object is already available.
 * null preferences = all enabled (default).
 */
const _checkPreferenceSync = (preferences, category) => {
  if (!category) return true;
  if (!preferences) return true; // null = all defaults enabled
  return preferences[category] !== false;
};

export {
  initializeWebPush,
  saveSubscription,
  isSubscriptionOwnedByUser,
  removeSubscription,
  notifyUser,
  notifySchoolByRoles,
  notifySection,
  notifySchool,
  _bypassesPreferences,
};
