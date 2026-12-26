import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { Text } from './Text';

export type BadgeVariant = 'brand' | 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  dot?: boolean;
  style?: ViewStyle;
}

export function Badge({ label, variant = 'brand', dot = false, style }: BadgeProps) {
  const theme = useTheme();

  const palette = (() => {
    switch (variant) {
      case 'brand':
        return {
          bg: theme.blue[50],
          border: theme.blue[200],
          text: theme.blue[800],
          dot: theme.blue[600],
        };
      case 'success':
        return {
          bg: theme.colors.emerald[50],
          border: theme.colors.emerald[200],
          text: theme.colors.emerald[800],
          dot: theme.colors.emerald[600],
        };
      case 'warning':
        return {
          bg: theme.colors.amber[50],
          border: theme.colors.amber[200],
          text: theme.colors.amber[800],
          dot: theme.colors.amber[600],
        };
      case 'danger':
        return {
          bg: theme.colors.red[50],
          border: theme.colors.red[200],
          text: theme.colors.red[800],
          dot: theme.colors.red[600],
        };
      case 'info':
        return {
          bg: theme.colors.sky[50],
          border: theme.colors.sky[200],
          text: theme.colors.sky[600],
          dot: theme.colors.sky[600],
        };
      case 'neutral':
      default:
        return {
          bg: theme.semantic.surfaceMuted,
          border: theme.semantic.border,
          text: theme.semantic.textSecondary,
          dot: theme.semantic.textMuted,
        };
    }
  })();

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderRadius: theme.radii.full,
          paddingHorizontal: theme.spacing[2.5],
          paddingVertical: theme.spacing[0.5],
          gap: theme.spacing[1.5],
        },
        style,
      ]}
    >
      {dot ? (
        <View
          style={[
            styles.dot,
            { backgroundColor: palette.dot, borderRadius: theme.radii.full },
          ]}
        />
      ) : null}
      <Text variant="caption" weight="semibold" color={palette.text}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  dot: {
    width: spacing[1.5],
    height: spacing[1.5],
  },
});
