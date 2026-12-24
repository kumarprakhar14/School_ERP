import { describe, expect, it } from 'vitest';
import { groupNotificationsByISTDate } from '../src/helpers/notifications';

describe('notification grouping helpers', () => {
  it('groups notifications across IST midnight boundaries (00:00–05:29 IST)', () => {
    // 2026-12-11T01:00:00+05:30 (which is 2026-12-10T19:30:00Z in UTC)
    const nowIST = '2026-12-11T01:00:00+05:30';

    const items = [
      { id: 'today-after-midnight', createdAt: '2026-12-10T19:00:00.000Z' }, // 00:30 IST Dec 11
      { id: 'yesterday-late', createdAt: '2026-12-10T18:00:00.000Z' }, // 23:30 IST Dec 10
      { id: 'this-week', createdAt: '2026-12-06T12:00:00+05:30' },
      { id: 'older', createdAt: '2026-11-20T12:00:00+05:30' },
    ];

    const grouped = groupNotificationsByISTDate(items, nowIST);

    expect(grouped.Today.map((i) => i.id)).toEqual(['today-after-midnight']);
    expect(grouped.Yesterday.map((i) => i.id)).toEqual(['yesterday-late']);
    expect(grouped['This Week'].map((i) => i.id)).toEqual(['this-week']);
    expect(grouped.Older.map((i) => i.id)).toEqual(['older']);
  });
});
