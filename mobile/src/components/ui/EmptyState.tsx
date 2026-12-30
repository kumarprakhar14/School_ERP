import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Button, Card, Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

export type EmptyStateVariant = 'default' | 'first-use' | 'cleared' | 'error' | 'no-results';

export interface EmptyStateProps {
  icon?: LucideIcon;
  /**
   * Variant controls the icon-tile tone and semantics, mirroring
   * frontend/src/components/ui/EmptyState.jsx:
   * - 'default'    : neutral informational empty state
   * - 'first-use'  : brand-new tenant / nothing exists yet — pair with an onboarding CTA
   * - 'cleared'    : everything consumed ("you're all caught up") — positive tone
   * - 'error'      : fetch/render failure — never show empty copy for an error
   * - 'no-results' : search/filter matched nothing — pair with a clear-filters action
   */
  variant?: EmptyStateVariant;
  title?: string;
  description?: string;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  /** Convenience: renders a "Try again" button (used for the error variant). */
  onRetry?: () => void;
  retryLabel?: string;
  /** Drop the card chrome for embedding inside a parent card that already provides it. */
  bare?: boolean;
  style?: ViewStyle;
}

/**
 * Helpful, Warm Campus empty state mirroring frontend/src/components/ui/EmptyState.jsx
 * (variant-aware: first-use onboarding, cleared, error + retry, no-results).
 */
export function EmptyState({
  icon: Icon,
  variant = 'default',
  title,
  description,
  action,
  secondaryAction,
  onRetry,
  retryLabel = 'Try again',
  bare = false,
  style,
}: EmptyStateProps) {
  const theme = useTheme();

  const tileStyle: ViewStyle = (() => {
    switch (variant) {
      case 'first-use':
        return {
          backgroundColor: theme.blue[50],
          borderWidth: 1,
          borderColor: theme.blue[200],
        };
      case 'cleared':
        return {
          backgroundColor: theme.colors.emerald[50],
          borderWidth: 1,
          borderColor: theme.colors.emerald[200],
        };
      case 'error':
        return {
          backgroundColor: theme.colors.red[50],
          borderWidth: 1,
          borderColor: theme.colors.red[200],
        };
      case 'no-results':
        return {
          backgroundColor: theme.semantic.surfaceMuted,
          borderWidth: 1,
          borderColor: theme.semantic.border,
        };
      case 'default':
      default:
        return { backgroundColor: theme.semantic.surfaceMuted };
    }
  })();

  const iconColor = (() => {
    switch (variant) {
      case 'first-use':
        return theme.blue[700];
      case 'cleared':
        return theme.colors.emerald[600];
      case 'error':
        return theme.colors.red[600];
      default:
        return theme.semantic.textMuted;
    }
  })();

  const hasActions = Boolean(onRetry || action || secondaryAction);

  const content = (
    <>
      {Icon ? (
        <View
          style={[
            styles.iconBox,
            tileStyle,
          ]}
        >
          <Icon size={24} color={iconColor} />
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
      {hasActions ? (
        <View
          style={{
            marginTop: theme.spacing[5],
            gap: theme.spacing[2.5],
            alignItems: 'center',
          }}
        >
          {onRetry ? (
            <Button
              title={retryLabel}
              size="sm"
              variant={variant === 'error' ? 'primary' : 'secondary'}
              onPress={onRetry}
            />
          ) : null}
          {action}
          {secondaryAction}
        </View>
      ) : null}
    </>
  );

  if (bare) {
    return (
      <View
        accessibilityRole={variant === 'error' ? 'alert' : undefined}
        style={[styles.container, style]}
      >
        {content}
      </View>
    );
  }

  return (
    <Card padding={8} style={{ ...styles.container, ...style }}>
      <View accessibilityRole={variant === 'error' ? 'alert' : undefined} style={styles.fullWidth}>
        {content}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  iconBox: {
    width: spacing[12],
    height: spacing[12],
    borderRadius: radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing[4],
  },
});