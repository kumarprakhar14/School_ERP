import { describe, expect, it } from 'vitest';
import {
  buildMonthGrid,
  formatDateIST,
  formatINR,
  formatPaiseINR,
  formatRelativeTime,
  inrToPaise,
  paiseToINR,
  shiftYMD,
  toISTDateString,
} from '../src/index';

describe('money formatters (INR / paise)', () => {
  it('converts paise to INR and back without float drift', () => {
    expect(paiseToINR(12550)).toBe(125.5);
    expect(paiseToINR(100)).toBe(1);
    expect(paiseToINR(0)).toBe(0);
    expect(inrToPaise(19.99)).toBe(1999);
    expect(inrToPaise(125.5)).toBe(12550);
  });

  it('formats Indian numbering system deterministically', () => {
    expect(formatINR(500)).toBe('₹500');
    expect(formatINR(1234)).toBe('₹1,234');
    expect(formatINR(100000)).toBe('₹1,00,000');
    expect(formatINR(12345678.5)).toBe('₹1,23,45,678.50');
    expect(formatINR(-150000)).toBe('-₹1,50,000');
    expect(formatINR(100000, { showSymbol: false, decimals: 2 })).toBe('1,00,000.00');
  });

  it('formats integer paise amounts via formatPaiseINR', () => {
    expect(formatPaiseINR(250000)).toBe('₹2,500');
    expect(formatPaiseINR(250050)).toBe('₹2,500.50');
    expect(formatPaiseINR(99)).toBe('₹0.99');
  });
});

describe('IST date formatters (UTC+05:30 boundary parity)', () => {
  it('crosses calendar date strictly at 18:30:00Z (00:00:00 IST)', () => {
    // 18:29:59.999Z === 23:59:59.999 IST on Dec 10
    expect(toISTDateString('2026-12-10T18:29:59.999Z')).toBe('2026-12-10');
    // 18:30:00.000Z === 00:00:00.000 IST on Dec 11
    expect(toISTDateString('2026-12-10T18:30:00.000Z')).toBe('2026-12-11');
  });

  it('does not shift early-morning IST times backward to previous UTC day', () => {
    // 2026-12-09T20:00:00Z === 2026-12-10 01:30 AM IST (where toISOString().split('T')[0] fails)
    const earlyMorningIST = '2026-12-09T20:00:00.000Z';
    expect(toISTDateString(earlyMorningIST)).toBe('2026-12-10');
    expect(formatDateIST(earlyMorningIST, 'datetime')).toBe('10 Dec 2026, 1:30 AM');
    expect(formatDateIST(earlyMorningIST, 'dd-mm-yyyy')).toBe('10/12/2026');
    expect(formatDateIST(earlyMorningIST, 'long')).toBe('Thu, 10 Dec 2026');
  });

  it('treats bare YYYY-MM-DD as that IST calendar day', () => {
    expect(toISTDateString('2026-01-01')).toBe('2026-01-01');
    expect(formatDateIST('2026-01-01', 'medium')).toBe('1 Jan 2026');
  });

  it('formats relative time deterministically', () => {
    const now = new Date('2026-12-10T12:00:00.000Z');
    expect(formatRelativeTime('2026-12-10T11:59:30.000Z', now)).toBe('Just now');
    expect(formatRelativeTime('2026-12-10T11:55:00.000Z', now)).toBe('5 minutes ago');
    expect(formatRelativeTime('2026-12-10T10:00:00.000Z', now)).toBe('2 hours ago');
    expect(formatRelativeTime('2026-12-09T12:00:00.000Z', now)).toBe('yesterday');
    expect(formatRelativeTime('2026-12-01T12:00:00.000Z', now)).toBe('1 Dec 2026');
  });
});

describe('YMD calendar helpers (shiftYMD / buildMonthGrid)', () => {
  it('shifts days across month and year boundaries without drift', () => {
    expect(shiftYMD('2026-03-05', 1)).toBe('2026-03-06');
    expect(shiftYMD('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftYMD('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftYMD('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftYMD('2028-02-28', 1)).toBe('2028-02-29'); // leap year
    expect(shiftYMD('2026-02-28', 1)).toBe('2026-03-01'); // non-leap
    expect(shiftYMD('2026-03-05', 0)).toBe('2026-03-05');
    expect(shiftYMD('not-a-date', 3)).toBe('not-a-date'); // passthrough on invalid input
  });

  it('builds whole Monday-first weeks containing every day of the month', () => {
    for (const year of [2026, 2028]) {
      for (let month = 1; month <= 12; month += 1) {
        const cells = buildMonthGrid(year, month);
        expect(cells.length % 7).toBe(0);
        const inMonthDays = cells.filter((c) => c.inMonth).map((c) => c.day);
        const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
        expect(inMonthDays).toHaveLength(totalDays);
        expect(inMonthDays[0]).toBe(1);
        expect(inMonthDays[totalDays - 1]).toBe(totalDays);
        // First cell always falls on a Monday
        const firstCell = cells[0];
        expect(firstCell).toBeDefined();
        const [firstY, firstM, firstD] = (firstCell?.ymd ?? '').split('-').map(Number);
        expect(new Date(Date.UTC(firstY!, firstM! - 1, firstD!)).getUTCDay()).toBe(1);
        // Leading padding exists only when the month does not start on a Monday
        const monthStartsMonday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7 === 0;
        expect(firstCell?.inMonth).toBe(monthStartsMonday);
        // Cells stay chronologically ordered
        for (let i = 1; i < cells.length; i += 1) {
          expect((cells[i]?.ymd ?? '') > (cells[i - 1]?.ymd ?? '')).toBe(true);
        }
      }
    }
  });

  it('marks today correctly in a grid built around it', () => {
    const cells = buildMonthGrid(2026, 3);
    const today = cells.find((c) => c.ymd === '2026-03-15');
    expect(today).toBeDefined();
    expect(today?.inMonth).toBe(true);
    expect(today?.day).toBe(15);
  });
});
