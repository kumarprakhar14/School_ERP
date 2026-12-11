import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { apiClient } from '@/lib/auth';

interface NetworkStatusState {
  isOffline: boolean;
  isChecking: boolean;
  setOffline: (offline: boolean) => void;
  checkConnectivity: () => Promise<boolean>;
}

export const useNetworkStatus = create<NetworkStatusState>((set) => ({
  isOffline: false,
  isChecking: false,
  setOffline: (offline) => set({ isOffline: offline }),
  checkConnectivity: async () => {
    set({ isChecking: true });
    try {
      await apiClient.get('/health', { timeout: 5000 });
      set({ isOffline: false, isChecking: false });
      return true;
    } catch (err: unknown) {
      const hasResponse = Boolean((err as { response?: unknown })?.response);
      set({ isOffline: !hasResponse, isChecking: false });
      return hasResponse;
    }
  },
}));

let interceptorInstalled = false;

export function installNetworkStatusInterceptors(): void {
  if (interceptorInstalled) return;
  interceptorInstalled = true;

  apiClient.interceptors.response.use(
    (response) => {
      if (useNetworkStatus.getState().isOffline) {
        useNetworkStatus.getState().setOffline(false);
      }
      return response;
    },
    (error: unknown) => {
      const errObj = error as { response?: unknown; code?: string };
      if (errObj?.code === 'ERR_CANCELED') {
        return Promise.reject(error);
      }
      if (errObj?.response) {
        if (useNetworkStatus.getState().isOffline) {
          useNetworkStatus.getState().setOffline(false);
        }
      } else {
        useNetworkStatus.getState().setOffline(true);
      }
      return Promise.reject(error);
    }
  );
}

export function useNetworkMonitor(): void {
  useEffect(() => {
    installNetworkStatusInterceptors();

    const g = globalThis as {
      addEventListener?: (name: string, fn: () => void) => void;
      removeEventListener?: (name: string, fn: () => void) => void;
      navigator?: { onLine?: boolean };
    };

    if (typeof g.navigator?.onLine === 'boolean' && !g.navigator.onLine) {
      useNetworkStatus.getState().setOffline(true);
    }

    const onOnline = () => {
      void useNetworkStatus.getState().checkConnectivity();
    };
    const onOffline = () => {
      useNetworkStatus.getState().setOffline(true);
    };

    g.addEventListener?.('online', onOnline);
    g.addEventListener?.('offline', onOffline);

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && useNetworkStatus.getState().isOffline) {
        void useNetworkStatus.getState().checkConnectivity();
      }
    });

    return () => {
      g.removeEventListener?.('online', onOnline);
      g.removeEventListener?.('offline', onOffline);
      appSub.remove();
    };
  }, []);
}
