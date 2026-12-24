import axios from 'axios';
import { describe, expect, it, vi } from 'vitest';
import {
  createApiClient,
  createAuthStore,
  resolveNotificationRoute,
  type AuthUser,
  type TokenStorage,
} from '../src/index';

function createMemoryStorage(initial?: { token?: string; refreshToken?: string }): TokenStorage {
  let token: string | null = initial?.token ?? null;
  let refreshToken: string | null = initial?.refreshToken ?? null;
  return {
    getToken: () => token,
    setToken: (t) => {
      token = t;
    },
    getRefreshToken: () => refreshToken,
    setRefreshToken: (rt) => {
      refreshToken = rt;
    },
    clearTokens: () => {
      token = null;
      refreshToken = null;
    },
  };
}

describe('resolveNotificationRoute', () => {
  it('maps known entity types to routes and falls back to /notifications or /fees', () => {
    expect(resolveNotificationRoute('notice', 'n1', 'STUDENT')).toBe('/');
    expect(resolveNotificationRoute('assignment', 'a1', 'STUDENT')).toBe('/assignments');
    expect(resolveNotificationRoute('invoice', 'i1', 'STUDENT')).toBe('/invoices/i1');
    expect(resolveNotificationRoute('invoice', null, 'STUDENT')).toBe('/fees');
    expect(resolveNotificationRoute('payment', 'p1', 'ADMIN')).toBe('/payments/p1');
    expect(resolveNotificationRoute('payment', null, 'ADMIN')).toBe('/fees');
    expect(resolveNotificationRoute('unknown', null, 'TEACHER')).toBe('/notifications');
  });
});

