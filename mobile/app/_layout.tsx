import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { Slot, usePathname, useSegments } from 'expo-router';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_600SemiBold,
} from '@expo-google-fonts/jetbrains-mono';
import { Montserrat_600SemiBold } from '@expo-google-fonts/montserrat/600SemiBold';
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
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
    const publicPaths = ['/login', '/reset-password', '/verify-email', '/revoke-email-change'];
    if (!publicPaths.includes(normalizedPath) && !user) {
      setPendingRedirect(normalizedPath);
    }
  }, [incomingUrl, user, setPendingRedirect]);

  const [fontsLoaded, fontError] = useFonts({
    Montserrat_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
  });

  const ready = isInitialized && (fontsLoaded || Boolean(fontError) || Platform.OS === 'web');

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [ready]);

  const publicSegments = ['login', 'reset-password', 'verify-email', 'revoke-email-change'];
  if (!ready && !publicSegments.includes(segments[0] ?? '')) {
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
