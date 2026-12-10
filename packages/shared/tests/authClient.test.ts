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
  it('maps known entity types to routes and falls back to /notifications', () => {
    expect(resolveNotificationRoute('notice', 'n1', 'STUDENT')).toBe('/');
    expect(resolveNotificationRoute('assignment', 'a1', 'STUDENT')).toBe('/assignments');
    expect(resolveNotificationRoute('invoice', 'i1', 'STUDENT')).toBe('/fees');
    expect(resolveNotificationRoute('payment', 'p1', 'ADMIN')).toBe('/fees');
    expect(resolveNotificationRoute('unknown', null, 'TEACHER')).toBe('/notifications');
  });
});

describe('createApiClient', () => {
  it('triggers onForceLogout and clears tokens for disabled/archived/expired 401 codes', async () => {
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
          data: { code: 'ACCOUNT_DISABLED', message: 'Account disabled' },
        },
      });
    };

    await expect(api.get('/auth/me')).rejects.toThrow();
    expect(onForceLogout).toHaveBeenCalledWith({
      code: 'ACCOUNT_DISABLED',
      message: 'Account disabled',
    });
    expect(await storage.getToken()).toBeNull();
    expect(await storage.getRefreshToken()).toBeNull();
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
    expect(await storage.getToken()).toBeNull();
    expect(onThemeColorChange).toHaveBeenLastCalledWith('#3b82f6');
  });
});
