import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { Slot, usePathname, useSegments } from 'expo-router';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Montserrat_600SemiBold } from '@expo-google-fonts/montserrat/600SemiBold';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DEFAULT_SCHOOL_THEME_COLOR } from '@schoolchakra/shared';
import { SplashScreenView } from '@/components/shell/SplashScreenView';
import { setCurrentRoutePath, useAuthStore } from '@/lib/auth';
import { ToastProvider } from '@/lib/toast';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

try {
  void SplashScreen.preventAutoHideAsync();
} catch {
  // ignore in web/non-native environments
}

function AuthThemeAndDeepLinkBridge() {
  const pathname = usePathname();
  const segments = useSegments();
  const incomingUrl = Linking.useURL();
  const { setThemeColor, resetThemeColor } = useTheme();

  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const fetchProfile = useAuthStore((s) => s.fetchProfile);
  const setPendingRedirect = useAuthStore((s) => s.setPendingRedirect);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    setCurrentRoutePath(pathname);
  }, [pathname]);

  useEffect(() => {
    if (user?.schoolSettings?.themeColor) {
      setThemeColor(user.schoolSettings.themeColor);
    } else if (!user) {
      resetThemeColor();
    } else {
      setThemeColor(DEFAULT_SCHOOL_THEME_COLOR);
    }
  }, [user, setThemeColor, resetThemeColor]);

  useEffect(() => {
    if (!incomingUrl) return;
    const parsed = Linking.parse(incomingUrl);
    if (!parsed.path) return;
    const normalizedPath = parsed.path.startsWith('/') ? parsed.path : `/${parsed.path}`;
    if (normalizedPath !== '/login' && !user) {
      setPendingRedirect(normalizedPath);
    }
  }, [incomingUrl, user, setPendingRedirect]);

  const [fontsLoaded, fontError] = useFonts({
    Montserrat_600SemiBold,
  });

  const ready = isInitialized && (fontsLoaded || Boolean(fontError) || Platform.OS === 'web');

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [ready]);

  if (!ready && segments[0] !== 'login') {
    return <SplashScreenView />;
  }

  return (
    <>
      <StatusBar style="dark" />
      <Slot />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ToastProvider>
          <AuthThemeAndDeepLinkBridge />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