describe('createApiClient', () => {
  it('triggers onForceLogout and clears tokens for disabled/archived/inactive/expired 401 codes', async () => {
    for (const code of [
      'ACCOUNT_DISABLED',
      'ACCOUNT_ARCHIVED',
      'SCHOOL_EXPIRED',
      'SCHOOL_ARCHIVED',
      'SCHOOL_INACTIVE',
    ] as const) {
      const storage = createMemoryStorage({ token: 't1', refreshToken: 'r1' });
      const onForceLogout = vi.fn();

      const api = createApiClient({
        baseURL: 'http://localhost:5000/api',
        storage,
        callbacks: { onForceLogout },
      });

      api.defaults.adapter = async (config) => {
        throw Object.assign(new Error('Unauthorized'), {
          config,
          response: {
            status: 401,
            data: { code, message: `Reason: ${code}` },
          },
        });
      };

      await expect(api.get('/auth/me')).rejects.toThrow();
      expect(onForceLogout).toHaveBeenCalledWith({
        code,
        message: `Reason: ${code}`,
      });
      expect(await storage.getToken()).toBeNull();
      expect(await storage.getRefreshToken()).toBeNull();
    }
  });

  it('does not attempt refresh for non-expired 401 codes (e.g. INVALID_TOKEN)', async () => {
    const storage = createMemoryStorage({ token: 't1', refreshToken: 'r1' });
    const onUnauthorized = vi.fn();
    const postSpy = vi.spyOn(axios, 'post');

    const api = createApiClient({
      baseURL: 'http://localhost:5000/api',
      storage,
      callbacks: { onUnauthorized },
    });

    api.defaults.adapter = async (config) => {
      throw Object.assign(new Error('Invalid token'), {
        config,
        response: { status: 401, data: { code: 'INVALID_TOKEN', message: 'Invalid token' } },
      });
    };

    try {
      await expect(api.get('/notices')).rejects.toThrow();
      expect(postSpy).not.toHaveBeenCalled();
      expect(onUnauthorized).toHaveBeenCalledWith({
        code: 'INVALID_TOKEN',
        message: 'Invalid token',
      });
      expect(await storage.getToken()).toBeNull();
    } finally {
      postSpy.mockRestore();
    }
  });

  it('skips refresh and logout callbacks for /auth/login, /auth/logout, and _skipAuthRefresh', async () => {
    const storage = createMemoryStorage({ token: 't1', refreshToken: 'r1' });
    const onUnauthorized = vi.fn();
    const postSpy = vi.spyOn(axios, 'post');

    const api = createApiClient({
      baseURL: 'http://localhost:5000/api',
      storage,
      callbacks: { onUnauthorized },
    });

    api.defaults.adapter = async (config) => {
      throw Object.assign(new Error('Unauthorized'), {
        config,
        response: { status: 401, data: { code: 'TOKEN_EXPIRED' } },
      });
    };

    try {
      await expect(api.post('/auth/login', {})).rejects.toThrow();
      await expect(api.post('/auth/logout', {})).rejects.toThrow();
      await expect(
        api.get('/probe', { _skipAuthRefresh: true } as Record<string, unknown>)
      ).rejects.toThrow();
      expect(postSpy).not.toHaveBeenCalled();
      expect(onUnauthorized).not.toHaveBeenCalled();
      expect(await storage.getToken()).toBe('t1');
    } finally {
      postSpy.mockRestore();
    }
  });

  it('preserves explicit Authorization header without overwriting it from storage', async () => {
    const storage = createMemoryStorage({ token: 'stored-token' });
    const api = createApiClient({
      baseURL: 'http://localhost:5000/api',
      storage,
    });

    let seenAuth = '';
    api.defaults.adapter = async (config) => {
      seenAuth = String(config.headers?.Authorization ?? '');
      return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await api.get('/check', { headers: { Authorization: 'Bearer explicit-token' } });
    expect(seenAuth).toBe('Bearer explicit-token');
  });

  it('clears tokens and calls onUnauthorized if /auth/refresh omits access token', async () => {
    const storage = createMemoryStorage({ token: 'expired', refreshToken: 'ref-1' });
    const onUnauthorized = vi.fn();
    const postSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: {} });

    const api = createApiClient({
      baseURL: 'http://localhost:5000/api',
      storage,
      callbacks: { onUnauthorized },
    });

    api.defaults.adapter = async (config) => {
      throw Object.assign(new Error('Expired'), {
        config,
        response: { status: 401, data: { code: 'TOKEN_EXPIRED' } },
      });
    };

    try {
      await expect(api.get('/notices')).rejects.toThrow();
      expect(onUnauthorized).toHaveBeenCalledTimes(1);
      expect(await storage.getToken()).toBeNull();
    } finally {
      postSpy.mockRestore();
    }
  });

  it('triggers onForbidden for SCHOOL_EXPIRED_ADMIN 403', async () => {
    const storage = createMemoryStorage({ token: 't1' });
    const onForbidden = vi.fn();
    const api = createApiClient({
      baseURL: 'http://localhost:5000/api',
      storage,
      callbacks: { onForbidden },
    });

    api.defaults.adapter = async (config) => {
      throw Object.assign(new Error('Forbidden'), {
        config,
        response: {
          status: 403,
          data: { code: 'SCHOOL_EXPIRED_ADMIN', message: 'Renew plan' },
        },
      });
    };

    await expect(api.get('/fees')).rejects.toThrow();
    expect(onForbidden).toHaveBeenCalledWith({
      code: 'SCHOOL_EXPIRED_ADMIN',
      message: 'Renew plan',
    });
  });

  it('uses a single-flight /auth/refresh request for concurrent 401 responses', async () => {
    const storage = createMemoryStorage({ token: 'expired-token', refreshToken: 'valid-refresh' });
    const onTokensUpdated = vi.fn();
    const postSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { token: 'fresh-token', refreshToken: 'fresh-refresh' },
    });

    const api = createApiClient({
      baseURL: 'http://localhost:5000/api',
      storage,
      callbacks: { onTokensUpdated },
    });

    let callCount = 0;
    api.defaults.adapter = async (config) => {
      callCount += 1;
      const authHeader = String(config.headers?.Authorization ?? '');
      if (authHeader === 'Bearer expired-token') {
        throw Object.assign(new Error('Token expired'), {
          config,
          response: { status: 401, data: { code: 'TOKEN_EXPIRED' } },
        });
      }
      return {
        data: { ok: true, token: authHeader },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const [res1, res2] = await Promise.all([api.get('/a'), api.get('/b')]);
    expect(res1.data.token).toBe('Bearer fresh-token');
    expect(res2.data.token).toBe('Bearer fresh-token');
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(onTokensUpdated).toHaveBeenCalledWith({
      token: 'fresh-token',
      refreshToken: 'fresh-refresh',
    });
    expect(callCount).toBe(4); // 2 initial 401s + 2 retries
    postSpy.mockRestore();
  });
});

