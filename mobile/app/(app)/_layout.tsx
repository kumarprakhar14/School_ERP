import React, { useEffect } from 'react';
import { Redirect, Slot, usePathname } from 'expo-router';
import { AppShell } from '@/components/shell/AppShell';
import { ErrorBoundary } from '@/components/shell/ErrorBoundary';
import { SplashScreenView } from '@/components/shell/SplashScreenView';
import { useAuthStore } from '@/lib/auth';

export default function ProtectedAppLayout() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const setPendingRedirect = useAuthStore((s) => s.setPendingRedirect);

  useEffect(() => {
    if (isInitialized && !user && pathname && pathname !== '/login') {
      setPendingRedirect(pathname);
    }
  }, [isInitialized, user, pathname, setPendingRedirect]);

  if (!isInitialized) {
    return <SplashScreenView />;
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  return (
    <AppShell>
      <ErrorBoundary key={pathname}>
        <Slot />
      </ErrorBoundary>
    </AppShell>
  );
}
