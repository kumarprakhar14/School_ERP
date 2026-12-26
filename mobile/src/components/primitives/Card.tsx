import React from 'react';
import { Pressable, View, type PressableProps, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { SpacingKey } from './Box';

export type CardVariant = 'default' | 'subtle' | 'muted' | 'elevated';

export interface CardProps {
  children: React.ReactNode;
  variant?: CardVariant;
  padding?: SpacingKey;
  accentLeft?: boolean;
  style?: ViewStyle;
  onPress?: PressableProps['onPress'];
  accessibilityLabel?: string;
}

export function Card({
  children,
  variant = 'default',
  padding = 5,
  accentLeft = false,
  style,
  onPress,
  accessibilityLabel,
}: CardProps) {
  const theme = useTheme();

  const variantStyle: ViewStyle = (() => {
    switch (variant) {
      case 'subtle':
        return {
          backgroundColor: theme.semantic.surfaceSubtle,
          borderWidth: 1,
          borderColor: theme.semantic.border,
        };
      case 'muted':
        return {
          backgroundColor: theme.semantic.surfaceMuted,
          borderWidth: 1,
          borderColor: theme.semantic.border,
        };
      case 'elevated':
        return {
          backgroundColor: theme.semantic.surface,
          borderWidth: 1,
          borderColor: theme.semantic.border,
          ...theme.shadows.elevated,
        };
      case 'default':
      default:
        return {
          backgroundColor: theme.semantic.surface,
          borderWidth: 1,
          borderColor: theme.semantic.border,
        };
    }
  })();

  const cardStyle: ViewStyle = {
    borderRadius: theme.radii.xl,
    padding: theme.spacing[padding],
    ...variantStyle,
    ...(accentLeft
      ? {
          borderLeftWidth: 4,
          borderLeftColor: theme.blue[600],
        }
      : null),
  };

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [cardStyle, pressed && { opacity: 0.94 }, style]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={[cardStyle, style]}>{children}</View>;
}
