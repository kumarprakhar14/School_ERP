import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';

export type ButtonVariant =
  | 'primary'
  | 'gradient'
  | 'secondary'
  | 'soft'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'danger-soft';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  gradientColors?: readonly [string, string, ...string[]];
  style?: ViewStyle;
}

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  gradientColors,
  style,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;

  const sizeConfig =
    size === 'sm'
      ? {
          minHeight: 34,
          paddingHorizontal: theme.spacing[3],
          paddingVertical: theme.spacing[1.5],
          borderRadius: theme.radii.md,
        }
      : size === 'lg'
        ? {
            minHeight: 44,
            paddingHorizontal: theme.spacing[5],
            paddingVertical: theme.spacing[2.5],
            borderRadius: theme.radii.lg,
          }
        : {
            minHeight: 40,
            paddingHorizontal: theme.spacing[4],
            paddingVertical: theme.spacing[2],
            borderRadius: theme.radii.lg,
          };

  const textColor = (() => {
    switch (variant) {
      case 'primary':
      case 'gradient':
      case 'danger':
        return theme.colors.white;
      case 'soft':
      case 'outline':
        return theme.blue[800];
      case 'secondary':
        return theme.semantic.textPrimary;
      case 'ghost':
        return theme.semantic.textSecondary;
      case 'danger-soft':
        return theme.colors.red[700];
    }
  })();

  const variantStyle: ViewStyle = (() => {
    switch (variant) {
      case 'primary':
        return {
          backgroundColor: theme.blue[600],
          borderColor: theme.colors.transparent,
          borderWidth: 1,
        };
      case 'gradient':
        return {
          backgroundColor: theme.colors.transparent,
          borderColor: theme.colors.transparent,
          borderWidth: 0,
        };
      case 'secondary':
        return {
          backgroundColor: theme.semantic.surface,
          borderColor: theme.semantic.border,
          borderWidth: 1,
        };
      case 'soft':
      case 'outline':
        return {
          backgroundColor: theme.blue[50],
          borderColor: theme.blue[200],
          borderWidth: 1,
        };
      case 'ghost':
        return {
          backgroundColor: theme.colors.transparent,
          borderColor: theme.colors.transparent,
          borderWidth: 0,
        };
      case 'danger':
        return {
          backgroundColor: theme.colors.red[600],
          borderColor: theme.colors.transparent,
          borderWidth: 1,
        };
      case 'danger-soft':
        return {
          backgroundColor: theme.colors.red[50],
          borderColor: theme.colors.red[200],
          borderWidth: 1,
        };
    }
  })();

  const content = (
    <View style={[styles.innerRow, { gap: theme.spacing[2] }]}>
      {loading ? <ActivityIndicator size="small" color={textColor} /> : leftIcon}
      <Text
        variant="label"
        color={textColor}
        style={{
          fontSize: size === 'sm' ? theme.typography.sizes.xs : theme.typography.sizes.sm,
        }}
      >
        {title}
      </Text>
      {!loading && rightIcon}
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: sizeConfig.minHeight,
          paddingHorizontal: sizeConfig.paddingHorizontal,
          paddingVertical: sizeConfig.paddingVertical,
          borderRadius: sizeConfig.borderRadius,
        },
        variantStyle,
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
      {...rest}
    >
      {variant === 'gradient' ? (
        <LinearGradient
          colors={gradientColors ?? [theme.blue[600], theme.colors.cyan[500]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: sizeConfig.borderRadius },
          ]}
        />
      ) : null}
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  innerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
});
