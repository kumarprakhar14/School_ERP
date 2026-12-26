import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AlertCircle, RefreshCw } from 'lucide-react-native';
import { Button, Card, Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

export function FallbackDashboard({ onRetry }: { onRetry?: () => Promise<void> | void }) {
  const theme = useTheme();
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    if (!onRetry) return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <View
          style={[
            styles.iconCircle,
            {
              backgroundColor: theme.colors.red[50],
              borderColor: theme.colors.red[100],
            },
          ]}
        >
          <AlertCircle size={28} color={theme.colors.red[500]} />
        </View>

        <Text variant="h3" align="center" style={{ marginTop: theme.spacing[4] }}>
          Failed to load your dashboard
        </Text>

        <Text
          variant="bodySmall"
          color={theme.semantic.textMuted}
          align="center"
          style={{ marginTop: theme.spacing[2], lineHeight: theme.typography.lineHeights.sm }}
        >
          We couldn&apos;t fetch the data needed to display your dashboard. This is usually a temporary
          issue — please try again.
        </Text>

        {onRetry ? (
          <Button
            title={retrying ? 'Retrying...' : 'Retry'}
            onPress={handleRetry}
            loading={retrying}
            leftIcon={<RefreshCw size={16} color={theme.colors.white} />}
            style={{ marginTop: theme.spacing[5], minWidth: 140 }}
          />
        ) : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[10],
  },
  card: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    paddingVertical: spacing[8],
    paddingHorizontal: spacing[6],
  },
  iconCircle: {
    width: spacing[14],
    height: spacing[14],
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
