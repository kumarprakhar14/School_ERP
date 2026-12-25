/**
 * JS mirror of canonical SchoolChakra tokens for non-CSS contexts
 * (e.g., @react-pdf/renderer StyleSheet documents, QRCode colors, and runtime theme defaults)
 * where browser CSS var(--...) expressions are not supported.
 *
 * Keep aligned with frontend/src/styles/tokens.css and packages/shared/src/theme/tokens.ts.
 */

export const DEFAULT_THEME_COLOR = '#3b82f6';

export const THEME_COLOR_PRESETS = [
  { name: 'Cobalt', value: '#3b82f6' },
  { name: 'Navy', value: '#1d4ed8' },
  { name: 'Teal', value: '#0f766e' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Amber', value: '#b45309' },
  { name: 'Crimson', value: '#be123c' },
];

export const QR_COLORS = {
  dark: '#000000',
  light: '#ffffff',
};

export const PDF_COLORS = {
  white: '#ffffff',
  black: '#000000',
  textPrimary: '#111827',
  textSecondary: '#4b5563',
  textBody: '#374151',
  textMuted: '#6b7280',
  textSubtle: '#9ca3af',
  surfaceMuted: '#f9fafb',
  borderDefault: '#e5e7eb',
  borderSubtle: '#f3f4f6',
  primary: '#2563eb',
  primarySoft: '#dbeafe',
  danger: '#dc2626',
  success: '#059669',
  successDark: '#047857',
  successDot: '#10b981',
  successBg: '#ecfdf5',
  successBorder: '#d1fae5',
  warningDark: '#b45309',
  warningDot: '#f59e0b',
  warningBg: '#fffbeb',
  warningBorder: '#fef3c7',
  watermarkNeutral: 'rgba(0, 0, 0, 0.05)',
  watermarkSuccess: 'rgba(16, 185, 129, 0.05)',
};

export const PDF_FONTS = {
  sans: 'Helvetica',
  bold: 'Helvetica-Bold',
};

export const PDF_SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  page: 40,
};

export const PDF_RADII = {
  xs: 4,
  sm: 6,
};
