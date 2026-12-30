import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { computeSchoolThemeVars, designTokens } from '@schoolchakra/shared';
import { tokens } from '../src/theme/tokens';
import { ROLE_NAV_ITEMS } from '../src/components/shell/NavConfig';
import { getApiBaseUrl } from '../src/lib/env';

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

vi.mock('lucide-react-native', () => {
  const Icon = () => null;
  return {
    BookOpen: Icon,
    Bug: Icon,
    Building2: Icon,
    Calendar: Icon,
    CreditCard: Icon,
    FileText: Icon,
    Home: Icon,
    Layers: Icon,
    Settings: Icon,
    TrendingUp: Icon,
    Users: Icon,
  };
});

describe('mobile design tokens and navigation config', () => {
  it('defines consistent semantic colors, radii, spacing, and typography scales', () => {
    expect(tokens.colors.brand.schoolNavy).toBe('#001A65');
    expect(tokens.colors.brand.chakraBlue).toBe('#0066D6');
    expect(tokens.radii.lg).toBe(12);
    expect(tokens.radii.xl).toBe(16);
    expect(tokens.typography.sizes.sm).toBe(14);
    expect(tokens.screenLayout.scrollContent).toEqual({
      paddingHorizontal: 16,
      paddingTop: 20,
      paddingBottom: 32,
      gap: 24,
    });
  });

  it('keeps frontend/src/styles/tokens.css aligned with shared designTokens', () => {
    const tokensCssPath = path.resolve(__dirname, '../../frontend/src/styles/tokens.css');
    const css = fs.readFileSync(tokensCssPath, 'utf8');

    expect(css.toLowerCase()).toContain(`--color-brand-school-navy: ${designTokens.colors.brand.schoolNavy.toLowerCase()};`);
    expect(css.toLowerCase()).toContain(`--color-brand-chakra-blue: ${designTokens.colors.brand.chakraBlue.toLowerCase()};`);
    expect(css.toLowerCase()).toContain(`--color-brand-upi: ${designTokens.colors.brand.upi.toLowerCase()};`);
    expect(css.toLowerCase()).toContain(`--color-auth-accent: ${designTokens.colors.auth.accent.toLowerCase()};`);
    expect(css.toLowerCase()).toContain(`--color-canvas: ${designTokens.colors.warm.canvas.toLowerCase()};`);
    expect(css.toLowerCase()).toContain(`--color-rail: ${designTokens.colors.warm.rail.toLowerCase()};`);
    expect(css.toLowerCase()).toContain(`--color-ink: ${designTokens.colors.warm.ink.toLowerCase()};`);
    expect(css.toLowerCase()).toContain(`--color-hairline: ${designTokens.colors.warm.hairline.toLowerCase()};`);
    expect(css.toLowerCase()).toContain(`--color-gray-900: ${designTokens.colors.gray[900].toLowerCase()};`);
    expect(css).toContain(`--shadow-card: ${designTokens.cssShadows.card};`);
    expect(css).toContain(`--shadow-surface: ${designTokens.cssShadows.surface};`);
    expect(css).toContain(`--shadow-elevated: ${designTokens.cssShadows.elevated};`);
    expect(css).toContain(`--shadow-popover: ${designTokens.cssShadows.popover};`);
    expect(css).toContain(`--tracking-brand: ${designTokens.typography.tracking.brand};`);
    expect(css).toContain(`--tracking-brand-compact: ${designTokens.typography.tracking.brandCompact};`);
    expect(css).toContain(`--tracking-hero-h1: ${designTokens.typography.tracking.heroH1};`);
    expect(css).toContain(`--tracking-hero-card: ${designTokens.typography.tracking.heroCard};`);
    expect(tokens.radii.authCard).toBe(22);
  });

  it('keeps the frontend z-index layer tokens aligned with shared zIndex', () => {
    const tokensCssPath = path.resolve(__dirname, '../../frontend/src/styles/tokens.css');
    const css = fs.readFileSync(tokensCssPath, 'utf8');

    // Every shared z-layer must exist in tokens.css with the same numeric value
    // (--z-navbar, --z-popover, --z-modal, --z-dropdown, --z-confirm, ...).
    for (const [layer, value] of Object.entries(designTokens.zIndex)) {
      expect(css, `--z-${layer} missing or drifted in tokens.css`).toContain(
        `--z-${layer}: ${value};`
      );
    }

    // And the reverse: no extra --z-* custom properties in tokens.css that
    // shared does not know about (strict lockstep, invariant #3).
    const cssLayers = [...css.matchAll(/^\s*--z-([a-z-]+):\s*\d+;/gm)].map((m) => m[1]);
    expect(cssLayers.sort()).toEqual(Object.keys(designTokens.zIndex).sort());
  });

  it('computes full 50..950 shade scale for school theme switching', () => {
    const emerald = computeSchoolThemeVars('#10b981');
    const indigo = computeSchoolThemeVars('#4f46e5');
    expect(emerald.shades[500]).toBe('#10b981');
    expect(indigo.shades[500]).toBe('#4f46e5');
    expect(emerald.shades[50]).not.toBe(indigo.shades[50]);
  });

  it('defines navigation items for all 5 SchoolChakra roles', () => {
    expect(ROLE_NAV_ITEMS.SUPER_ADMIN.length).toBeGreaterThan(0);
    expect(ROLE_NAV_ITEMS.ADMIN.some((i) => i.path === '/admin/users')).toBe(true);
    expect(ROLE_NAV_ITEMS.TEACHER.some((i) => i.path === '/attendance')).toBe(true);
    expect(ROLE_NAV_ITEMS.STUDENT.some((i) => i.path === '/fees')).toBe(true);
    expect(ROLE_NAV_ITEMS.ACCOUNTS.some((i) => i.path === '/reports')).toBe(true);
  });

  it('resolves EXPO_PUBLIC_API_URL or Android emulator localhost bridge', () => {
    const original = process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_URL;
    expect(getApiBaseUrl()).toBe('http://10.0.2.2:5000/api');

    process.env.EXPO_PUBLIC_API_URL = 'https://staging.example.com/api/';
    expect(getApiBaseUrl()).toBe('https://staging.example.com/api');

    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = original;
    }
  });
});
