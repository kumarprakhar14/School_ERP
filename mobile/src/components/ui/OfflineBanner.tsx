import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { WifiOff } from 'lucide-react-native';
import { Text } from '@/components/primitives';
import { useNetworkStatus } from '@/lib/networkStatus';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

export function OfflineBanner() {
  const theme = useTheme();
  const isOffline = useNetworkStatus((s) => s.isOffline);
  const isChecking = useNetworkStatus((s) => s.isChecking);
  const checkConnectivity = useNetworkStatus((s) => s.checkConnectivity);

  if (!isOffline) return null;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        {
          backgroundColor: theme.colors.amber[50],
          borderBottomColor: theme.colors.amber[200],
        },
      ]}
    >
      <View style={styles.left}>
        <WifiOff size={15} color={theme.colors.amber[800]} />
        <Text variant="caption" weight="semibold" color={theme.colors.amber[800]} style={{ flex: 1 }}>
          Offline or server unreachable. Showing cached views where available.
        </Text>
      </View>
      <Pressable
        onPress={() => void checkConnectivity()}
        disabled={isChecking}
        accessibilityRole="button"
        accessibilityLabel="Retry network connection"
        style={[
          styles.retryBtn,
          {
            backgroundColor: theme.colors.white,
            borderColor: theme.colors.amber[200],
          },
        ]}
      >
        <Text variant="caption" weight="bold" color={theme.colors.amber[800]}>
          {isChecking ? 'Checking...' : 'Retry'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2.5],
    paddingHorizontal: spacing[3.5],
    paddingVertical: spacing[2],
    borderBottomWidth: 1,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  retryBtn: {
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[1],
    borderRadius: radii.md,
    borderWidth: 1,
  },
});
