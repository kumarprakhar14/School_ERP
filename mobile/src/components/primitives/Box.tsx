import React from 'react';
import { View, type ViewProps, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { radii, shadows, spacing } from '@/theme/tokens';

export type SpacingKey = keyof typeof spacing;
export type RadiusKey = keyof typeof radii;
export type ShadowKey = keyof typeof shadows;

export interface BoxProps extends ViewProps {
  padding?: SpacingKey;
  paddingX?: SpacingKey;
  paddingY?: SpacingKey;
  gap?: SpacingKey;
  radius?: RadiusKey;
  shadow?: ShadowKey;
  bg?: string;
  borderColor?: string;
  borderWidth?: number;
  row?: boolean;
  align?: ViewStyle['alignItems'];
  justify?: ViewStyle['justifyContent'];
  flex?: number;
}

export function Box({
  padding,
  paddingX,
  paddingY,
  gap,
  radius,
  shadow,
  bg,
  borderColor,
  borderWidth,
  row,
  align,
  justify,
  flex,
  style,
  children,
  ...rest
}: BoxProps) {
  const theme = useTheme();

  const computedStyle: ViewStyle = {
    ...(padding !== undefined ? { padding: theme.spacing[padding] } : null),
    ...(paddingX !== undefined ? { paddingHorizontal: theme.spacing[paddingX] } : null),
    ...(paddingY !== undefined ? { paddingVertical: theme.spacing[paddingY] } : null),
    ...(gap !== undefined ? { gap: theme.spacing[gap] } : null),
    ...(radius !== undefined ? { borderRadius: theme.radii[radius] } : null),
    ...(shadow !== undefined ? theme.shadows[shadow] : null),
    ...(bg !== undefined ? { backgroundColor: bg } : null),
    ...(borderColor !== undefined ? { borderColor } : null),
    ...(borderWidth !== undefined ? { borderWidth } : null),
    ...(row ? { flexDirection: 'row' as const } : null),
    ...(align !== undefined ? { alignItems: align } : null),
    ...(justify !== undefined ? { justifyContent: justify } : null),
    ...(flex !== undefined ? { flex } : null),
  };

  return (
    <View style={[computedStyle, style]} {...rest}>
      {children}
    </View>
  );
}
