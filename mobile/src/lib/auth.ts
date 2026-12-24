import { Alert, Platform } from 'react-native';
import { router } from 'expo-router';
import { useStore } from 'zustand';
import {
  createApiClient,
  createAuthStore,
  type AuthState,
} from '@schoolchakra/shared';
import { getApiBaseUrl } from './env';
import { tokenStorage } from './tokenStorage';
import { triggerToast } from './toast';

let currentRoutePath = '/';

export function setCurrentRoutePath(path: string) {
  currentRoutePath = path || '/';
}

function redirectToLoginWithReturnPath() {
  if (currentRoutePath !== '/login') {
    authStore.getState().setPendingRedirect(currentRoutePath);
    router.replace('/login');
  }
}

export const apiClient = createApiClient({
  baseURL: getApiBaseUrl(),
  storage: tokenStorage,
  callbacks: {
    onTokensUpdated: ({ token, refreshToken }) => {
      authStore.getState().setTokens(token, refreshToken);
    },
    onForceLogout: ({ message }) => {
      authStore.getState().resetSessionState();
      if (Platform.OS === 'web') {
        if (typeof globalThis.alert === 'function') {
          globalThis.alert(message);
        } else {
          triggerToast(message, 'error');
        }
        redirectToLoginWithReturnPath();
      } else {
        Alert.alert('Session Ended', message, [
          {
            text: 'OK',
            onPress: () => redirectToLoginWithReturnPath(),
          },
        ]);
      }
    },
    onUnauthorized: () => {
      authStore.getState().resetSessionState();
      redirectToLoginWithReturnPath();
    },
    onForbidden: ({ message }) => {
      triggerToast(message || 'School subscription has expired.', 'error');
    },
  },
});

export const authStore = createAuthStore({
  api: apiClient,
  storage: tokenStorage,
});

export function useAuthStore<T>(selector: (state: AuthState) => T): T {
  return useStore(authStore, selector);
}
