import type { Role } from '../types/auth';

/**
 * Resolve a frontend route from a notification's entityType and entityId.
 *
 * Single source of truth for entity -> route mapping (copied from
 * frontend/src/lib/resolveNotificationRoute.js).
 */
export function resolveNotificationRoute(
  entityType?: string | null,
  _entityId?: string | null,
  _userRole?: Role | string | null
): string {
  switch (entityType) {
    case 'notice':
      return '/';
    case 'assignment':
      return '/assignments';
    case 'invoice':
    case 'payment':
      return '/fees';
    default:
      return '/notifications';
  }
}
