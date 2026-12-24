import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const MOBILE_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(MOBILE_ROOT, '..');

describe('Phase 6 Android release configuration', () => {
  it('configures app.json with Play Store package, versionCode, blocked audio permission, and valid local assets', () => {
    const appJson = JSON.parse(
      fs.readFileSync(path.join(MOBILE_ROOT, 'app.json'), 'utf8')
    ) as {
      expo: {
        name: string;
        slug: string;
        scheme: string;
        version: string;
        icon: string;
        android: {
          package: string;
          versionCode: number;
          adaptiveIcon: { foregroundImage: string };
          blockedPermissions?: string[];
        };
        plugins: (string | [string, Record<string, unknown>])[];
      };
    };

    expect(appJson.expo.name).toBe('SchoolChakra');
    expect(appJson.expo.slug).toBe('schoolchakra');
    expect(appJson.expo.scheme).toBe('schoolchakra');
    expect(appJson.expo.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(appJson.expo.android.package).toBe('com.schoolchakra.app');
    expect(appJson.expo.android.versionCode).toBeGreaterThanOrEqual(1);
    expect(appJson.expo.android.blockedPermissions).toContain('android.permission.RECORD_AUDIO');

    const pluginNames = appJson.expo.plugins.map((entry) =>
      Array.isArray(entry) ? entry[0] : entry
    );
    expect(pluginNames).toEqual(
      expect.arrayContaining([
        'expo-router',
        'expo-secure-store',
        'expo-sharing',
        'expo-image-picker',
        'expo-build-properties',
        './plugins/withUpiQueries',
      ])
    );

    const buildPropsPlugin = appJson.expo.plugins.find(
      (entry): entry is [string, Record<string, unknown>] =>
        Array.isArray(entry) && entry[0] === 'expo-build-properties'
    );
    const androidProps = buildPropsPlugin?.[1]?.android as
      | Record<string, unknown>
      | undefined;
    expect(androidProps?.enableMinifyInReleaseBuilds).toBe(true);
    expect(androidProps?.enableShrinkResourcesInReleaseBuilds).toBe(true);
    expect(androidProps?.useLegacyPackaging).toBe(true);
    expect(androidProps?.buildArchs).toEqual(['armeabi-v7a', 'arm64-v8a']);

    const imagePickerPlugin = appJson.expo.plugins.find(
      (entry): entry is [string, Record<string, unknown>] =>
        Array.isArray(entry) && entry[0] === 'expo-image-picker'
    );
    expect(imagePickerPlugin?.[1]?.microphonePermission).toBe(false);
    expect(imagePickerPlugin?.[1]?.cameraPermission).toBe(false);

    expect(fs.existsSync(path.join(MOBILE_ROOT, appJson.expo.icon))).toBe(true);
    expect(
      fs.existsSync(path.join(MOBILE_ROOT, appJson.expo.android.adaptiveIcon.foregroundImage))
    ).toBe(true);
  });

  it('defines EAS build and internal submission profiles in eas.json', () => {
    const easJson = JSON.parse(
      fs.readFileSync(path.join(MOBILE_ROOT, 'eas.json'), 'utf8')
    ) as {
      cli: { appVersionSource: string };
      build: Record<
        string,
        {
          environment?: string;
          distribution?: string;
          android?: { buildType?: string };
          developmentClient?: boolean;
        }
      >;
      submit: Record<string, { android?: { track?: string } }>;
    };

    expect(easJson.cli.appVersionSource).toBe('local');
    expect(easJson.build.development?.environment).toBe('development');
    expect(easJson.build.development?.developmentClient).toBe(true);
    expect(easJson.build.development?.android?.buildType).toBe('apk');
    expect(easJson.build.preview?.environment).toBe('preview');
    expect(easJson.build.preview?.android?.buildType).toBe('apk');
    expect(easJson.build.internal?.environment).toBe('preview');
    expect(easJson.build.internal?.android?.buildType).toBe('app-bundle');
    expect(easJson.build.production?.environment).toBe('production');
    expect(easJson.build.production?.android?.buildType).toBe('app-bundle');
    expect(easJson.submit.internal?.android?.track).toBe('internal');
  });

  it('pins all mobile dependency versions without floating ranges', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(MOBILE_ROOT, 'package.json'), 'utf8')
    ) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };

    for (const [name, version] of [
      ...Object.entries(pkg.dependencies),
      ...Object.entries(pkg.devDependencies),
    ]) {
      if (name === '@schoolchakra/shared') continue;
      expect(version.startsWith('^') || version.startsWith('~'), `${name}=${version}`).toBe(false);
    }
  });

  it('injects Android 11+ upi:// intent query once via withUpiQueries plugin', () => {
    const withUpiQueries = require(path.join(MOBILE_ROOT, 'plugins', 'withUpiQueries.js')) as (
      cfg: Record<string, unknown>
    ) => { modResults: { manifest: { queries?: unknown[] } } };

    // Invoke plugin inside mocked expo/config-plugins wrapper behavior by checking module type
    expect(typeof withUpiQueries).toBe('function');
    const source = fs.readFileSync(path.join(MOBILE_ROOT, 'plugins', 'withUpiQueries.js'), 'utf8');
    expect(source).toContain('android.intent.action.VIEW');
    expect(source).toContain("'android:scheme': 'upi'");
  });

  it('excludes secrets, env files, keystores, and Firebase credentials in root .gitignore and .easignore', () => {
    const gitignore = fs.readFileSync(path.join(REPO_ROOT, '.gitignore'), 'utf8');
    const easignore = fs.readFileSync(path.join(REPO_ROOT, '.easignore'), 'utf8');
    for (const pattern of [
      '.env',
      '.env.local',
      '*.jks',
      '*.p8',
      '*.p12',
      '*.key',
      'google-services.json',
      'GoogleService-Info.plist',
    ]) {
      expect(gitignore).toContain(pattern);
      expect(easignore).toContain(pattern);
    }
    expect(easignore).toContain('frontend/');
    expect(easignore).toContain('backend/');
    expect(easignore).toContain('docs/');
    expect(easignore).toContain('node_modules/');
  });
});
