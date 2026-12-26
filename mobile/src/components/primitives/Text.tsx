import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fontFaces, type FontFamilyKey, type typography } from '@/theme/tokens';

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
  family?: FontFamilyKey;
  tabularNums?: boolean;
  color?: string;
  align?: TextStyle['textAlign'];
}

export function Text({
  variant = 'body',
  weight,
  family,
  tabularNums = false,
  color,
  align,
  style,
  children,
  ...rest
}: TextProps) {
  const theme = useTheme();

  const isHeading = variant === 'h1' || variant === 'h2' || variant === 'h3' || variant === 'h4';

  const variantMeta = ((): {
    style: TextStyle;
    defaultWeight: keyof typeof typography.weights;
    defaultFamily: FontFamilyKey;
  } => {
    switch (variant) {
      case 'h1':
        return {
          defaultWeight: 'extrabold',
          defaultFamily: 'heading',
          style: {
            fontSize: theme.typography.sizes['3xl'],
            lineHeight: theme.typography.lineHeights['3xl'],
            color: theme.semantic.textPrimary,
            letterSpacing: theme.typography.trackingNumeric.tight,
          },
        };
      case 'h2':
        return {
          defaultWeight: 'bold',
          defaultFamily: 'heading',
          style: {
            fontSize: theme.typography.sizes['2xl'],
            lineHeight: theme.typography.lineHeights['2xl'],
            color: theme.semantic.textPrimary,
            letterSpacing: theme.typography.trackingNumeric.tight,
          },
        };
      case 'h3':
        return {
          defaultWeight: 'bold',
          defaultFamily: 'heading',
          style: {
            fontSize: theme.typography.sizes.lg,
            lineHeight: theme.typography.lineHeights.lg,
            color: theme.semantic.textPrimary,
            letterSpacing: theme.typography.trackingNumeric.tight,
          },
        };
      case 'h4':
        return {
          defaultWeight: 'bold',
          defaultFamily: 'heading',
          style: {
            fontSize: theme.typography.sizes.base,
            lineHeight: theme.typography.lineHeights.base,
            color: theme.semantic.textPrimary,
          },
        };
      case 'bodySmall':
        return {
          defaultWeight: 'regular',
          defaultFamily: 'sans',
          style: {
            fontSize: theme.typography.sizes.sm,
            lineHeight: theme.typography.lineHeights.sm,
            color: theme.semantic.textSecondary,
          },
        };
      case 'label':
        return {
          defaultWeight: 'semibold',
          defaultFamily: 'sans',
          style: {
            fontSize: theme.typography.sizes.sm,
            lineHeight: theme.typography.lineHeights.sm,
            color: theme.semantic.textSecondary,
          },
        };
      case 'caption':
        return {
          defaultWeight: 'regular',
          defaultFamily: 'sans',
          style: {
            fontSize: theme.typography.sizes.xs,
            lineHeight: theme.typography.lineHeights.xs,
            color: theme.semantic.textMuted,
          },
        };
      case 'overline':
        return {
          defaultWeight: 'semibold',
          defaultFamily: 'sans',
          style: {
            fontSize: theme.typography.sizes['2xs'],
            lineHeight: theme.typography.lineHeights['2xs'],
            color: theme.semantic.textSubtle,
            textTransform: 'uppercase',
            letterSpacing: theme.typography.trackingNumeric.wider,
          },
        };
      case 'body':
      default:
        return {
          defaultWeight: 'regular',
          defaultFamily: 'sans',
          style: {
            fontSize: theme.typography.sizes.base,
            lineHeight: theme.typography.lineHeights.base,
            color: theme.semantic.textPrimary,
          },
        };
    }
  })();

  const resolvedWeight = weight ?? variantMeta.defaultWeight;
  const resolvedFamily = family ?? variantMeta.defaultFamily;
  const numericWeight = theme.typography.weights[resolvedWeight];
  const resolvedFontFace = fontFaces[resolvedFamily][numericWeight];

  const overrides: TextStyle = {
    fontFamily: resolvedFontFace,
    ...(tabularNums ? { fontVariant: ['tabular-nums'] } : null),
    ...(color ? { color } : null),
    ...(align ? { textAlign: align } : null),
  };

  return (
    <RNText
      accessibilityRole={isHeading ? 'header' : undefined}
      style={[variantMeta.style, overrides, style]}
      {...rest}
    >
      {children}
    </RNText>
  );
}
