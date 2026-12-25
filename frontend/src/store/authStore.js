import { create } from 'zustand';
import api, { registerAuthSync } from '../lib/api';
import { unsubscribeFromPush } from '../lib/pushNotification';
import { DEFAULT_THEME_COLOR } from '../styles/pdfTokens';

const getStoredValue = (key) => {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
};

const useAuthStore = create((set, get) => ({
  user: null,
  token: getStoredValue('token'),
  refreshToken: getStoredValue('refreshToken'),
  isLoading: false,
  isInitialized: false,
  isLoggingOut: false,

  applyTheme: (user) => {
    const themeColor = user?.schoolSettings?.themeColor || DEFAULT_THEME_COLOR;
    document.documentElement.style.setProperty('--app-theme-color', themeColor);
  },

  login: async (erpId, password, schoolId) => {
    set({ isLoading: true });
    try {
      const payload = { erpId, password, ...(schoolId ? { schoolId } : {}) };
      const response = await api.post('/auth/login', payload);
      const { token, refreshToken, user } = response.data;
      localStorage.setItem('token', token);
      if (refreshToken) localStorage.setItem('refreshToken', refreshToken);
      get().applyTheme(user);
      set({ user, token, refreshToken, isLoading: false, isLoggingOut: false });
      return { success: true };
    } catch (error) {
      set({ isLoading: false });
      return { success: false, message: error.response?.data?.message || 'Login failed' };
    }
  },

  logout: () => {
    const token = localStorage.getItem('token');
    const refreshToken = localStorage.getItem('refreshToken');
    if (token) {
      unsubscribeFromPush(token).catch(() => {});
    }
    if (refreshToken) {
      api.post('/auth/logout', { refreshToken }).catch(() => {});
    }
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    try { sessionStorage.removeItem('redirectAfterLogin'); } catch { /* ignore storage restrictions */ }
    delete api.defaults.headers.common['Authorization'];
    document.documentElement.style.removeProperty('--app-theme-color');
    set({ user: null, token: null, refreshToken: null, isLoggingOut: true });
  },

  fetchProfile: async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      set({ isInitialized: true });
      return;
    }
    try {
      const response = await api.get('/auth/me');
      const user = response.data.user;
      get().applyTheme(user);
      set({ user, isInitialized: true, isLoggingOut: false });
    } catch (error) {
      console.error('Failed to fetch profile', error);
      const status = error.response?.status;
      if (status === 401 || status === 403) {
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        delete api.defaults.headers.common['Authorization'];
        set({ user: null, token: null, refreshToken: null, isInitialized: true });
      } else {
        set({ isInitialized: true });
      }
    }
  }
}));

registerAuthSync((token, refreshToken) => {
  useAuthStore.setState(() => ({
    token,
    refreshToken,
    ...(token === null ? { user: null } : {}),
  }));
});

export default useAuthStore;
