import prisma from '../utils/db.js';

export const ACTIVE_SUBSCRIPTION_STATUSES = ['ACTIVE', 'TRIAL', 'GRACE_PERIOD'];

const DEFAULT_CACHE_TTL_MS = 30 * 1000;
const MAX_CACHE_ENTRIES = 500;
const contextCache = new Map();

const setBoundedCache = (schoolId, entry) => {
  const now = Date.now();
  for (const [key, val] of contextCache.entries()) {
    if (val.expiresAt <= now) {
      contextCache.delete(key);
    }
  }
  if (contextCache.has(schoolId)) {
    contextCache.delete(schoolId);
  } else if (contextCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = contextCache.keys().next().value;
    if (oldestKey !== undefined) contextCache.delete(oldestKey);
  }
  contextCache.set(schoolId, entry);
};

/**
 * Invalidates cached feature context for a specific school.
 * @param {string} schoolId
 */
export const invalidateFeatureContext = (schoolId) => {
  if (schoolId) {
    contextCache.delete(schoolId);
  }
};

/**
 * Invalidates cached feature context for all schools (e.g., on global flag or plan change).
 */
export const invalidateAllFeatureContexts = () => {
  contextCache.clear();
};

/**
 * Loads all feature-related context for a given school from the database.
 * Uses a short-TTL in-memory cache (invalidated on mutations) to avoid redundant
 * multi-query round trips on every request.
 *
 * @param {string} schoolId
 * @param {Object} [options]
 * @param {boolean} [options.bypassCache=false]
 * @param {number} [options.cacheTtlMs=30000]
 * @param {Date} [options.now]
 * @param {Object} [options.db] Optional Prisma client override for testing
 * @returns {Promise<Object>} The fully loaded context
 */
export const loadFeatureContext = async (schoolId, options = {}) => {
  if (!schoolId) {
    throw new Error('schoolId is required to load feature context');
  }

  const {
    bypassCache = false,
    cacheTtlMs = DEFAULT_CACHE_TTL_MS,
    now = new Date(),
    db = prisma
  } = options;

  const useCache = !bypassCache && !options.db && !options.now && cacheTtlMs > 0;
  if (useCache) {
    const cached = contextCache.get(schoolId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.context;
    }
    if (cached) {
      contextCache.delete(schoolId);
    }
  }

  // Run all independent queries concurrently
  const [
    activeSubscription,
    schoolOverrides,
    globalFlags,
    allSystemFeatures
  ] = await Promise.all([
    // 1. Get the current active subscription (must have started and not expired)
    db.schoolSubscription.findFirst({
      where: {
        schoolId,
        status: { in: ACTIVE_SUBSCRIPTION_STATUSES },
        AND: [
          { startsAt: { lte: now } },
          {
            OR: [
              { expiresAt: null },
              { expiresAt: { gt: now } }
            ]
          },
          {
            OR: [
              { status: { not: 'TRIAL' } },
              { trialEndsAt: null },
              { trialEndsAt: { gt: now } }
            ]
          }
        ]
      },
      orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        plan: {
          include: {
            features: true // Pre-fetch the plan's feature mappings
          }
        }
      }
    }),

    // 2. Get active, non-expired school-specific overrides
    db.schoolFeatureOverride.findMany({
      where: {
        schoolId,
        isActive: true,
        OR: [
          { expiresAt: null },
          { expiresAt: { gt: now } }
        ]
      },
      orderBy: { createdAt: 'desc' }
    }),

    // 3. Get active global feature flags
    db.globalFeatureFlag.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' }
    }),

    // 4. Get the master list of all active system features
    db.feature.findMany({
      where: { isActive: true },
      orderBy: [{ category: 'asc' }, { displayOrder: 'asc' }]
    })
  ]);

  const context = {
    schoolId,
    activeSubscription,
    plan: activeSubscription?.plan || null,
    planFeatures: activeSubscription?.plan?.features || [],
    schoolOverrides,
    globalFlags,
    allSystemFeatures
  };

  if (useCache) {
    setBoundedCache(schoolId, {
      context,
      expiresAt: Date.now() + cacheTtlMs
    });
  }

  return context;
};
