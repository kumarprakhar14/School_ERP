import { describe, expect, it } from 'vitest';
import {
  buildAttendanceChartGeometry,
  buildCollectionSnapshotSegments,
  formatActivityTime,
  formatINRCompact,
  getCurrentDateText,
  getGreeting,
  isNoticeEdited,
  resolveDashboardNoticeAudiencePayload,
} from '../src/helpers/dashboard';

describe('dashboard helpers', () => {
  it('computes deterministic IST greeting and date text', () => {
    const morning = new Date('2026-06-12T04:00:00Z');
    expect(getGreeting(morning)).toBe('Good Morning');
    expect(getCurrentDateText(morning)).toBe('Friday, 12 June 2026');

    const afternoon = new Date('2026-06-12T10:00:00Z');
    expect(getGreeting(afternoon)).toBe('Good Afternoon');

    const istMidnight = new Date('2026-06-12T18:30:00Z');
    expect(getGreeting(istMidnight)).toBe('Good Morning');
    expect(getCurrentDateText(istMidnight)).toBe('Saturday, 13 June 2026');
  });

  it('formats compact INR for admin & accounts cards from paise', () => {
    expect(formatINRCompact(12500000, { fromPaise: true })).toBe('₹1.25L');
    expect(formatINRCompact(9500000, { fromPaise: true })).toBe('₹95,000');
    expect(formatINRCompact(250000, { fromPaise: true, includeThousands: true })).toBe('₹2.5K');
    expect(formatINRCompact(75000, { fromPaise: true, includeThousands: true })).toBe('₹750');
  });

  it('formats relative activity timestamps', () => {
    const base = new Date('2026-06-12T10:00:00Z');
    expect(formatActivityTime('2026-06-12T09:59:30Z', base)).toBe('Just now');
    expect(formatActivityTime('2026-06-12T09:45:00Z', base)).toBe('15m ago');
    expect(formatActivityTime('2026-06-12T07:00:00Z', base)).toBe('3h ago');
    expect(formatActivityTime('2026-06-11T09:00:00Z', base)).toBe('Yesterday');
    expect(formatActivityTime('2026-06-01T09:00:00Z', base)).toBe('1 Jun');
  });

  it('builds SVG attendance geometry ignoring null days and centering single day', () => {
    const single = buildAttendanceChartGeometry([
      { date: 'Mon, Jun 8', rate: null },
      { date: 'Tue, Jun 9', rate: 80 },
    ]);
    expect(single.points).toHaveLength(1);
    expect(single.points[0]?.x).toBe(250);
    expect(single.points[0]?.shortDate).toBe('Tue');
    expect(single.linePath).toContain('M 250');

    const multi = buildAttendanceChartGeometry([
      { date: 'Mon, Jun 8', rate: 100 },
      { date: 'Tue, Jun 9', rate: 50 },
      { date: 'Wed, Jun 10', rate: 0 },
    ]);
    expect(multi.points).toHaveLength(3);
    expect(multi.points[0]?.y).toBe(20);
    expect(multi.points[2]?.y).toBe(130);
    expect(multi.areaPath).toMatch(/Z$/);
  });

  it('calculates collection snapshot percentages safely', () => {
    expect(buildCollectionSnapshotSegments(null)).toEqual({
      total: 0,
      paidPct: 0,
      outstandingPct: 0,
      overduePct: 0,
    });
    const seg = buildCollectionSnapshotSegments({
      paidAmount: 5000,
      outstandingAmount: 3000,
      overdueAmount: 2000,
    });
    expect(seg).toEqual({
      total: 10000,
      paidPct: 50,
      outstandingPct: 30,
      overduePct: 20,
    });
  });

  it('normalizes notice targetRoles and edit badge threshold', () => {
    expect(resolveDashboardNoticeAudiencePayload(['TEACHER', 'STUDENT', 'ACCOUNTS'])).toEqual([]);
    expect(resolveDashboardNoticeAudiencePayload(['TEACHER'])).toEqual(['TEACHER']);
    expect(
      isNoticeEdited({
        createdAt: '2026-06-12T10:00:00Z',
        updatedAt: '2026-06-12T10:00:00.500Z',
      })
    ).toBe(false);
    expect(
      isNoticeEdited({
        createdAt: '2026-06-12T10:00:00Z',
        updatedAt: '2026-06-12T10:05:00Z',
      })
    ).toBe(true);
  });
});
