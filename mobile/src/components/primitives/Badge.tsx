import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';

export type BadgeVariant = 'brand' | 'neutral' | 'success' | 'warning' | 'danger';

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  style?: ViewStyle;
}

export function Badge({ label, variant = 'brand', style }: BadgeProps) {
  const theme = useTheme();

  const palette = (() => {
    switch (variant) {
      case 'brand':
        return {
          bg: theme.blue[50],
          border: theme.blue[200],
          text: theme.blue[700],
        };
      case 'success':
        return {
          bg: theme.colors.emerald[50],
          border: theme.colors.emerald[200],
          text: theme.colors.emerald[700],
        };
      case 'warning':
        return {
          bg: theme.colors.amber[50],
          border: theme.colors.amber[200],
          text: theme.colors.amber[800],
        };
      case 'danger':
        return {
          bg: theme.colors.red[50],
          border: theme.colors.red[200],
          text: theme.colors.red[700],
        };
      case 'neutral':
      default:
        return {
          bg: theme.semantic.surfaceMuted,
          border: theme.semantic.border,
          text: theme.semantic.textSecondary,
        };
    }
  })();

  return (
    <View
      style={[
        {
          alignSelf: 'flex-start',
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: 1,
          borderRadius: theme.radii.full,
          paddingHorizontal: theme.spacing[2.5],
          paddingVertical: theme.spacing[0.5],
        },
        style,
      ]}
    >
      <Text
        variant="caption"
        weight="semibold"
        color={palette.text}
        style={{ fontSize: theme.typography.sizes['2xs'] }}
      >
        {label}
      </Text>
    </View>
  );
}
