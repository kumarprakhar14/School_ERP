import {
  colors as sharedColors,
  radii as sharedRadii,
  spacing as sharedSpacing,
  typography as sharedTypography,
} from '@schoolchakra/shared';

export const colors = sharedColors;
export const spacing = sharedSpacing;
export const radii = sharedRadii;
export const typography = sharedTypography;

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
} as const;

export const tokens = {
  colors,
  spacing,
  radii,
  typography,
  shadows,
} as const;

export type DesignTokens = typeof tokens;
