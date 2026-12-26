import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  DEFAULT_SCHOOL_THEME_COLOR,
  computeSchoolThemeVars,
  normalizeHexColor,
  type ComputedSchoolTheme,
  type SchoolThemeShades,
} from '@schoolchakra/shared';
import {
  colors,
  layout,
  overlays,
  radii,
  screenLayout,
  semanticColors,
  semanticSpacing,
  shadows,
  spacing,
  typography,
  warmColors,
} from './tokens';

export interface ThemeContextValue {
  themeColor: string;
  schoolTheme: ComputedSchoolTheme;
  blue: SchoolThemeShades;
  colors: typeof colors;
  warm: typeof warmColors;
  semantic: typeof semanticColors;
  overlays: typeof overlays;
  spacing: typeof spacing;
  semanticSpacing: typeof semanticSpacing;
  radii: typeof radii;
  typography: typeof typography;
  layout: typeof layout;
  screenLayout: typeof screenLayout;
  shadows: typeof shadows;
  setThemeColor: (hexColor?: string | null) => void;
  resetThemeColor: () => void;
}

const defaultComputed = computeSchoolThemeVars(DEFAULT_SCHOOL_THEME_COLOR);

const ThemeContext = createContext<ThemeContextValue>({
  themeColor: defaultComputed.primary,
  schoolTheme: defaultComputed,
  blue: defaultComputed.shades,
  colors,
  warm: warmColors,
  semantic: semanticColors,
  overlays,
  spacing,
  semanticSpacing,
  radii,
  typography,
  layout,
  screenLayout,
  shadows,
  setThemeColor: () => {},
  resetThemeColor: () => {},
});

export interface ThemeProviderProps {
  children: React.ReactNode;
  initialColor?: string | null;
  controlledColor?: string | null;
}

export function ThemeProvider({
  children,
  initialColor = DEFAULT_SCHOOL_THEME_COLOR,
  controlledColor,
}: ThemeProviderProps) {
  const [internalColor, setInternalColor] = useState<string>(() =>
    normalizeHexColor(initialColor)
  );

  const activeColor = controlledColor !== undefined
    ? normalizeHexColor(controlledColor)
    : internalColor;

  const setThemeColor = useCallback((hexColor?: string | null) => {
    setInternalColor(normalizeHexColor(hexColor));
  }, []);

  const resetThemeColor = useCallback(() => {
    setInternalColor(DEFAULT_SCHOOL_THEME_COLOR);
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const schoolTheme = computeSchoolThemeVars(activeColor);
    return {
      themeColor: schoolTheme.primary,
      schoolTheme,
      blue: schoolTheme.shades,
      colors,
      warm: warmColors,
      semantic: semanticColors,
      overlays,
      spacing,
      semanticSpacing,
      radii,
      typography,
      layout,
      screenLayout,
      shadows,
      setThemeColor,
      resetThemeColor,
    };
  }, [activeColor, setThemeColor, resetThemeColor]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
