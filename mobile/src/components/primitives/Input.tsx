import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { Text } from './Text';

export interface InputProps extends TextInputProps {
  label?: string;
  required?: boolean;
  error?: string;
  warning?: boolean;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  containerStyle?: ViewStyle;
  inputWrapperStyle?: ViewStyle;
  isPassword?: boolean;
  inputRef?: React.Ref<TextInputInstance>;
}

export function Input({
  label,
  required = false,
  error,
  warning = false,
  helperText,
  leftIcon,
  rightIcon,
  containerStyle,
  inputWrapperStyle,
  isPassword = false,
  inputRef,
  secureTextEntry,
  style,
  onFocus,
  onBlur,
  ...rest
}: InputProps) {
  const theme = useTheme();
  const [isFocused, setIsFocused] = useState(false);
  const [passwordHidden, setPasswordHidden] = useState(true);

  const effectiveSecure = isPassword ? passwordHidden : secureTextEntry;
  const borderColor = error
    ? theme.colors.red[500]
    : warning
      ? theme.colors.amber[400]
      : isFocused
        ? theme.blue[500]
        : theme.semantic.border;

  const backgroundColor = warning ? theme.colors.amber[50] : theme.semantic.surface;

  return (
    <View style={containerStyle}>
      {label ? (
        <View style={styles.labelRow}>
          <Text variant="label" style={{ marginBottom: theme.spacing[1.5] }}>
            {label}
            {required ? (
              <Text variant="label" color={theme.colors.red[600]}>
                {' '}
                *
              </Text>
            ) : null}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor,
            borderColor,
            borderRadius: theme.radii.lg,
            paddingHorizontal: theme.spacing[3.5],
          },
          isFocused && !error && {
            shadowColor: warning ? theme.colors.amber[500] : theme.blue[500],
            ...theme.shadows.inputFocus,
          },
          theme.shadows.surface,
          inputWrapperStyle,
        ]}
      >
        {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}

        <TextInput
          ref={inputRef}
          placeholderTextColor={theme.semantic.textSubtle}
          secureTextEntry={effectiveSecure}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            {
              color: theme.semantic.textPrimary,
              fontSize: theme.typography.sizes.sm,
            },
            style,
          ]}
          {...rest}
        />

        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={passwordHidden ? 'Show password' : 'Hide password'}
            onPress={() => setPasswordHidden((prev) => !prev)}
            hitSlop={8}
            style={styles.rightIcon}
          >
            {passwordHidden ? (
              <Eye size={18} color={theme.semantic.textSubtle} />
            ) : (
              <EyeOff size={18} color={theme.semantic.textSecondary} />
            )}
          </Pressable>
        ) : rightIcon ? (
          <View style={styles.rightIcon}>{rightIcon}</View>
        ) : null}
      </View>

      {error ? (
        <Text variant="caption" color={theme.colors.red[600]} style={{ marginTop: theme.spacing[1] }}>
          {error}
        </Text>
      ) : helperText ? (
        <Text variant="caption" style={{ marginTop: theme.spacing[1] }}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    paddingVertical: spacing[2.5],
  },
  leftIcon: {
    marginRight: spacing[2.5],
  },
  rightIcon: {
    marginLeft: spacing[2.5],
  },
});
