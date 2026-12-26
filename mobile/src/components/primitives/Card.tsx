import React from 'react';
import { Pressable, View, type PressableProps, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { SpacingKey } from './Box';

export interface CardProps {
  children: React.ReactNode;
  padding?: SpacingKey;
  accentLeft?: boolean;
  style?: ViewStyle;
  onPress?: PressableProps['onPress'];
  accessibilityLabel?: string;
}

export function Card({
  children,
  padding = 5,
  accentLeft = false,
  style,
  onPress,
  accessibilityLabel,
}: CardProps) {
  const theme = useTheme();

  const cardStyle: ViewStyle = {
    backgroundColor: theme.semantic.surface,
    borderRadius: theme.radii.xl,
    borderWidth: 1,
    borderColor: theme.semantic.border,
    padding: theme.spacing[padding],
    ...theme.shadows.surface,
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
