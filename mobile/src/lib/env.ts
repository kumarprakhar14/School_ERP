import { Platform } from 'react-native';

/**
 * Resolve backend API base URL from EXPO_PUBLIC_API_URL or platform dev default.
 * Android emulator maps host localhost to 10.0.2.2; web uses localhost.
 */
export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  const isDev = typeof __DEV__ === 'undefined' ? true : __DEV__;
  if (!isDev) {
    console.warn(
      'EXPO_PUBLIC_API_URL is not set in a release build; API calls require explicit staging/production env config.'
    );
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:5000/api';
  }
  return 'http://localhost:5000/api';
}
