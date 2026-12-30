/**
 * Canonical SchoolChakra design tokens shared across web, mobile, and PDF/JS consumers.
 * All CSS variables in frontend/src/styles/tokens.css and native theme tokens in
 * mobile/src/theme/tokens.ts align to this single source of truth.
 */

export const palette = {
  white: '#ffffff',
  black: '#000000',
  transparent: 'transparent',

  gray: {
    50: '#f9fafb',
    100: '#f3f4f6',
    200: '#e5e7eb',
    300: '#d1d5db',
    400: '#9ca3af',
    500: '#6b7280',
    600: '#4b5563',
    700: '#374151',
    800: '#1f2937',
    900: '#111827',
    950: '#030712',
  },

  slate: {
    50: '#f8fafc',
    100: '#f1f5f9',
    200: '#e2e8f0',
    300: '#cbd5e1',
    400: '#94a3b8',
    500: '#64748b',
    600: '#475569',
    700: '#334155',
    800: '#1e293b',
    900: '#0f172a',
    950: '#020617',
  },

  red: {
    50: '#fef2f2',
    100: '#fee2e2',
    200: '#fecaca',
    300: '#fca5a5',
    400: '#f87171',
    500: '#ef4444',
    600: '#dc2626',
    700: '#b91c1c',
    800: '#991b1b',
    900: '#7f1d1d',
  },

  emerald: {
    50: '#ecfdf5',
    100: '#d1fae5',
    200: '#a7f3d0',
    300: '#6ee7b7',
    400: '#34d399',
    500: '#10b981',
    600: '#059669',
    700: '#047857',
    800: '#065f46',
    900: '#064e3b',
  },

  green: {
    50: '#f0fdf4',
    100: '#dcfce7',
    200: '#bbf7d0',
    500: '#22c55e',
    600: '#16a34a',
    700: '#15803d',
    800: '#166534',
  },

  amber: {
    50: '#fffbeb',
    100: '#fef3c7',
    200: '#fde68a',
    300: '#fcd34d',
    400: '#fbbf24',
    500: '#f59e0b',
    600: '#d97706',
    700: '#b45309',
    800: '#92400e',
    900: '#78350f',
  },

  yellow: {
    50: '#fefce8',
    100: '#fef9c3',
    200: '#fef08a',
    400: '#facc15',
    500: '#eab308',
    600: '#ca8a04',
    700: '#a16207',
  },

  cyan: {
    50: '#ecfeff',
    100: '#cffafe',
    300: '#67e8f9',
    400: '#22d3ee',
    500: '#06b6d4',
    600: '#0891b2',
    700: '#0e7490',
  },

  sky: {
    50: '#f0f9ff',
    100: '#e0f2fe',
    200: '#bae6fd',
    400: '#38bdf8',
    500: '#0ea5e9',
    600: '#0284c7',
  },

  teal: {
    700: '#0f766e',
  },

  indigo: {
    50: '#eef2ff',
    100: '#e0e7ff',
    200: '#c7d2fe',
    500: '#6366f1',
    600: '#4f46e5',
    700: '#4338ca',
  },

  purple: {
    50: '#faf5ff',
    100: '#f3e8ff',
    200: '#e9d5ff',
    500: '#a855f7',
    600: '#9333ea',
    700: '#7e22ce',
    900: '#581c87',
  },

  pink: {
    50: '#fdf2f8',
    100: '#fce7f3',
    500: '#ec4899',
    600: '#db2777',
  },
} as const;

export const warmColors = {
  canvas: '#f7f5f0',
  rail: '#f1eee7',
  surface: '#ffffff',
  surfaceSubtle: '#faf9f5',
  surfaceMuted: '#ede9df',
  ink: '#16181d',
  inkSecondary: '#4a4f59',
  inkMuted: '#6c717d',
  inkSubtle: '#9499a6',
  hairline: '#e5e0d5',
  hairlineStrong: '#d3ccbd',
} as const;

