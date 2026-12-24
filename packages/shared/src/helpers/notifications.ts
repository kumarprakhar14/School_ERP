import { type DateInput, toISTDateParts } from '../formatters/date';

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type NotificationTimeGroup = 'Today' | 'Yesterday' | 'This Week' | 'Older';

export const NOTIFICATION_GROUP_ORDER: readonly NotificationTimeGroup[] = [
  'Today',
  'Yesterday',
  'This Week',
  'Older',
] as const;

function istMidnightEpochMs(dateInput: DateInput): number | null {
  const parts = toISTDateParts(dateInput);
  if (!parts) return null;
  return Date.UTC(parts.year, parts.month - 1, parts.day) - IST_OFFSET_MS;
}

/**
 * Groups notifications by deterministic Asia/Kolkata calendar day buckets:
 * Today, Yesterday, This Week (last 7 IST calendar days), and Older.
 */
export function groupNotificationsByISTDate<T extends { createdAt: DateInput }>(
  notifications: readonly T[],
  now: DateInput = new Date()
): Record<NotificationTimeGroup, T[]> {
  const groups: Record<NotificationTimeGroup, T[]> = {
    Today: [],
    Yesterday: [],
    'This Week': [],
    Older: [],
  };

  const todayMidnightMs = istMidnightEpochMs(now);
  if (todayMidnightMs === null) return groups;

  const yesterdayMidnightMs = todayMidnightMs - DAY_MS;
  const weekStartMidnightMs = todayMidnightMs - 7 * DAY_MS;

  for (const item of notifications) {
    const itemMidnightMs = istMidnightEpochMs(item.createdAt);
    if (itemMidnightMs === null) {
      groups.Older.push(item);
      continue;
    }

    if (itemMidnightMs >= todayMidnightMs) {
      groups.Today.push(item);
    } else if (itemMidnightMs >= yesterdayMidnightMs) {
      groups.Yesterday.push(item);
    } else if (itemMidnightMs >= weekStartMidnightMs) {
      groups['This Week'].push(item);
    } else {
      groups.Older.push(item);
    }
  }

  return groups;
}
