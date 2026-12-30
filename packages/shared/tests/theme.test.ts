import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SCHOOL_THEME_COLOR,
  THEME_COLOR_PRESETS,
  computeSchoolThemeVars,
  designTokens,
  mixSrgbHex,
  normalizeHexColor,
  pdfTokens,
  warmColors,
} from '../src/index';

describe('designTokens', () => {
  it('defines canonical spacing, typography, brand, warm campus, auth, and shadow tokens', () => {
    expect(designTokens.colors.brand.schoolNavy).toBe('#001A65');
    expect(designTokens.colors.brand.chakraBlue).toBe('#0066D6');
    expect(designTokens.colors.brand.upi).toBe('#00A15D');
    expect(designTokens.colors.auth.accent).toBe('#16C5E6');
    expect(warmColors.canvas).toBe('#f7f5f0');
    expect(warmColors.ink).toBe('#16181d');
    expect(warmColors.hairline).toBe('#e5e0d5');
    expect(designTokens.colors.semantic.background).toBe(warmColors.canvas);
    expect(THEME_COLOR_PRESETS.length).toBe(6);
    expect(pdfTokens.colors.primary).toBe('#2563eb');
    expect(designTokens.spacing[4]).toBe(16);
    expect(designTokens.semanticSpacing.paddingCard).toBe(24);
    expect(designTokens.typography.sizes['2xs']).toBe(10);
    expect(designTokens.typography.sizes.sm).toBe(14);
    expect(designTokens.typography.tracking.brand).toBe('0.12em');
    expect(designTokens.cssShadows.card).toContain('0 4px 24px');
    expect(designTokens.cssShadows.surface).toContain('rgb(22 24 29 / 0.04)');
  });

  it('defines the strict z-index layering hierarchy', () => {
    expect(designTokens.zIndex.navbar).toBe(60);
    expect(designTokens.zIndex.popover).toBe(90);
    expect(designTokens.zIndex.modal).toBe(100);
    // dropdown sits above modal (portal popovers inside modals) and below confirm
    expect(designTokens.zIndex.dropdown).toBe(110);
    expect(designTokens.zIndex.modal).toBeLessThan(designTokens.zIndex.dropdown);
    expect(designTokens.zIndex.dropdown).toBeLessThan(designTokens.zIndex.confirm);
    expect(designTokens.zIndex.confirm).toBe(200);
  });
});

describe('computeSchoolThemeVars', () => {
  it('defaults to #3b82f6 when themeColor is null, empty, or invalid', () => {
    expect(normalizeHexColor(null)).toBe(DEFAULT_SCHOOL_THEME_COLOR);
    expect(normalizeHexColor('')).toBe(DEFAULT_SCHOOL_THEME_COLOR);
    expect(normalizeHexColor('not-a-color')).toBe(DEFAULT_SCHOOL_THEME_COLOR);

    const palette = computeSchoolThemeVars(null);
    expect(palette.primary).toBe('#3b82f6');
    expect(palette.shades[500]).toBe('#3b82f6');
  });

  it('normalizes 3-digit hex and uppercase 6-digit hex', () => {
    expect(normalizeHexColor('#F00')).toBe('#ff0000');
    expect(normalizeHexColor('10B981')).toBe('#10b981');
  });

  it('matches web index.css sRGB color-mix ratios across shades 50..950', () => {
    const palette = computeSchoolThemeVars('#ff0000');
    // 50 = 10% #ff0000 + 90% #ffffff -> r=255, g=229.5->230 (e6), b=230
    expect(palette.shades[50]).toBe(mixSrgbHex('#ff0000', 10, '#ffffff'));
    expect(palette.shades[50]).toBe('#ffe6e6');
    expect(palette.shades[400]).toBe('#ff3333');
    expect(palette.shades[500]).toBe('#ff0000');
    // 600 = 85% #ff0000 + 15% #000000 -> r=216.75->217 (d9)
    expect(palette.shades[600]).toBe('#d90000');
    expect(palette.shades[800]).toBe('#800000');
    expect(palette.shades[950]).toBe('#260000');
    expect(palette.cssVars['--color-blue-600']).toBe('#d90000');
  });

  it('chooses accessible foreground contrast color for light vs dark school themes', () => {
    expect(computeSchoolThemeVars('#0f172a').contrastText).toBe('#ffffff');
    expect(computeSchoolThemeVars('#3b82f6').contrastText).toBe('#ffffff');
    expect(computeSchoolThemeVars('#facc15').contrastText).toBe('#111827');
  });
});