export const THEME_COLOR_PRESETS = [
  { name: 'Cobalt', value: '#3b82f6' },
  { name: 'Navy', value: '#1d4ed8' },
  { name: 'Teal', value: '#0f766e' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Amber', value: '#b45309' },
  { name: 'Crimson', value: '#be123c' },
] as const;

export const brandColors = {
  schoolNavy: '#001A65',
  chakraBlue: '#0066D6',
  wordmarkDarkLeft: '#3B82F6',
  wordmarkDarkRight: '#1EA7FD',
  upi: '#00A15D',
  upiHover: '#008F51',
} as const;

export const authColors = {
  bg1: '#020D1B',
  bg2: '#031526',
  bg3: '#041D30',
  bg4: '#032536',
  accent: '#16C5E6',
  cta: '#0B84DE',
  link: '#0B74DE',
  heading: '#0B192C',
  label: '#111E33',
  ctaStart: '#1B5AE6',
  ctaMid: '#0C8FE3',
  ctaEnd: '#05CBD9',
  glowCyan: '#22D3EE',
  glowCyanLight: '#67E8F9',
  glowSky: '#38BDF8',
  arcEnd: '#0891B2',
} as const;

export const semanticColors = {
  background: warmColors.canvas,
  rail: warmColors.rail,
  surface: warmColors.surface,
  surfaceMuted: warmColors.surfaceMuted,
  surfaceSubtle: warmColors.surfaceSubtle,
  textPrimary: warmColors.ink,
  textSecondary: warmColors.inkSecondary,
  textMuted: warmColors.inkMuted,
  textSubtle: warmColors.inkSubtle,
  textInverse: palette.white,
  border: warmColors.hairline,
  borderSubtle: warmColors.surfaceMuted,
  borderStrong: warmColors.hairlineStrong,
  danger: palette.red[600],
  dangerBg: palette.red[50],
  dangerBorder: palette.red[100],
  success: palette.emerald[600],
  successBg: palette.emerald[50],
  successBorder: palette.emerald[200],
  warning: palette.amber[600],
  warningBg: palette.amber[50],
  warningBorder: palette.amber[200],
  info: palette.indigo[600],
  infoBg: palette.indigo[50],
  infoBorder: palette.indigo[200],
  watermarkNeutral: 'rgba(0, 0, 0, 0.05)',
  watermarkSuccess: 'rgba(16, 185, 129, 0.05)',
} as const;

export const colors = {
  ...palette,
  warm: warmColors,
  brand: brandColors,
  auth: authColors,
  semantic: semanticColors,
} as const;

export const pdfTokens = {
  qrColors: {
    dark: palette.black,
    light: palette.white,
  },
  colors: {
    white: palette.white,
    black: palette.black,
    textPrimary: palette.gray[900],
    textSecondary: palette.gray[600],
    textBody: palette.gray[700],
    textMuted: palette.gray[500],
    textSubtle: palette.gray[400],
    headingMuted: palette.slate[300],
    surfaceMuted: palette.gray[50],
    borderDefault: palette.gray[200],
    borderSubtle: palette.gray[100],
    primary: '#2563eb',
    primarySoft: '#dbeafe',
    danger: palette.red[600],
    success: palette.emerald[600],
    successDark: palette.emerald[700],
    successDot: palette.emerald[500],
    successBg: palette.emerald[50],
    successBorder: palette.emerald[100],
    warningDark: palette.amber[700],
    warningDot: palette.amber[500],
    warningBg: palette.amber[50],
    warningBorder: palette.amber[100],
    watermarkNeutral: 'rgba(0, 0, 0, 0.05)',
    watermarkSuccess: 'rgba(16, 185, 129, 0.05)',
  },
  fonts: {
    sans: 'Helvetica',
    bold: 'Helvetica-Bold',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    '2xl': 24,
    '3xl': 32,
    page: 40,
  },
  radii: {
    xs: 4,
    sm: 6,
  },
} as const;

/**
 * Spacing scale in px (4px base unit: step * 4).
 * Covers every spacing step used across mobile and web.
 */
export const spacing = {
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  2.5: 10,
  3: 12,
  3.5: 14,
  4: 16,
  4.5: 18,
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  9: 36,
  10: 40,
  11: 44,
  12: 48,
  14: 56,
  16: 64,
  20: 80,
  24: 96,
} as const;

export const semanticSpacing = {
  paddingPageX: spacing[6],
  paddingPageY: spacing[6],
  paddingCardSm: spacing[4],
  paddingCard: spacing[6],
  paddingCardLg: spacing[8],
  paddingModal: spacing[6],
  paddingInputX: spacing[3.5],
  paddingInputY: spacing[2],
  paddingBtnX: spacing[4],
  paddingBtnY: spacing[2],
  paddingBadgeX: spacing[2.5],
  paddingBadgeY: spacing[0.5],
  marginLabel: spacing[1],
  marginField: spacing[4],
  marginSection: spacing[6],
  marginHeader: spacing[6],
  gapXs: spacing[1],
  gapSm: spacing[2],
  gapMd: spacing[3],
  gapLg: spacing[4],
  gapXl: spacing[6],
  gap2xl: spacing[8],
} as const;

/**
 * Native radii (matches mobile/src/theme/tokens.ts) and web Tailwind CSS radius tokens.
 */
export const radii = {
  none: 0,
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  '2xl': 24,
  authCard: 22,
  full: 9999,
} as const;

export const webRadii = {
  none: '0px',
  sm: '0.25rem',
  md: '0.375rem',
  lg: '0.5rem',
  xl: '0.75rem',
  '2xl': '1rem',
  '3xl': '1.5rem',
  full: '9999px',
} as const;

export const typography = {
  families: {
    sans: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    heading: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    display: "'Montserrat', sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
    pdfSans: 'Helvetica',
    pdfBold: 'Helvetica-Bold',
  },
  sizes: {
    '2xs': 10,
    xs: 12,
    heroLabel: 13,
    sm: 14,
    heroCta: 14.4,
    base: 16,
    lg: 18,
    xl: 20,
    heroCardSm: 21.6,
    heroH1: 23.2,
    '2xl': 24,
    '3xl': 30,
    '4xl': 36,
    display: 48,
  },
  lineHeights: {
    '2xs': 14,
    xs: 16,
    sm: 20,
    base: 24,
    heroH1: 27,
    lg: 28,
    xl: 28,
    '2xl': 32,
    '3xl': 36,
    '4xl': 40,
    display: 56,
  },
  weights: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    extrabold: '800' as const,
    black: '900' as const,
  },
  tracking: {
    tighter: '-0.05em',
    tight: '-0.025em',
    heroH1: '-0.028em',
    heroCard: '-0.022em',
    normal: '0em',
    wide: '0.025em',
    wider: '0.05em',
    brandCompact: '0.1em',
    brand: '0.12em',
  },
  trackingNumeric: {
    tighter: -0.8,
    tight: -0.5,
    heroH1: -0.65,
    heroCard: -0.45,
    normal: 0,
    wide: 0.4,
    wider: 0.8,
    brandCompact: 1.44,
    brand: 1.8,
  },
  leading: {
    none: 1,
    tight: 1.25,
    snug: 1.375,
    normal: 1.5,
    relaxed: 1.625,
  },
} as const;

