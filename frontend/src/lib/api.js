import axios from 'axios';

import { toast } from 'sonner';

// const API_URL = import.meta.env.MODE === 'production' 
//   ? import.meta.env.VITE_API_BASE_URL
//   : 'http://localhost:5000/api';

API_KEY = import.meta.env.VITE_API_BASE_URL

const api = axios.create({
  baseURL: API_URL,
});

api.interceptors.request.use((config) => {
  const hasExplicitAuth =
    typeof config.headers?.has === 'function'
      ? config.headers.has('Authorization')
      : Boolean(config.headers?.Authorization || config.headers?.authorization);

  if (!hasExplicitAuth) {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

let isRefreshing = false;
let failedQueue = [];
let onTokensUpdated = null;

export const registerAuthSync = (callback) => {
  onTokensUpdated = callback;
};

const clearStoredSession = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('refreshToken');
  delete api.defaults.headers.common['Authorization'];
  if (onTokensUpdated) {
    onTokensUpdated(null, null);
  }
};

const redirectToLogin = () => {
  if (window.location.pathname !== '/login') {
    const redirect = window.location.pathname + window.location.search;
    try { sessionStorage.setItem('redirectAfterLogin', redirect); } catch { /* ignore storage restrictions */ }
    window.location.href = `/login?redirect=${encodeURIComponent(redirect)}`;
  }
};

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });

  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response && error.response.status === 401) {
      const requestUrl = originalRequest?.url || '';
      if (
        originalRequest?._skipAuthRefresh ||
        requestUrl.includes('/auth/login') ||
        requestUrl.includes('/auth/logout')
      ) {
        return Promise.reject(error);
      }

      const code = error.response.data?.code;
      const message = error.response.data?.message;

      if (
        code === 'ACCOUNT_DISABLED' ||
        code === 'ACCOUNT_ARCHIVED' ||
        code === 'SCHOOL_EXPIRED' ||
        code === 'SCHOOL_ARCHIVED' ||
        code === 'SCHOOL_INACTIVE'
      ) {
        // Developer Note: We deliberately use native alert() here instead of a prettier toast (like sonner).
        // A toast is non-blocking, which means we'd have to artificially delay the redirect to let the user read it.
        // During that delay, the user could still click UI elements on the dashboard (ghost interactions).
        // alert() synchronously blocks the browser thread, guaranteeing they see the message and absolutely
        // preventing any further interactions before they are immediately redirected to /login.
        alert(message || 'Session expired. You have been logged out.');

        clearStoredSession();
        redirectToLogin();
        return Promise.reject(error);
      }

      if (requestUrl.includes('/auth/refresh')) {
        clearStoredSession();
        redirectToLogin();
        return Promise.reject(error);
      }

      if (code === 'TOKEN_EXPIRED' && originalRequest && !originalRequest._retry) {
        if (isRefreshing) {
          try {
            const token = await new Promise((resolve, reject) => {
              failedQueue.push({ resolve, reject });
            });
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          } catch (err) {
            return Promise.reject(err);
          }
        }

        originalRequest._retry = true;
        isRefreshing = true;

        const refreshToken = localStorage.getItem('refreshToken');
        const token = localStorage.getItem('token');

        if (!refreshToken) {
          isRefreshing = false;
          processQueue(error, null);
          clearStoredSession();
          redirectToLogin();
          return Promise.reject(error);
        }

        try {
          const res = await axios.post(`${API_URL}/auth/refresh`, { token, refreshToken });
          const newAccessToken = res.data?.token;
          const newRefreshToken = res.data?.refreshToken;

          if (!newAccessToken) {
            throw new Error('Refresh response missing access token');
          }

          localStorage.setItem('token', newAccessToken);
          if (newRefreshToken) localStorage.setItem('refreshToken', newRefreshToken);
          if (onTokensUpdated) {
            onTokensUpdated(newAccessToken, newRefreshToken ?? refreshToken);
          }

          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

          processQueue(null, newAccessToken);
          return api(originalRequest);
        } catch (refreshError) {
          processQueue(refreshError, null);
          clearStoredSession();
          redirectToLogin();
          return Promise.reject(refreshError);
        } finally {
          isRefreshing = false;
        }
      } else {
        // Non-expired 401 (e.g. INVALID_TOKEN, USER_NOT_FOUND, TOKEN_REVOKED) or failed retry
        clearStoredSession();
        redirectToLogin();
      }
    } else if (error.response && error.response.status === 403) {
      const code = error.response.data?.code;
      if (code === 'SCHOOL_EXPIRED_ADMIN') {
        toast.error(error.response.data.message || 'School subscription has expired.');
      }
    }
    return Promise.reject(error);
  }
);

export default api;
