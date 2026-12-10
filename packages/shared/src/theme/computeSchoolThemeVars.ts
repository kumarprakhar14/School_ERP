export const DEFAULT_SCHOOL_THEME_COLOR = '#3b82f6';

export type ThemeShade = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;

export type SchoolThemeShades = Record<ThemeShade, string>;

export type SchoolThemeCssVars = Record<`--color-blue-${ThemeShade}`, string>;

export interface ComputedSchoolTheme {
  primary: string;
  shades: SchoolThemeShades;
  cssVars: SchoolThemeCssVars;
  isDarkPrimary: boolean;
  contrastText: '#ffffff' | '#111827';
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

/**
 * Parse a 3- or 6-digit hex color string into RGB components.
 * Returns null if invalid.
 */
export function parseHexColor(hex: string): RgbColor | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = Number.parseInt(cleaned[0]! + cleaned[0]!, 16);
    const g = Number.parseInt(cleaned[1]! + cleaned[1]!, 16);
    const b = Number.parseInt(cleaned[2]! + cleaned[2]!, 16);
    return { r, g, b };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    return { r, g, b };
  }
  return null;
}

/**
 * Format RGB channels (0..255) into lowercase 6-digit hex string.
 */
export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Normalize user/school hex color, falling back to DEFAULT_SCHOOL_THEME_COLOR (#3b82f6).
 */
export function normalizeHexColor(input?: string | null): string {
  if (!input || typeof input !== 'string') {
    return DEFAULT_SCHOOL_THEME_COLOR;
  }
  const parsed = parseHexColor(input);
  return parsed ? rgbToHex(parsed) : DEFAULT_SCHOOL_THEME_COLOR;
}

/**
 * Mix colorA and colorB in linear sRGB channel space, matching CSS
 * `color-mix(in srgb, colorA <weightA>%, colorB)`.
 */
export function mixSrgbHex(colorA: string, weightAPercent: number, colorB: string): string {
  const a = parseHexColor(colorA) ?? parseHexColor(DEFAULT_SCHOOL_THEME_COLOR)!;
  const b = parseHexColor(colorB) ?? { r: 255, g: 255, b: 255 };
  const wA = Math.max(0, Math.min(100, weightAPercent)) / 100;
  const wB = 1 - wA;

  return rgbToHex({
    r: a.r * wA + b.r * wB,
    g: a.g * wA + b.g * wB,
    b: a.b * wA + b.b * wB,
  });
}

/**
 * Relative luminance threshold (WCAG) to pick crisp foreground text on `primary`.
 */
export function isDarkColor(hex: string): boolean {
  const rgb = parseHexColor(hex);
  if (!rgb) return true;
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
  return lum < 0.45;
}

/**
 * Compute per-school blue-50..950 palette mirroring frontend/src/index.css:
 *   50..400: mix(primary, 10/20/40/60/80%, white)
 *   500:     primary
 *   600..950: mix(primary, 85/70/50/30/15%, black)
 */
export function computeSchoolThemeVars(themeColor?: string | null): ComputedSchoolTheme {
  const primary = normalizeHexColor(themeColor);
  const shades: SchoolThemeShades = {
    50: mixSrgbHex(primary, 10, '#ffffff'),
    100: mixSrgbHex(primary, 20, '#ffffff'),
    200: mixSrgbHex(primary, 40, '#ffffff'),
    300: mixSrgbHex(primary, 60, '#ffffff'),
    400: mixSrgbHex(primary, 80, '#ffffff'),
    500: primary,
    600: mixSrgbHex(primary, 85, '#000000'),
    700: mixSrgbHex(primary, 70, '#000000'),
    800: mixSrgbHex(primary, 50, '#000000'),
    900: mixSrgbHex(primary, 30, '#000000'),
    950: mixSrgbHex(primary, 15, '#000000'),
  };

  const cssVars: SchoolThemeCssVars = {
    '--color-blue-50': shades[50],
    '--color-blue-100': shades[100],
    '--color-blue-200': shades[200],
    '--color-blue-300': shades[300],
    '--color-blue-400': shades[400],
    '--color-blue-500': shades[500],
    '--color-blue-600': shades[600],
    '--color-blue-700': shades[700],
    '--color-blue-800': shades[800],
    '--color-blue-900': shades[900],
    '--color-blue-950': shades[950],
  };

  const dark = isDarkColor(primary);
  return {
    primary,
    shades,
    cssVars,
    isDarkPrimary: dark,
    contrastText: dark ? '#ffffff' : '#111827',
  };
}
