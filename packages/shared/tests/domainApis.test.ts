import { describe, expect, it, vi } from 'vitest';
import type { AxiosInstance } from 'axios';
import { createDomainApis } from '../src/api/createDomainApis';

function createMockAxios() {
  return {
    get: vi.fn().mockResolvedValue({ data: [] }),
    post: vi.fn().mockResolvedValue({ data: { message: 'ok' } }),
    put: vi.fn().mockResolvedValue({ data: { message: 'ok' } }),
    patch: vi.fn().mockResolvedValue({ data: { message: 'ok' } }),
    delete: vi.fn().mockResolvedValue({ data: { message: 'ok' } }),
  } as unknown as AxiosInstance & {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
}

describe('createDomainApis', () => {
  it('unwraps paginated and legacy responses on list endpoints', async () => {
    const api = createMockAxios();
    api.get.mockResolvedValueOnce({
      data: {
        bugs: [{ id: 'b1', title: 'Crash' }],
      },
      headers: { 'X-Total-Count': '1', 'X-Current-Page': '1', 'X-Limit': '20', 'X-Total-Pages': '1' },
    });

    const domains = createDomainApis(api);
    const result = await domains.bugs.list({ page: 1, limit: 20 });

    expect(api.get).toHaveBeenCalledWith('/bugs', { params: { page: 1, limit: 20 } });
    expect(result.data).toEqual([{ id: 'b1', title: 'Crash' }]);
    expect(result.pagination?.total).toBe(1);
  });

  it('builds FormData cleanly for RN multipart uploads without stringifying file objects', async () => {
    const api = createMockAxios();
    const domains = createDomainApis(api);

    await domains.fees.submitUpi('inv-1', {
      utr: 'UTR123456',
      screenshot: { uri: 'file:///tmp/pay.jpg', name: 'pay.jpg', type: 'image/jpeg' },
    });

    expect(api.post).toHaveBeenCalledTimes(1);
    const [url, body, config] = api.post.mock.calls[0]!;
    expect(url).toBe('/fees/upi/inv-1/submit');
    expect(config).toEqual({ headers: { 'Content-Type': 'multipart/form-data' } });
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get('utr')).toBe('UTR123456');
  });

  it('posts JSON when updating a user without a new profilePic', async () => {
    const api = createMockAxios();
    const domains = createDomainApis(api);

    await domains.users.update('user-1', { name: 'Aarav', profileData: { sectionId: 'sec-1' } });
    expect(api.put).toHaveBeenCalledWith('/users/user-1', {
      name: 'Aarav',
      profileData: { sectionId: 'sec-1' },
    });
  });
});
