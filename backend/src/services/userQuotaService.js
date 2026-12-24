import { AppError } from '../errors/index.js';
import { FEATURES } from '../config/features.js';
import { loadFeatureContext } from './featureContextLoader.js';
import { evaluateAccess } from './featureEvaluator.js';

const ROLE_TO_FEATURE = {
  STUDENT: FEATURES.STUDENTS,
  TEACHER: FEATURES.TEACHERS,
};

/**
 * Acquires a transaction-scoped advisory lock per (schoolId, role) so concurrent
 * creates, bulk imports, role changes, and restores cannot exceed plan quotas.
 */
const acquireQuotaLock = async (tx, schoolId, role) => {
  if (typeof tx?.$executeRaw === 'function') {
    const lockKey = `quota:${schoolId}:${role}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
  }
};

/**
 * Enforces plan feature availability and limitValue quota inside a Prisma transaction.
 * No-op when schoolId is null (SUPER_ADMIN) or role is not STUDENT/TEACHER.
 */
export const assertUserQuotaInTx = async (tx, schoolId, role, additionalCount = 1) => {
  const featureKey = ROLE_TO_FEATURE[role];
  if (!schoolId || !featureKey || additionalCount <= 0) {
    return;
  }

  await acquireQuotaLock(tx, schoolId, role);

  const context = await loadFeatureContext(schoolId, { db: tx, bypassCache: true });
  const resolution = evaluateAccess(context, featureKey);

  if (!resolution.enabled) {
    const err = new AppError(resolution.message || `Feature '${featureKey}' is not available.`, 403);
    err.code = resolution.code || 'FEATURE_NOT_AVAILABLE';
    throw err;
  }

  const limitValue = resolution.limit?.value;
  if (limitValue !== undefined && limitValue !== null) {
    const currentUsage = await tx.user.count({
      where: { schoolId, role, isArchived: false },
    });
    if (currentUsage + additionalCount > limitValue) {
      const unit = resolution.limit?.unit || 'UNITS';
      const err = new AppError(
        `Usage limit reached (${currentUsage}/${limitValue} ${unit}; cannot add ${additionalCount}).`,
        403
      );
      err.code = 'FEATURE_LIMIT_EXCEEDED';
      throw err;
    }
  }
};

/**
 * Safe helper returning whether a feature key is enabled for a loaded feature context.
 */
export const isFeatureEnabled = (featureContext, featureKey) => {
  if (!featureContext) return true;
  return Boolean(evaluateAccess(featureContext, featureKey).enabled);
};
