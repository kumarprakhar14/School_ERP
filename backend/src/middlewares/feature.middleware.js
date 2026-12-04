import { loadFeatureContext } from '../services/featureContextLoader.js';
import { evaluateAccess } from '../services/featureEvaluator.js';

/**
 * Express middleware to enforce feature access controls.
 *
 * Can be called with a simple string:
 *   requireFeature('attendance')
 *
 * Or with an options object for extensibility:
 *   requireFeature({ feature: 'attendance', minimumLimit: 100 })
 *   requireFeature({ feature: 'students', getUsage: (req) => countStudents(req.user.schoolId) })
 *
 * @param {string|Object} options
 */
export const requireFeature = (options) => {
  const featureKey = typeof options === 'string' ? options : options?.feature;
  if (!featureKey || typeof featureKey !== 'string') {
    throw new Error('requireFeature requires a non-empty feature key');
  }

  return async (req, res, next) => {
    try {
      const schoolId = req.user?.schoolId;

      // If there is no school context (e.g. Super Admin global action), allow SUPER_ADMIN
      if (!schoolId) {
        if (req.user?.role === 'SUPER_ADMIN') {
          return next();
        }
        return res.status(403).json({
          error: 'Feature evaluation requires a school context',
          code: 'MISSING_SCHOOL_CONTEXT',
          message: 'Feature evaluation requires a school context'
        });
      }

      const context = await loadFeatureContext(schoolId);
      const resolution = evaluateAccess(context, featureKey);

      if (!resolution.enabled) {
        return res.status(403).json({
          error: 'Feature Not Available',
          code: resolution.code,
          message: resolution.message,
          resolution
        });
      }

      // Extensibility hook: check minimum limit or dynamic usage quota if requested
      if (typeof options === 'object' && options !== null) {
        const limitValue = resolution.limit?.value;

        if (
          options.minimumLimit !== undefined &&
          options.minimumLimit !== null &&
          limitValue !== undefined &&
          limitValue !== null &&
          limitValue < options.minimumLimit
        ) {
          return res.status(403).json({
            error: 'Feature Limit Exceeded',
            code: 'FEATURE_LIMIT_EXCEEDED',
            message: `Plan limit (${limitValue}) is below required minimum (${options.minimumLimit}).`,
            resolution,
            requiredLimit: options.minimumLimit
          });
        }

        if (
          typeof options.getUsage === 'function' &&
          limitValue !== undefined &&
          limitValue !== null
        ) {
          const currentUsage = await options.getUsage(req, resolution);
          if (currentUsage >= limitValue) {
            return res.status(403).json({
              error: 'Feature Limit Exceeded',
              code: 'FEATURE_LIMIT_EXCEEDED',
              message: `Usage limit reached (${currentUsage}/${limitValue} ${resolution.limit?.unit || 'UNITS'}).`,
              resolution,
              currentUsage
            });
          }
        }
      }

      // Attach the full resolution object to the request so subsequent controllers can use it
      req.feature = resolution;

      next();
    } catch (err) {
      // Pass unexpected internal errors to the global error handler
      next(err);
    }
  };
};