export const cssShadows = {
  none: 'none',
  sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  md: '0 4px 8px 0 rgb(0 0 0 / 0.08)',
  lg: '0 10px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
  xl: '0 12px 32px -8px rgb(0 0 0 / 0.15)',
  card: '0 4px 24px 0 rgb(0 0 0 / 0.03)',
  cardHover: '0 8px 30px 0 rgb(0 0 0 / 0.06)',
  surface: '0 1px 2px 0 rgb(22 24 29 / 0.04)',
  elevated: '0 8px 24px -6px rgb(22 24 29 / 0.08), 0 2px 6px -2px rgb(22 24 29 / 0.04)',
  popover: '0 16px 36px -10px rgb(22 24 29 / 0.14), 0 0 0 1px rgb(22 24 29 / 0.06)',
  sidebar: '4px 0 24px 0 rgb(0 0 0 / 0.02)',
  modal: '0 12px 32px -8px rgb(0 0 0 / 0.15)',
  authCard: '0 28px 72px -16px rgb(0 0 0 / 0.55), 0 0 0 1px rgb(255 255 255 / 0.1)',
  authCta: '0 6px 18px -4px rgb(12 132 226 / 0.45)',
} as const;

export const layout = {
  sidebarWidth: 256,
  sidebarCollapsedWidth: 76,
  navbarHeight: 64,
  inputHeight: 40,
  authContainerMaxWidth: 1280,
  authCardMaxWidth: 448,
} as const;

export const zIndex = {
  navbar: 60,
  popover: 90,
  modal: 100,
  // Portal-rendered dropdown/date-picker layer: above modals (popovers opened
  // inside a modal must not be covered) but below confirm dialogs.
  dropdown: 110,
  confirm: 200,
} as const;

export const designTokens = {
  colors,
  spacing,
  semanticSpacing,
  radii,
  webRadii,
  typography,
  cssShadows,
  layout,
  zIndex,
} as const;

export type DesignTokenSystem = typeof designTokens;
