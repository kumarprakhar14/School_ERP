import {
  THEME_COLOR_PRESETS,
  colors as sharedColors,
  layout as sharedLayout,
  pdfTokens as sharedPdfTokens,
  radii as sharedRadii,
  semanticColors as sharedSemanticColors,
  semanticSpacing as sharedSemanticSpacing,
  spacing as sharedSpacing,
  typography as sharedTypography,
  warmColors as sharedWarmColors,
} from '@schoolchakra/shared';

export const colors = sharedColors;
export const warmColors = sharedWarmColors;
export const semanticColors = sharedSemanticColors;
export const themeColorPresets = THEME_COLOR_PRESETS;
export const pdfTokens = sharedPdfTokens;
export const spacing = sharedSpacing;
export const semanticSpacing = sharedSemanticSpacing;
export const radii = sharedRadii;
export const typography = sharedTypography;
export const layout = sharedLayout;

export const screenLayout = {
  scrollContent: {
    paddingHorizontal: sharedSpacing[4],
    paddingTop: sharedSpacing[5],
    paddingBottom: sharedSpacing[8],
    gap: sharedSpacing[6],
  },
  contentPadding: {
    paddingHorizontal: sharedSpacing[4],
    paddingTop: sharedSpacing[5],
    paddingBottom: sharedSpacing[8],
  },
} as const;

export const overlays = {
  backdrop: 'rgba(17, 24, 39, 0.5)',
  backdropDark: 'rgba(17, 24, 39, 0.85)',
  backdropViewer: 'rgba(17, 24, 39, 0.92)',
  drawerBackdrop: 'rgba(0, 0, 0, 0.45)',
  borderTranslucent: 'rgba(0, 0, 0, 0.08)',
  glassSubtle: 'rgba(255, 255, 255, 0.16)',
  glass: 'rgba(255, 255, 255, 0.18)',
  glassPill: 'rgba(255, 255, 255, 0.2)',
  whiteMuted: 'rgba(255, 255, 255, 0.88)',
  whiteBright: 'rgba(255, 255, 255, 0.92)',
  blueTintDark: 'rgba(30, 58, 138, 0.2)',
  authSubtitle: 'rgba(203, 213, 225, 0.85)',
  authGridLine: 'rgba(56, 189, 248, 0.045)',
  authGlowTop: 'rgba(0, 184, 204, 0.3)',
  authGlowTopMid: 'rgba(6, 114, 138, 0.16)',
  authGlowTopEdge: 'rgba(2, 32, 51, 0)',
  authGlowBottom: 'rgba(6, 120, 156, 0.15)',
  authGlowBottomEdge: 'rgba(2, 14, 29, 0)',
} as const;

export const shadows = {
  none: {},
  sm: {
    shadowColor: sharedColors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  md: {
    shadowColor: sharedColors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  surface: {
    shadowColor: sharedWarmColors.ink,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  elevated: {
    shadowColor: sharedWarmColors.ink,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  },
  popover: {
    shadowColor: sharedWarmColors.ink,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.14,
    shadowRadius: 36,
    elevation: 6,
  },
  card: {
    shadowColor: sharedColors.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 24,
    elevation: 2,
  },
  modal: {
    shadowColor: sharedColors.black,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.15,
    shadowRadius: 32,
    elevation: 8,
  },
  inputFocus: {
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
  },
  authCard: {
    shadowColor: sharedColors.black,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.42,
    shadowRadius: 28,
    elevation: 12,
  },
  authCta: {
    shadowColor: sharedColors.auth.cta,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 6,
  },
} as const;

export const fontFaces = {
  sans: {
    '400': 'Inter_400Regular',
    '500': 'Inter_500Medium',
    '600': 'Inter_600SemiBold',
    '700': 'Inter_700Bold',
    '800': 'Inter_700Bold',
    '900': 'Inter_700Bold',
  },
  heading: {
    '400': 'PlusJakartaSans_600SemiBold',
    '500': 'PlusJakartaSans_600SemiBold',
    '600': 'PlusJakartaSans_600SemiBold',
    '700': 'PlusJakartaSans_700Bold',
    '800': 'PlusJakartaSans_800ExtraBold',
    '900': 'PlusJakartaSans_800ExtraBold',
  },
  mono: {
    '400': 'JetBrainsMono_400Regular',
    '500': 'JetBrainsMono_500Medium',
    '600': 'JetBrainsMono_600SemiBold',
    '700': 'JetBrainsMono_600SemiBold',
    '800': 'JetBrainsMono_600SemiBold',
    '900': 'JetBrainsMono_600SemiBold',
  },
} as const;

export type FontFamilyKey = keyof typeof fontFaces;

export const tokens = {
  colors,
  warmColors,
  semanticColors,
  themeColorPresets,
  pdfTokens,
  spacing,
  semanticSpacing,
  radii,
  typography,
  fontFaces,
  layout,
  screenLayout,
  overlays,
  shadows,
} as const;

export type DesignTokens = typeof tokens;
