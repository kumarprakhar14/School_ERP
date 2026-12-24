import axios, {
  type AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { AuthForceLogoutCode, RefreshResponse } from '../types/auth';

export interface TokenStorage {
  getToken: () => string | null | Promise<string | null>;
  setToken: (token: string) => void | Promise<void>;
  getRefreshToken: () => string | null | Promise<string | null>;
  setRefreshToken: (token: string) => void | Promise<void>;
  clearTokens: () => void | Promise<void>;
}

export interface ApiClientCallbacks {
  onTokensUpdated?: (tokens: { token: string; refreshToken?: string }) => void | Promise<void>;
  onForceLogout?: (info: { code: AuthForceLogoutCode; message: string }) => void | Promise<void>;
  onUnauthorized?: (info: { code?: string; message?: string }) => void | Promise<void>;
  onForbidden?: (info: { code?: string; message?: string }) => void | Promise<void>;
}

export interface CreateApiClientConfig {
  baseURL: string;
  storage: TokenStorage;
  callbacks?: ApiClientCallbacks;
  timeoutMs?: number;
}

export interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
  _skipAuthRefresh?: boolean;
}

interface ApiErrorPayload {
  code?: string;
  message?: string;
}

const FORCE_LOGOUT_CODES = new Set<string>([
  'ACCOUNT_DISABLED',
  'ACCOUNT_ARCHIVED',
  'SCHOOL_EXPIRED',
  'SCHOOL_ARCHIVED',
  'SCHOOL_INACTIVE',
]);

export function createApiClient(config: CreateApiClientConfig): AxiosInstance {
  const { baseURL, storage, callbacks = {}, timeoutMs = 15000 } = config;

  const api = axios.create({
    baseURL,
    timeout: timeoutMs,
  });

  let isRefreshing = false;
  let forceLogoutInFlight = false;
  let failedQueue: Array<{
    resolve: (token: string) => void;
    reject: (error: unknown) => void;
  }> = [];

  const processQueue = (error: unknown, token: string | null = null) => {
    for (const pending of failedQueue) {
      if (error || !token) {
        pending.reject(error);
      } else {
        pending.resolve(token);
      }
    }
    failedQueue = [];
  };

  api.interceptors.request.use(async (reqConfig) => {
    const hasExplicitAuth =
      typeof reqConfig.headers?.has === 'function'
        ? reqConfig.headers.has('Authorization')
        : Boolean(reqConfig.headers?.Authorization || reqConfig.headers?.authorization);

    if (!hasExplicitAuth) {
      const token = await storage.getToken();
      if (token) {
        reqConfig.headers.Authorization = `Bearer ${token}`;
      }
    }
    return reqConfig;
  });

  api.interceptors.response.use(
    (response) => response,
    async (error: AxiosError<ApiErrorPayload>) => {
      const originalRequest = error.config as RetryableRequestConfig | undefined;
      const status = error.response?.status;
      const code = error.response?.data?.code;
      const message = error.response?.data?.message;

      if (status === 401) {
        const requestUrl = originalRequest?.url || '';
        if (
          originalRequest?._skipAuthRefresh ||
          requestUrl.includes('/auth/login') ||
          requestUrl.includes('/auth/logout')
        ) {
          return Promise.reject(error);
        }

        if (code && FORCE_LOGOUT_CODES.has(code)) {
          await storage.clearTokens();
          if (!forceLogoutInFlight) {
            forceLogoutInFlight = true;
            try {
              await callbacks.onForceLogout?.({
                code: code as AuthForceLogoutCode,
                message: message || 'Session expired. You have been logged out.',
              });
            } finally {
              forceLogoutInFlight = false;
            }
          }
          return Promise.reject(error);
        }

        if (requestUrl.includes('/auth/refresh')) {
          await storage.clearTokens();
          await callbacks.onUnauthorized?.({ code, message });
          return Promise.reject(error);
        }

        if (code === 'TOKEN_EXPIRED' && originalRequest && !originalRequest._retry) {
          if (isRefreshing) {
            try {
              const token = await new Promise<string>((resolve, reject) => {
                failedQueue.push({ resolve, reject });
              });
              originalRequest.headers.Authorization = `Bearer ${token}`;
              return api(originalRequest);
            } catch (queuedError) {
              return Promise.reject(queuedError);
            }
          }

          originalRequest._retry = true;
          isRefreshing = true;

          const refreshToken = await storage.getRefreshToken();
          const token = await storage.getToken();

          if (!refreshToken) {
            isRefreshing = false;
            processQueue(error, null);
            await storage.clearTokens();
            await callbacks.onUnauthorized?.({ code, message });
            return Promise.reject(error);
          }

          try {
            const refreshRes = await axios.post<RefreshResponse>(
              `${baseURL}/auth/refresh`,
              { token, refreshToken },
              { timeout: timeoutMs }
            );
            const newAccessToken = refreshRes.data?.token;
            const newRefreshToken = refreshRes.data?.refreshToken;

            if (!newAccessToken) {
              throw new Error('Refresh response missing access token');
            }

            await storage.setToken(newAccessToken);
            if (newRefreshToken) {
              await storage.setRefreshToken(newRefreshToken);
            }
            await callbacks.onTokensUpdated?.({
              token: newAccessToken,
              refreshToken: newRefreshToken ?? refreshToken,
            });

            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

            processQueue(null, newAccessToken);
            return api(originalRequest);
          } catch (refreshError) {
            processQueue(refreshError, null);
            await storage.clearTokens();
            await callbacks.onUnauthorized?.({ code, message });
            return Promise.reject(refreshError);
          } finally {
            isRefreshing = false;
          }
        } else {
          // Non-expired 401 (e.g. INVALID_TOKEN, USER_NOT_FOUND, TOKEN_REVOKED) or failed retry
          await storage.clearTokens();
          await callbacks.onUnauthorized?.({ code, message });
        }
      } else if (status === 403 && code === 'SCHOOL_EXPIRED_ADMIN') {
        await callbacks.onForbidden?.({
          code,
          message: message || 'School subscription has expired.',
        });
      }

      return Promise.reject(error);
    }
  );

  return api;
}
