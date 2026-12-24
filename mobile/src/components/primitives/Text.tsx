import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { typography } from '@/theme/tokens';

export type TextVariant =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'body'
  | 'bodySmall'
  | 'label'
  | 'caption'
  | 'overline';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  weight?: keyof typeof typography.weights;
  color?: string;
  align?: TextStyle['textAlign'];
}

export function Text({
  variant = 'body',
  weight,
  color,
  align,
  style,
  children,
  ...rest
}: TextProps) {
  const theme = useTheme();

  const variantStyle: TextStyle = (() => {
    switch (variant) {
      case 'h1':
        return {
          fontSize: theme.typography.sizes['3xl'],
          lineHeight: theme.typography.lineHeights['3xl'],
          fontWeight: theme.typography.weights.extrabold,
          color: theme.colors.gray[900],
          letterSpacing: -0.5,
        };
      case 'h2':
        return {
          fontSize: theme.typography.sizes['2xl'],
          lineHeight: theme.typography.lineHeights['2xl'],
          fontWeight: theme.typography.weights.bold,
          color: theme.colors.gray[900],
        };
      case 'h3':
        return {
          fontSize: theme.typography.sizes.lg,
          lineHeight: theme.typography.lineHeights.lg,
          fontWeight: theme.typography.weights.bold,
          color: theme.colors.gray[900],
        };
      case 'h4':
        return {
          fontSize: theme.typography.sizes.base,
          lineHeight: theme.typography.lineHeights.base,
          fontWeight: theme.typography.weights.bold,
          color: theme.colors.gray[900],
        };
      case 'bodySmall':
        return {
          fontSize: theme.typography.sizes.sm,
          lineHeight: theme.typography.lineHeights.sm,
          fontWeight: theme.typography.weights.regular,
          color: theme.colors.gray[600],
        };
      case 'label':
        return {
          fontSize: theme.typography.sizes.sm,
          lineHeight: theme.typography.lineHeights.sm,
          fontWeight: theme.typography.weights.semibold,
          color: theme.colors.gray[700],
        };
      case 'caption':
        return {
          fontSize: theme.typography.sizes.xs,
          lineHeight: theme.typography.lineHeights.xs,
          fontWeight: theme.typography.weights.regular,
          color: theme.colors.gray[500],
        };
      case 'overline':
        return {
          fontSize: theme.typography.sizes['2xs'],
          lineHeight: theme.typography.lineHeights['2xs'],
          fontWeight: theme.typography.weights.semibold,
          color: theme.colors.gray[400],
          textTransform: 'uppercase',
          letterSpacing: 0.8,
        };
      case 'body':
      default:
        return {
          fontSize: theme.typography.sizes.base,
          lineHeight: theme.typography.lineHeights.base,
          fontWeight: theme.typography.weights.regular,
          color: theme.colors.gray[900],
        };
    }
  })();

  const overrides: TextStyle = {
    ...(weight ? { fontWeight: theme.typography.weights[weight] } : null),
    ...(color ? { color } : null),
    ...(align ? { textAlign: align } : null),
  };

  const isHeading = variant === 'h1' || variant === 'h2' || variant === 'h3' || variant === 'h4';

  return (
    <RNText
      accessibilityRole={isHeading ? 'header' : undefined}
      style={[variantStyle, overrides, style]}
      {...rest}
    >
      {children}
    </RNText>
  );
}
