import React from 'react';
import { Redirect, Slot } from 'expo-router';
import { useAuthStore } from '@/lib/auth';

export default function SuperAdminLayout() {
  const user = useAuthStore((s) => s.user);

  if (!user) {
    return <Redirect href="/login" />;
  }

  if (user.role !== 'SUPER_ADMIN') {
    return <Redirect href="/" />;
  }

  return <Slot />;
}
