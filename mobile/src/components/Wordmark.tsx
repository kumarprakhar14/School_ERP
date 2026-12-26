import React from 'react';
import { Text, type TextStyle } from 'react-native';
import { colors, typography } from '@/theme/tokens';

export interface WordmarkProps {
  variant?: 'light' | 'dark';
  fontSize?: number;
  letterSpacing?: number;
  style?: TextStyle;
}

/**
 * Brand wordmark matching frontend/src/components/Wordmark.jsx
 * (#001A65 SCHOOL + #0066D6 CHAKRA on light; #3B82F6 + #1EA7FD on dark, Montserrat SemiBold 600).
 */
export function Wordmark({
  variant = 'light',
  fontSize = typography.sizes['2xl'],
  letterSpacing,
  style,
}: WordmarkProps) {
  const isDark = variant === 'dark';

  return (
    <Text
      style={[
        {
          fontFamily: 'Montserrat_600SemiBold',
          fontWeight: typography.weights.semibold,
          fontSize,
          letterSpacing: letterSpacing ?? fontSize * 0.12,
        },
        style,
      ]}
    >
      <Text style={{ color: isDark ? colors.brand.wordmarkDarkLeft : colors.brand.schoolNavy }}>
        SCHOOL
      </Text>
      <Text style={{ color: isDark ? colors.brand.wordmarkDarkRight : colors.brand.chakraBlue }}>
        CHAKRA
      </Text>
    </Text>
  );
}
