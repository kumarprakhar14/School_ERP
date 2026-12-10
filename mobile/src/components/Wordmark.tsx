import React from 'react';
import { Text, type TextStyle } from 'react-native';
import { colors } from '@/theme/tokens';

export interface WordmarkProps {
  fontSize?: number;
  style?: TextStyle;
}

/**
 * Brand wordmark matching frontend/src/components/Wordmark.jsx
 * (#001A65 SCHOOL + #0066D6 CHAKRA, Montserrat SemiBold 600).
 */
export function Wordmark({ fontSize = 24, style }: WordmarkProps) {
  return (
    <Text
      style={[
        {
          fontFamily: 'Montserrat_600SemiBold',
          fontWeight: '600',
          fontSize,
          letterSpacing: fontSize * 0.12,
        },
        style,
      ]}
    >
      <Text style={{ color: colors.brand.schoolNavy }}>SCHOOL</Text>
      <Text style={{ color: colors.brand.chakraBlue }}>CHAKRA</Text>
    </Text>
  );
}
