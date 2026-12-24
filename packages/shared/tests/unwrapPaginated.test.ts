import { describe, expect, it } from 'vitest';
import { unwrapData, unwrapPaginated } from '../src/api/unwrapPaginated';

describe('unwrapPaginated', () => {
  it('unwraps canonical { data, pagination } envelopes', () => {
    const res = {
      data: {
        data: [{ id: '1' }, { id: '2' }],
        pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
      },
    };
    const result = unwrapPaginated<{ id: string }>(res);
    expect(result.data).toEqual([{ id: '1' }, { id: '2' }]);
    expect(result.pagination).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
  });

  it('unwraps report envelopes preserving metadata', () => {
    const res = {
      data: {
        metadata: { generatedAt: '2026-12-11', totalCollected: 5000 },
        data: [{ name: 'Class 10' }],
        pagination: { page: 2, limit: 10, total: 15, totalPages: 2 },
      },
    };
    const result = unwrapPaginated<{ name: string }>(res);
    expect(result.data).toEqual([{ name: 'Class 10' }]);
    expect(result.metadata).toEqual({ generatedAt: '2026-12-11', totalCollected: 5000 });
    expect(result.pagination?.total).toBe(15);
  });

  it('unwraps legacy { bugs } envelope and case-insensitive X-Total headers', () => {
    const res = {
      data: { bugs: [{ id: 'b1' }] },
      headers: {
        'X-Total-Count': '42',
        'X-Current-Page': '3',
        'X-Limit': '10',
        'X-Total-Pages': '5',
      },
    };
    const result = unwrapPaginated<{ id: string }>(res);
    expect(result.data).toEqual([{ id: 'b1' }]);
    expect(result.pagination).toEqual({
      page: 3,
      limit: 10,
      total: 42,
      totalPages: 5,
    });
  });

  it('unwraps { notifications, pagination } shape', () => {
    const res = {
      data: {
        notifications: [{ id: 'n1' }],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        unreadCount: 1,
      },
    };
    const result = unwrapPaginated<{ id: string }>(res);
    expect(result.data).toEqual([{ id: 'n1' }]);
    expect(result.pagination?.totalPages).toBe(1);
  });

  it('unwraps raw unpaginated arrays cleanly', () => {
    const res = { data: [{ id: 'a' }, { id: 'b' }] };
    expect(unwrapData<{ id: string }>(res)).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(unwrapPaginated(res).pagination).toBeNull();
  });

  it('builds pagination from headers for raw arrays', () => {
    const res = {
      data: [{ id: 'a' }],
      headers: {
        'x-total-count': '25',
        'x-limit': '10',
      },
    };
    expect(unwrapPaginated(res).pagination).toEqual({
      page: 1,
      limit: 10,
      total: 25,
      totalPages: 3,
    });
  });
});