describe('createAuthStore', () => {
  it('logs in, updates theme color, consumes pendingRedirect, and logs out', async () => {
    const storage = createMemoryStorage();
    const onThemeColorChange = vi.fn();
    const api = createApiClient({ baseURL: 'http://localhost:5000/api', storage });

    const mockUser: AuthUser = {
      id: 'u1',
      name: 'Demo Admin',
      role: 'ADMIN',
      schoolId: 's1',
      erpId: '660001',
      schoolName: 'Demo School',
      schoolSettings: { themeColor: '#10b981' },
    };

    api.defaults.adapter = async (config) => ({
      data: { message: 'Login successful', token: 'jwt-1', refreshToken: 'ref-1', user: mockUser },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });

    const authStore = createAuthStore({ api, storage, onThemeColorChange });
    authStore.getState().setPendingRedirect('/fees');

    const res = await authStore.getState().login(' 660001 ', 'password123');
    expect(res.success).toBe(true);
    expect(authStore.getState().user?.erpId).toBe('660001');
    expect(onThemeColorChange).toHaveBeenCalledWith('#10b981');
    expect(authStore.getState().consumePendingRedirect()).toBe('/fees');
    expect(authStore.getState().pendingRedirect).toBeNull();

    await authStore.getState().logout();
    expect(authStore.getState().user).toBeNull();
    expect(authStore.getState().isLoggingOut).toBe(true);
    expect(await storage.getToken()).toBeNull();
    expect(onThemeColorChange).toHaveBeenLastCalledWith('#3b82f6');
  });

  it('posts /auth/logout with refreshToken and explicit Authorization header on logout', async () => {
    const storage = createMemoryStorage({ token: 'jwt-1', refreshToken: 'ref-1' });
    const api = createApiClient({ baseURL: 'http://localhost:5000/api', storage });
    let resolveLogout!: (req: { url?: string; data?: unknown; auth?: string }) => void;
    const logoutSeen = new Promise<{ url?: string; data?: unknown; auth?: string }>((resolve) => {
      resolveLogout = resolve;
    });

    api.defaults.adapter = async (config) => {
      resolveLogout({
        url: config.url,
        data: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
        auth: String(config.headers?.Authorization ?? ''),
      });
      return { data: { message: 'Logged out' }, status: 200, statusText: 'OK', headers: {}, config };
    };

    const authStore = createAuthStore({ api, storage });
    await authStore.getState().logout();

    expect(await storage.getToken()).toBeNull();
    expect(await storage.getRefreshToken()).toBeNull();
    expect(authStore.getState().isLoggingOut).toBe(true);

    expect(await logoutSeen).toEqual({
      url: '/auth/logout',
      data: { refreshToken: 'ref-1' },
      auth: 'Bearer jwt-1',
    });
  });

  it('preserves tokens on transient 500 errors in fetchProfile and clears them on 401/403', async () => {
    const storage = createMemoryStorage({ token: 'jwt-1', refreshToken: 'ref-1' });
    const api = createApiClient({ baseURL: 'http://localhost:5000/api', storage });
    const authStore = createAuthStore({ api, storage });

    api.defaults.adapter = async (config) => {
      throw Object.assign(new Error('Server error'), {
        config,
        response: { status: 500, data: { message: 'Temporary failure' } },
      });
    };

    await authStore.getState().fetchProfile();
    expect(await storage.getToken()).toBe('jwt-1');
    expect(await storage.getRefreshToken()).toBe('ref-1');
    expect(authStore.getState().isInitialized).toBe(true);

    api.defaults.adapter = async (config) => {
      throw Object.assign(new Error('Forbidden'), {
        config,
        response: { status: 403, data: { message: 'Forbidden' } },
      });
    };

    await authStore.getState().fetchProfile();
    expect(await storage.getToken()).toBeNull();
    expect(await storage.getRefreshToken()).toBeNull();
    expect(authStore.getState().user).toBeNull();
  });
});
