/**
 * Pure business logic layer for evaluating feature access.
 * Does not depend on Express, Prisma, or any database access.
 */

const SOURCE = {
  GLOBAL_FLAG: 'GLOBAL_FLAG',
  SCHOOL_OVERRIDE: 'SCHOOL_OVERRIDE',
  CORE: 'CORE',
  PLAN: 'PLAN',
  NO_SUBSCRIPTION: 'NO_SUBSCRIPTION',
  FEATURE_NOT_FOUND: 'FEATURE_NOT_FOUND'
};

const buildResult = (enabled, source, code, message, featureKey, limit = null) => ({
  enabled,
  source,
  code,
  message,
  feature: featureKey,
  limit,
  evaluatedAt: new Date().toISOString()
});

/**
 * Evaluates access to a specific feature based on the provided loaded context.
 *
 * Precedence:
 * 0. Feature existence & active status
 * 1. Active Global Feature Flag (both force-disable and force-enable)
 * 2. Active, non-expired School Feature Override (core features cannot be disabled)
 * 3. Core system feature guarantee (isCore === true)
 * 4. Active Subscription check
 * 5. Plan Feature mapping
 *
 * @param {Object} context The loaded feature context
 * @param {string} featureKey The unique key of the feature to evaluate
 * @param {Date} [now=new Date()] Reference timestamp for expiry checks
 * @returns {Object} Structured resolution object
 */
export const evaluateAccess = (context, featureKey, now = new Date()) => {
  const {
    allSystemFeatures = [],
    globalFlags = [],
    schoolOverrides = [],
    activeSubscription = null,
    planFeatures = []
  } = context || {};

  // 0. Verify the feature actually exists and is active in the system
  const systemFeature = allSystemFeatures.find(f => f.key === featureKey && f.isActive !== false);
  if (!systemFeature) {
    return buildResult(false, SOURCE.FEATURE_NOT_FOUND, 'FEATURE_NOT_FOUND', `Feature '${featureKey}' is not recognized by the system.`, featureKey);
  }

  const planFeature = planFeatures.find(pf => pf.featureId === systemFeature.id);
  const override = schoolOverrides.find(o =>
    o.featureId === systemFeature.id &&
    o.isActive !== false &&
    (!o.expiresAt || new Date(o.expiresAt) > now)
  );

  const formatLimit = (value, unit) =>
    value !== null && value !== undefined
      ? { value, unit: unit || planFeature?.limitUnit || 'UNITS' }
      : null;

  // 1. Global Feature Flag Check (active flags supersede subscriptions and school overrides; core cannot be disabled)
  const globalFlag = globalFlags.find(f => f.featureId === systemFeature.id && f.isActive !== false);
  if (globalFlag) {
    if (!globalFlag.isEnabled) {
      if (systemFeature.isCore) {
        return buildResult(
          true,
          SOURCE.CORE,
          'CORE_FEATURE',
          `Core feature '${featureKey}' cannot be disabled globally.`,
          featureKey,
          planFeature ? formatLimit(planFeature.limitValue, planFeature.limitUnit) : null
        );
      }
      return buildResult(
        false,
        SOURCE.GLOBAL_FLAG,
        'GLOBAL_DISABLED',
        globalFlag.reason || `Feature '${featureKey}' is globally disabled.`,
        featureKey
      );
    }

    const effectiveLimit = override && override.isEnabled
      ? formatLimit(override.limitValue, override.limitUnit)
      : (planFeature ? formatLimit(planFeature.limitValue, planFeature.limitUnit) : null);

    return buildResult(
      true,
      SOURCE.GLOBAL_FLAG,
      'GLOBAL_ENABLED',
      globalFlag.reason || `Feature '${featureKey}' is globally enabled.`,
      featureKey,
      effectiveLimit
    );
  }

  // 2. School Feature Override Check
  if (override) {
    if (systemFeature.isCore && !override.isEnabled) {
      return buildResult(
        true,
        SOURCE.CORE,
        'CORE_FEATURE',
        `Core feature '${featureKey}' cannot be disabled.`,
        featureKey,
        planFeature ? formatLimit(planFeature.limitValue, planFeature.limitUnit) : null
      );
    }

    return buildResult(
      override.isEnabled,
      SOURCE.SCHOOL_OVERRIDE,
      override.isEnabled ? 'OVERRIDE_ENABLED' : 'OVERRIDE_DISABLED',
      override.reason || `School specific override for '${featureKey}'.`,
      featureKey,
      override.isEnabled ? formatLimit(override.limitValue, override.limitUnit) : null
    );
  }

  // 3. Core Infrastructure Feature Check
  if (systemFeature.isCore) {
    return buildResult(
      true,
      SOURCE.CORE,
      'CORE_FEATURE',
      `Core feature '${featureKey}' is always enabled.`,
      featureKey,
      planFeature ? formatLimit(planFeature.limitValue, planFeature.limitUnit) : null
    );
  }

  // 4. Active Subscription Check (re-verify expiry against `now` in case context was served from cache)
  const subExpired = activeSubscription && (
    (activeSubscription.startsAt && new Date(activeSubscription.startsAt) > now) ||
    (activeSubscription.expiresAt && new Date(activeSubscription.expiresAt) <= now) ||
    (activeSubscription.status === 'TRIAL' && activeSubscription.trialEndsAt && new Date(activeSubscription.trialEndsAt) <= now)
  );
  if (!activeSubscription || subExpired) {
    return buildResult(false, SOURCE.NO_SUBSCRIPTION, 'NO_ACTIVE_SUBSCRIPTION', 'No active subscription found for this school.', featureKey);
  }

  // 5. Plan Feature Mapping Check
  const planName = activeSubscription.plan?.name || 'current';
  if (planFeature) {
    if (planFeature.isEnabled) {
      return buildResult(
        true,
        SOURCE.PLAN,
        'FEATURE_INCLUDED',
        `Included in ${planName} plan.`,
        featureKey,
        formatLimit(planFeature.limitValue, planFeature.limitUnit)
      );
    }
    return buildResult(false, SOURCE.PLAN, 'FEATURE_DISABLED_IN_PLAN', `Explicitly disabled in ${planName} plan.`, featureKey);
  }

  // Fallback: Not explicitly mapped to the plan
  return buildResult(false, SOURCE.PLAN, 'FEATURE_NOT_INCLUDED', `Not included in ${planName} plan.`, featureKey);
};

/**
 * Evaluates access to all active system features for the given context.
 *
 * @param {Object} context The loaded feature context
 * @param {Date} [now=new Date()] Reference timestamp for expiry checks
 * @returns {Record<string, Object>} A dictionary mapping featureKey to its resolution object
 */
export const resolveAllFeatures = (context, now = new Date()) => {
  const result = {};
  for (const feature of (context?.allSystemFeatures || [])) {
    result[feature.key] = evaluateAccess(context, feature.key, now);
  }
  return result;
};
