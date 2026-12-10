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
import { Text } from './Text';

export interface InputProps extends TextInputProps {
  label?: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  containerStyle?: ViewStyle;
  isPassword?: boolean;
  inputRef?: React.Ref<TextInputInstance>;
}

export function Input({
  label,
  required = false,
  error,
  helperText,
  leftIcon,
  rightIcon,
  containerStyle,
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
    : isFocused
      ? theme.blue[500]
      : theme.colors.gray[200];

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
            backgroundColor: theme.colors.white,
            borderColor,
            borderRadius: theme.radii.lg,
            paddingHorizontal: theme.spacing[3.5],
          },
          isFocused && !error && {
            shadowColor: theme.blue[500],
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.16,
            shadowRadius: 4,
          },
          theme.shadows.sm,
        ]}
      >
        {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}

        <TextInput
          ref={inputRef}
          placeholderTextColor={theme.colors.gray[400]}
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
              color: theme.colors.gray[900],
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
              <Eye size={18} color={theme.colors.gray[400]} />
            ) : (
              <EyeOff size={18} color={theme.colors.gray[600]} />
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
    paddingVertical: 10,
  },
  leftIcon: {
    marginRight: 10,
  },
  rightIcon: {
    marginLeft: 10,
  },
});
