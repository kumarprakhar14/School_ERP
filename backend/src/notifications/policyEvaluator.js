// Policy evaluator - explicit 7-step precedence for (recipient, channel) decisions
// Step 1: Recipient eligibility + tenant isolation (NEVER bypassed)
// Step 2: Event-level channel eligibility
// Step 3: Platform-level channel availability + kill switch
// Step 4: Subscription entitlement (WhatsApp only; skipped for platform events)
// Step 5: School-level channel configuration (skipped for platform events)
// Step 6: Service Gate vs Feature Gate rules
// Step 7: User notification preferences (Service Gate bypasses)

import prisma from '../utils/db.js';

export const POLICY_DECISION = {
  ALLOW: 'ALLOW',
  DENY: 'DENY',
};

// Platform-level channel kill switches (can be toggled via env or DB config)
export const PLATFORM_KILL_SWITCHES = {
  email: process.env.NOTIFICATION_PLATFORM_EMAIL_ENABLED !== 'false',
  whatsapp: process.env.NOTIFICATION_PLATFORM_WHATSAPP_ENABLED !== 'false',
  in_app: true, // in_app is always available
};

// School subscription entitlement for WhatsApp
export async function isWhatsAppEntitled(schoolId) {
  if (!schoolId) return false;
  const subscription = await prisma.schoolSubscription.findFirst({
    where: {
      schoolId,
      status: { in: ['ACTIVE', 'TRIAL', 'GRACE_PERIOD'] },
    },
  });
  return !!subscription;
}

/**
 * Evaluate policy for a single (recipient, channel) pair.
 * Returns { allowed: boolean, reason?: string, conditionIndex: number }
 *
 * @param {Object} params
 * @param {Object} params.event - notification event payload
 * @param {Object} params.recipient - { userId, schoolId, role }
 * @param {string} params.channel - 'in_app' | 'email' | 'whatsapp'
 * @param {Object} params.eventDefinition - from event registry: { supportedChannels, isEssentialServiceGate }
 * @param {Object} params.schoolConfig - school-level channel config
 * @param {Object} params.userPreferences - user's notification preferences (from User.notificationPreferences)
 * @returns {Promise<Object>}
 */
export async function evaluatePolicy({
  event,
  recipient,
  channel,
  eventDefinition,
  schoolConfig,
  userPreferences,
}) {
  const gate = event.gate; // 'SERVICE_GATE' | 'FEATURE_GATE'
  const isServiceGate = gate === 'SERVICE_GATE';
  const isPlatformEvent = event.schoolId == null;

  // ------------------------------------------------------------------
  // Step 1: Recipient eligibility + tenant isolation (NEVER bypassed)
  // ------------------------------------------------------------------
  if (!recipient || !recipient.userId) {
    return { allowed: false, reason: 'ineligible_recipient', conditionIndex: 1 };
  }

  // Tenant isolation: schoolId must match (or both null for platform events)
  if (event.schoolId && recipient.schoolId !== event.schoolId) {
    return { allowed: false, reason: 'tenant_mismatch', conditionIndex: 1 };
  }
  if (!event.schoolId && recipient.schoolId !== null) {
    return { allowed: false, reason: 'tenant_mismatch', conditionIndex: 1 };
  }

  // Recipient must be active, non-archived, valid role (already ensured by audience resolver,
  // but re-checked here for defense-in-depth)
  if (recipient.role && !['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'ACCOUNTS'].includes(recipient.role)) {
    return { allowed: false, reason: 'ineligible_recipient', conditionIndex: 1 };
  }

  // ------------------------------------------------------------------
  // Step 2: Event-level channel eligibility
  // ------------------------------------------------------------------
  const supportedChannels = eventDefinition?.supportedChannels || [];
  if (!supportedChannels.includes(channel)) {
    return { allowed: false, reason: 'channel_not_eligible', conditionIndex: 2 };
  }

  // ------------------------------------------------------------------
  // Step 3: Platform-level channel availability + kill switch
  // ------------------------------------------------------------------
  if (!PLATFORM_KILL_SWITCHES[channel]) {
    return { allowed: false, reason: 'kill_switch_engaged', conditionIndex: 3 };
  }

  // ------------------------------------------------------------------
  // Step 4: Subscription entitlement (WhatsApp only; skipped for platform events)
  // ------------------------------------------------------------------
  if (channel === 'whatsapp' && !isPlatformEvent) {
    const entitled = await isWhatsAppEntitled(recipient.schoolId);
    if (!entitled) {
      return { allowed: false, reason: 'subscription_not_entitled', conditionIndex: 4 };
    }
  }

  // ------------------------------------------------------------------
  // Step 5: School-level channel configuration (skipped for platform events)
  // ------------------------------------------------------------------
  if (!isPlatformEvent && schoolConfig) {
    const schoolChannelEnabled = getSchoolChannelEnabled(schoolConfig, channel);
    if (!schoolChannelEnabled) {
      return { allowed: false, reason: 'school_config_disabled', conditionIndex: 5 };
    }
  }

  // ------------------------------------------------------------------
  // Step 6: Service Gate vs Feature Gate rules
  // ------------------------------------------------------------------
  // Service Gate: essential communications, not subscription-gated
  // Feature Gate: operational, subject to preferences and config

  // ------------------------------------------------------------------
  // Step 7: User notification preferences (Service Gate bypasses)
  // ------------------------------------------------------------------
  if (isServiceGate) {
    // Service Gate essential communications bypass user preference toggles
    return { allowed: true, conditionIndex: 7 };
  }

  // Feature Gate: respect user preferences
  const preferenceCategory = event.preferenceCategory || 'notices';
  const userPrefEnabled = getUserPreference(userPreferences, preferenceCategory);
  if (userPrefEnabled === false) {
    return { allowed: false, reason: `user_preference_disabled:${preferenceCategory}`, conditionIndex: 7 };
  }

  return { allowed: true, conditionIndex: 7 };
}

/**
 * Get school-level channel enabled flag from school config.
 */
function getSchoolChannelEnabled(schoolConfig, channel) {
  switch (channel) {
    case 'in_app':
      return schoolConfig.channelInAppEnabled !== false;
    case 'email':
      return schoolConfig.channelEmailEnabled !== false;
    case 'whatsapp':
      return schoolConfig.channelWhatsappEnabled === true;
    default:
      return false;
  }
}

/**
 * Get user preference for a category.
 * null/undefined preferences = all enabled (default behavior preserved).
 * Returns boolean or undefined (undefined = default enabled).
 */
function getUserPreference(preferences, category) {
  if (!preferences) return true; // null = all defaults enabled
  if (typeof preferences !== 'object') return true;
  const val = preferences[category];
  return val !== false; // only false means disabled
}

/**
 * Evaluate policy for all (recipient, channel) combinations.
 * Returns array of { recipient, channel, decision }.
 *
 * @param {Object} params
 * @returns {Promise<Array>}
 */
export async function evaluatePolicyBatch({
  event,
  recipients,
  channels,
  eventDefinition,
  schoolConfig,
  userPreferencesByUserId,
}) {
  const results = [];

  for (const recipient of recipients) {
    const userPrefs = userPreferencesByUserId?.[recipient.userId];
    for (const channel of channels) {
      const decision = await evaluatePolicy({
        event,
        recipient,
        channel,
        eventDefinition,
        schoolConfig,
        userPreferences: userPrefs,
      });
      results.push({ recipient, channel, decision });
    }
  }

  return results;
}
