import type { AxiosError, AxiosInstance, AxiosRequestConfig } from 'axios';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { DEFAULT_SCHOOL_THEME_COLOR, normalizeHexColor } from '../theme/computeSchoolThemeVars';
import type { AuthUser, LoginResponse, MeResponse } from '../types/auth';
import type { TokenStorage } from '../api/client';

export interface AuthActionResult {
  success: boolean;
  message?: string;
  user?: AuthUser;
}

export interface AuthState {
  user: AuthUser | null;
  token: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  isInitialized: boolean;
  isLoggingOut: boolean;
  pendingRedirect: string | null;
  login: (erpId: string, password: string, schoolId?: string) => Promise<AuthActionResult>;
  logout: () => Promise<void>;
  fetchProfile: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
  setTokens: (token: string | null, refreshToken?: string | null) => void;
  setPendingRedirect: (path: string | null) => void;
  consumePendingRedirect: () => string | null;
  resetSessionState: () => void;
}

export interface CreateAuthStoreConfig {
  api: AxiosInstance;
  storage: TokenStorage;
  onThemeColorChange?: (hexColor: string) => void;
}

export function extractErrorMessage(error: unknown, fallback: string): string {
  const axiosError = error as AxiosError<{ message?: string }> | undefined;
  return axiosError?.response?.data?.message || fallback;
}

export type AuthStore = StoreApi<AuthState>;

export function createAuthStore(config: CreateAuthStoreConfig): AuthStore {
  const { api, storage, onThemeColorChange } = config;

  const applyThemeFromUser = (user: AuthUser | null) => {
    const color = normalizeHexColor(user?.schoolSettings?.themeColor ?? DEFAULT_SCHOOL_THEME_COLOR);
    onThemeColorChange?.(color);
  };

  return createStore<AuthState>((set, get) => ({
    user: null,
    token: null,
    refreshToken: null,
    isLoading: false,
    isInitialized: false,
    isLoggingOut: false,
    pendingRedirect: null,

    setUser: (user) => {
      applyThemeFromUser(user);
      set({ user });
    },

    setTokens: (token, refreshToken) => {
      set((state) => ({
        token,
        refreshToken: refreshToken === undefined ? state.refreshToken : refreshToken,
      }));
    },

    setPendingRedirect: (path) => {
      set({ pendingRedirect: path });
    },

    consumePendingRedirect: () => {
      const target = get().pendingRedirect;
      set({ pendingRedirect: null });
      return target;
    },

    resetSessionState: () => {
      onThemeColorChange?.(DEFAULT_SCHOOL_THEME_COLOR);
      set({
        user: null,
        token: null,
        refreshToken: null,
        isLoading: false,
        isInitialized: true,
      });
    },

    login: async (erpId, password, schoolId) => {
      set({ isLoading: true });
      try {
        const response = await api.post<LoginResponse>('/auth/login', {
          erpId: erpId.trim(),
          password,
          ...(schoolId ? { schoolId } : {}),
        });
        const { token, refreshToken, user } = response.data;
        await storage.setToken(token);
        if (refreshToken) {
          await storage.setRefreshToken(refreshToken);
        }
        applyThemeFromUser(user);
        set({
          user,
          token,
          refreshToken: refreshToken ?? null,
          isLoading: false,
          isInitialized: true,
          isLoggingOut: false,
        });
        return { success: true, user };
      } catch (error) {
        set({ isLoading: false });
        return {
          success: false,
          message: extractErrorMessage(error, 'Login failed'),
        };
      }
    },

    logout: async () => {
      const token = (await storage.getToken()) ?? get().token;
      const refreshToken = (await storage.getRefreshToken()) ?? get().refreshToken;
      if (refreshToken) {
        const logoutConfig: AxiosRequestConfig & { _skipAuthRefresh?: boolean } = {
          _skipAuthRefresh: true,
          ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
        };
        api.post('/auth/logout', { refreshToken }, logoutConfig).catch(() => {});
      }
      await storage.clearTokens();
      onThemeColorChange?.(DEFAULT_SCHOOL_THEME_COLOR);
      set({
        user: null,
        token: null,
        refreshToken: null,
        pendingRedirect: null,
        isInitialized: true,
        isLoggingOut: true,
      });
    },

    fetchProfile: async () => {
      const token = await storage.getToken();
      const refreshToken = await storage.getRefreshToken();
      if (!token) {
        onThemeColorChange?.(DEFAULT_SCHOOL_THEME_COLOR);
        set({ user: null, token: null, refreshToken: null, isInitialized: true });
        return;
      }

      try {
        const response = await api.get<MeResponse>('/auth/me');
        const user = response.data.user;
        const latestToken = await storage.getToken();
        const latestRefresh = await storage.getRefreshToken();
        applyThemeFromUser(user);
        set({
          user,
          token: latestToken ?? token,
          refreshToken: latestRefresh ?? refreshToken,
          isInitialized: true,
          isLoggingOut: false,
        });
      } catch (error) {
        const status = (error as AxiosError | undefined)?.response?.status;
        if (status === 401 || status === 403) {
          await storage.clearTokens();
          onThemeColorChange?.(DEFAULT_SCHOOL_THEME_COLOR);
          set({ user: null, token: null, refreshToken: null, isInitialized: true });
        } else {
          set({ isInitialized: true });
        }
      }
    },
  }));
}
