import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Card, Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title?: string;
  description?: string;
  action?: React.ReactNode;
  style?: ViewStyle;
}

/**
 * Helpful, Warm Campus empty state mirroring frontend/src/components/ui/EmptyState.jsx.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  style,
}: EmptyStateProps) {
  const theme = useTheme();

  return (
    <Card padding={8} style={{ ...styles.container, ...style }}>
      {Icon ? (
        <View
          style={[
            styles.iconBox,
            {
              backgroundColor: theme.semantic.surfaceMuted,
              borderRadius: theme.radii.xl,
              marginBottom: theme.spacing[4],
            },
          ]}
        >
          <Icon size={24} color={theme.semantic.textMuted} />
        </View>
      ) : null}

      {title ? (
        <Text variant="h4" align="center">
          {title}
        </Text>
      ) : null}

      {description ? (
        <Text
          variant="bodySmall"
          color={theme.semantic.textMuted}
          align="center"
          style={{ marginTop: theme.spacing[1.5], maxWidth: 320 }}
        >
          {description}
        </Text>
      ) : null}

      {action ? <View style={{ marginTop: theme.spacing[5] }}>{action}</View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    width: spacing[12],
    height: spacing[12],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
