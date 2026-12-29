#!/usr/bin/env node
/**
 * SchoolChakra static inventory — fast, read-only repository snapshot for security & QA audits.
 *
 * What it does:
 *   - Counts routes, mounted routers, pre-limiter mounts, controllers/services/validators, Prisma models/enums,
 *     migrations, notification events, tests, frontend pages/components, mobile screens, shared files, lockfiles, CI.
 *   - Reports metadata: git HEAD, tracked .env-like paths (names only), _headers header names, app.json flags.
 *   - Hotspot lists: files using $queryRaw/$executeRaw, rawUnsafe occurrences (static read only).
 *
 * Hard safety rules:
 *   - NEVER reads or prints contents of any `.env` / `.env.*` file (watched file names are read from git ls-files).
 *   - Does not execute repository code, install packages, touch databases, or make network calls.
 *   - Writes only when `--out <file>` is explicitly provided (JSON report); otherwise stdout only.
 *
 * Usage:
 *   node scripts/static-inventory.mjs [repo-root] [--out inventory.json] [--json]
 *
 * Exit codes: 0 success, 2 usage/IO error.
 *
 * The output is a starting point, not a finding list. Every potential issue must be verified against current source
 * and compared with references/baseline-risk-backlog.md (SC-BASE-001..047) before reporting.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const INVENTORY_VERSION = '1.0';

const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'coverage', '.expo', '.next', '.turbo', '.cache',
  '.venv', 'venv', 'android', 'ios', '.dart_tool', 'vendor', '.idea', '.vscode', 'out',
]);

const CODE_EXT_RE = /\.(?:js|jsx|ts|tsx|mjs|cjs)$/;
const TEST_EXT_RE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const isCodeFile = (name) => CODE_EXT_RE.test(name);
const isTestFile = (name) => TEST_EXT_RE.test(name);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function safeRead(filePath) {
  const base = path.basename(filePath).toLowerCase();
  // Never read environment files, even if accidentally referenced by name.
  if (base === '.env' || base.startsWith('.env.')) return null;
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function isDir(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

function isFile(p) {
  try { return fs.statSync(p).isFile(); } catch { return false; }
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function rel(root, full) {
  return toPosix(path.relative(root, full));
}

function readDir(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
}

/** Recursively list files under root/startRel (repo-relative POSIX paths), skipping heavy/generated dirs and symlinks. */
function walk(root, startRel, { filter = null, skipDirs = SKIP_DIRS } = {}) {
  const out = [];
  const start = path.join(root, ...startRel.split('/'));
  if (!isDir(start)) return out;
  const visit = (dir) => {
    for (const ent of readDir(dir)) {
      if (ent.isSymbolicLink()) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (skipDirs.has(ent.name)) continue;
        visit(full);
      } else if (ent.isFile()) {
        if (filter && !filter(full, ent.name)) continue;
        out.push(rel(root, full));
      }
    }
  };
  visit(start);
  return out.sort();
}

function countMatches(text, regex) {
  if (!text) return 0;
  const global = regex.global ? regex : new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
  const m = text.match(global);
  return m ? m.length : 0;
}

function readJson(root, relPath, warnings) {
  const txt = safeRead(path.join(root, ...relPath.split('/')));
  if (txt === null) return null;
  try {
    return JSON.parse(txt);
  } catch (err) {
    warnings.push(`Could not parse JSON at ${relPath}: ${err.message}`);
    return null;
  }
}

function runGit(root, args) {
  try {
    return execFileSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 15000,
      maxBuffer: 32 * 1024 * 1024,
    }).replace(/\r?\n$/, '');
  } catch {
    return null;
  }
}

function inventoryGit(root, warnings) {
  const head = runGit(root, ['rev-parse', '--short', 'HEAD']);
  if (head === null) {
    warnings.push('Not a git repository or git is unavailable: git metadata and tracked-file checks were skipped.');
    return {
      available: false, head: null, fullHead: null, branch: null, dirtyFileCount: null,
      trackedEnvFiles: null, sensitiveTrackedFiles: null, frontendEnvTracked: null,
    };
  }
  const fullHead = runGit(root, ['rev-parse', 'HEAD']);
  const branch = runGit(root, ['branch', '--show-current']);
  const status = runGit(root, ['status', '--porcelain']);
  const dirtyFileCount = status === null ? null : (status.trim() === '' ? 0 : status.split(/\r?\n/).filter(Boolean).length);
  const tracked = runGit(root, ['ls-files']);
  let trackedEnvFiles = null;
  let sensitiveTrackedFiles = null;
  if (tracked !== null) {
    const files = tracked.split(/\r?\n/).filter(Boolean);
    trackedEnvFiles = files.filter((f) => /(^|\/)\.env($|\.)/.test(f)).sort();
    sensitiveTrackedFiles = files.filter((f) => {
      const base = path.posix.basename(f);
      return /\.(?:jks|keystore|p12|p8|pem|key|mobileprovision)$/i.test(base)
        || /^(?:google-services\.json|GoogleService-Info\.plist|id_rsa|id_ed25519)$/i.test(base);
    }).sort();
  }
  return {
    available: true,
    head,
    fullHead,
    branch: branch || null,
    dirtyFileCount,
    trackedEnvFiles,
    sensitiveTrackedFiles,
    frontendEnvTracked: trackedEnvFiles ? trackedEnvFiles.includes('frontend/.env') : null,
  };
}

function inventoryBackend(root, warnings) {
  if (!isDir(path.join(root, 'backend'))) {
    warnings.push('backend/ directory not found.');
    return { present: false };
  }

  // Routes and mounts
  const routeFiles = walk(root, 'backend/src/routes', { filter: (_f, n) => n.endsWith('.js') }).map((f) => path.posix.basename(f));
  const featureRouterFiles = routeFiles.filter((f) => f.endsWith('.routes.js') && f !== 'index.routes.js');
  const indexRoutesText = safeRead(path.join(root, 'backend', 'src', 'routes', 'index.routes.js')) || '';
  const mounted = [];
  for (const m of indexRoutesText.matchAll(/router\.use\(\s*['"]([^'"]+)['"]\s*,\s*(\w+)\s*\)/g)) {
    mounted.push({ prefix: m[1], router: m[2] });
  }

  // app.js pre-limiter ordering and headers
  const appText = safeRead(path.join(root, 'backend', 'src', 'app.js')) || '';
  const appLines = appText.split(/\r?\n/);
  const limiterIdx = appLines.findIndex((l) => /app\.use\(\s*['"]\/api['"]\s*,\s*globalApiLimiter/.test(l));
  const limiterLine = limiterIdx >= 0 ? limiterIdx + 1 : null;
  const candidates = [
    { name: 'GET /api/health', re: /app\.get\(\s*['"]\/api\/health['"]/ },
    { name: 'POST /api/webhooks/resend', re: /app\.post\(\s*['"]\/api\/webhooks\/resend['"]/ },
    { name: 'USE /api/inngest', re: /['"]\/api\/inngest['"]/ },
  ];
  const preLimiterMounts = candidates.map((c) => {
    const idx = appLines.findIndex((l) => c.re.test(l));
    const line = idx >= 0 ? idx + 1 : null;
    return {
      name: c.name,
      line,
      beforeGlobalLimiter: line !== null && limiterLine !== null ? line < limiterLine : null,
    };
  });
  const securityHeaders = [...new Set([...appText.matchAll(/res\.setHeader\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]))];
  const jsonLimitMatch = appText.match(/express\.json\(\s*\{\s*limit:\s*['"]([^'"]+)['"]/);
  const trustProxyMatch = appText.match(/app\.set\(\s*['"]trust proxy['"]\s*,\s*([^)]+)\)/);

  // Domain source counts
  const controllers = walk(root, 'backend/src/controllers', { filter: (_f, n) => n.endsWith('.js') });
  const services = walk(root, 'backend/src/services', { filter: (_f, n) => n.endsWith('.js') });
  const validators = walk(root, 'backend/src/validators', { filter: (_f, n) => n.endsWith('.js') });
  const middlewares = walk(root, 'backend/src/middlewares', { filter: (_f, n) => n.endsWith('.js') });
  const utils = walk(root, 'backend/src/utils', { filter: (_f, n) => n.endsWith('.js') });
  const repositories = walk(root, 'backend/src/repositories', { filter: (_f, n) => n.endsWith('.js') });
  const notificationFiles = walk(root, 'backend/src/notifications', { filter: (_f, n) => n.endsWith('.js') });
  const outboxFiles = notificationFiles.filter((f) => f.includes('/notifications/outbox/'));
  const webhookFiles = notificationFiles.filter((f) => f.includes('/notifications/webhooks/'));
  const workflowFiles = walk(root, 'backend/src/workflows', { filter: (_f, n) => /\.(?:json|js)$/.test(n) }).map((f) => path.posix.basename(f));

  // Prisma schema (models/enums)
  const schemaText = safeRead(path.join(root, 'backend', 'prisma', 'schema.prisma')) || '';
  const models = [...schemaText.matchAll(/^\s*model\s+([A-Za-z_]\w*)\s*\{/gm)].map((m) => m[1]);
  const enums = [...schemaText.matchAll(/^\s*enum\s+([A-Za-z_]\w*)\s*\{/gm)].map((m) => m[1]);

  // Migrations
  const migrationsDir = path.join(root, 'backend', 'prisma', 'migrations');
  const migrations = readDir(migrationsDir)
    .filter((d) => d.isDirectory() && isFile(path.join(migrationsDir, d.name, 'migration.sql')))
    .map((d) => d.name)
    .sort();

  // Notification event registry
  const registryText = safeRead(path.join(root, 'backend', 'src', 'notifications', 'eventRegistry.js')) || '';
  const eventKeys = [...new Set([...registryText.matchAll(/eventType:\s*['"]([A-Z0-9_]+)['"]/g)].map((m) => m[1]))].sort();

  // Tests
  const testFiles = walk(root, 'backend/tests', { filter: (_f, n) => n.endsWith('.test.js') });
  const parityFiles = walk(root, 'backend/tests', { filter: (_f, n) => n.endsWith('.parity.js') });
  let testCases = 0;
  for (const f of testFiles) testCases += countMatches(safeRead(path.join(root, ...f.split('/'))), /(?<![.\w$])test\s*\(/g);

  // Seed scripts (heuristic guards only; never print secrets or defaults)
  const seedFiles = ['seed.js', 'seedDemoSchool.js'].map((name) => {
    const relPath = `backend/prisma/${name}`;
    const text = safeRead(path.join(root, 'backend', 'prisma', name));
    return {
      file: relPath,
      present: text !== null,
      mentionsNodeEnv: text === null ? null : /\bNODE_ENV\b/.test(text),
      mentionsConfirmation: text === null ? null : /\b(?:confirm|readline|prompt)\b/i.test(text),
    };
  });

  // Raw SQL hotspots (file names only; requires manual review)
  const backendSource = walk(root, 'backend/src', { filter: (_f, n) => n.endsWith('.js') });
  const rawSqlFiles = [];
  const rawUnsafeFiles = [];
  for (const f of backendSource) {
    const text = safeRead(path.join(root, ...f.split('/'))) || '';
    if (/\$(?:query|execute)Raw\b/.test(text)) rawSqlFiles.push(f);
    if (/\$(?:query|execute)RawUnsafe\b/.test(text)) rawUnsafeFiles.push(f);
  }

  // Environment variable names referenced in config (names only; no values)
  const envJsText = safeRead(path.join(root, 'backend', 'src', 'config', 'env.js')) || '';
  const envVarNames = [...new Set([...envJsText.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)].map((m) => m[1]))].sort();

  const pkg = readJson(root, 'backend/package.json', warnings) || {};

  return {
    present: true,
    routeFiles: routeFiles.length,
    routeFileNames: routeFiles,
    featureRouterFiles: featureRouterFiles.length,
    mountedRouters: mounted,
    mountedRouterCount: mounted.length,
    indexRoutesFile: 'backend/src/routes/index.routes.js',
    appMiddleware: {
      globalApiLimiterLine: limiterLine,
      preLimiterMounts,
      securityHeadersInAppJs: securityHeaders,
      jsonBodyLimit: jsonLimitMatch ? jsonLimitMatch[1] : null,
      trustProxy: trustProxyMatch ? trustProxyMatch[1].trim() : null,
    },
    counts: {
      controllers: controllers.length,
      services: services.length,
      validators: validators.length,
      middlewares: middlewares.length,
      utils: utils.length,
      repositories: repositories.length,
      notificationFiles: notificationFiles.length,
      notificationOutboxFiles: outboxFiles.length,
      notificationWebhookFiles: webhookFiles.length,
    },
    prisma: {
      schemaPresent: schemaText.length > 0,
      modelCount: models.length,
      enumCount: enums.length,
      models,
      enums,
      migrationsCount: migrations.length,
      migrations,
    },
    notifications: {
      eventRegistryPresent: registryText.length > 0,
      eventKeyCount: eventKeys.length,
      eventKeys,
      workflowFiles,
    },
    tests: {
      testFileCount: testFiles.length,
      testCaseCount: testCases,
      testFiles,
      parityTemplateCount: parityFiles.length,
      parityFiles,
      testScript: pkg?.scripts?.test ?? null,
    },
    seeds: seedFiles,
    hotspots: {
      rawSqlFiles,
      rawUnsafeFiles,
    },
    envVarNames,
  };
}

function securityHeaderReport(headersText) {
  const headerNames = [];
  let inRules = false;
  for (const rawLine of headersText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (!/^\s/.test(rawLine)) {
      // Path rule line (e.g. "/*" or "/login")
      inRules = line.startsWith('/');
      continue;
    }
    if (!inRules) continue;
    const idx = line.indexOf(':');
    if (idx > 0) {
      const name = line.slice(0, idx).trim().toLowerCase();
      if (name && !headerNames.includes(name)) headerNames.push(name);
    }
  }
  const required = [
    ['Content-Security-Policy', 'content-security-policy'],
    ['Strict-Transport-Security', 'strict-transport-security'],
    ['X-Frame-Options', 'x-frame-options'],
    ['X-Content-Type-Options', 'x-content-type-options'],
    ['Referrer-Policy', 'referrer-policy'],
    ['Permissions-Policy', 'permissions-policy'],
  ];
  const present = {};
  const missing = [];
  for (const [label, key] of required) {
    const has = headerNames.includes(key);
    present[label] = has;
    if (!has) missing.push(label);
  }
  return { headerNames, securityHeadersPresent: present, missingSecurityHeaders: missing };
}

function inventoryFrontend(root, warnings) {
  if (!isDir(path.join(root, 'frontend'))) {
    warnings.push('frontend/ directory not found.');
    return { present: false };
  }
  const pages = walk(root, 'frontend/src/pages', { filter: (_f, n) => isCodeFile(n) });
  const components = walk(root, 'frontend/src/components', { filter: (_f, n) => isCodeFile(n) });
  const testFiles = [
    ...walk(root, 'frontend/src', { filter: (_f, n) => isTestFile(n) }),
    ...walk(root, 'frontend/tests', { filter: (_f, n) => isTestFile(n) }),
    ...walk(root, 'frontend/e2e', { filter: (_f, n) => isTestFile(n) }),
  ];
  const pkg = readJson(root, 'frontend/package.json', warnings) || {};
  const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const candidateRunners = ['vitest', 'jest', '@playwright/test', 'playwright', 'cypress', '@testing-library/react', 'mocha'];
  const testRunners = candidateRunners.filter((d) => Object.prototype.hasOwnProperty.call(allDeps, d));
  const headersText = safeRead(path.join(root, 'frontend', 'public', '_headers')) || '';
  const headers = securityHeaderReport(headersText);
  const tokensCss = safeRead(path.join(root, 'frontend', 'src', 'styles', 'tokens.css')) || '';
  const indexHtml = safeRead(path.join(root, 'frontend', 'index.html')) || '';

  const externalTokensCssHosts = [...new Set([...tokensCss.matchAll(/url\(\s*['"]?https?:\/\/([^'")\s/]+)/gi)].map((m) => m[1]))].sort();
  const externalIndexHtmlHosts = [...new Set([...indexHtml.matchAll(/https?:\/\/([^'")\s<>]+)/gi)].map((m) => m[1].replace(/\/$/, '')))].sort();

  return {
    present: true,
    pagesCount: pages.length,
    pages,
    componentsCount: components.length,
    testFileCount: testFiles.length,
    testFiles,
    testRunnersInstalled: testRunners,
    testScript: pkg?.scripts?.test ?? null,
    buildScript: pkg?.scripts?.build ?? null,
    lintScript: pkg?.scripts?.lint ?? null,
    publicFiles: {
      headersFilePresent: headersText.length > 0,
      headers: headers.headerNames,
      securityHeadersPresent: headers.securityHeadersPresent,
      missingSecurityHeaders: headers.missingSecurityHeaders,
      serviceWorkerPresent: isFile(path.join(root, 'frontend', 'public', 'serviceWorker.js')),
      redirectsFilePresent: isFile(path.join(root, 'frontend', 'public', '_redirects')),
      notFoundHtmlPresent: isFile(path.join(root, 'frontend', 'public', '404.html')),
    },
    prerenderScriptPresent: isFile(path.join(root, 'frontend', 'scripts', 'prerender.mjs')),
    externalHosts: {
      tokensCss: externalTokensCssHosts,
      indexHtml: externalIndexHtmlHosts,
    },
  };
}

function inventoryShared(root, warnings) {
  if (!isDir(path.join(root, 'packages', 'shared'))) {
    warnings.push('packages/shared/ directory not found.');
    return { present: false };
  }
  const srcFiles = walk(root, 'packages/shared/src', { filter: (_f, n) => isCodeFile(n) });
  const apiDomainFiles = walk(root, 'packages/shared/src/api/domains', { filter: (_f, n) => isCodeFile(n) });
  const testFiles = walk(root, 'packages/shared/tests', { filter: (_f, n) => isTestFile(n) });
  let testCases = 0;
  let domOrStorageReferences = 0;
  for (const f of testFiles) testCases += countMatches(safeRead(path.join(root, ...f.split('/'))), /(?<![.\w$])(?:it|test)\s*\(/g);
  for (const f of srcFiles) domOrStorageReferences += countMatches(safeRead(path.join(root, ...f.split('/'))), /\b(?:window|document|localStorage|sessionStorage)\b/g);

  const pkg = readJson(root, 'packages/shared/package.json', warnings) || {};
  return {
    present: true,
    sourceFileCount: srcFiles.length,
    apiDomainFileCount: apiDomainFiles.length,
    apiDomainFiles,
    testFileCount: testFiles.length,
    testFiles,
    testCaseCount: testCases,
    domOrStorageReferences,
    packageName: pkg.name ?? null,
    typecheckScript: pkg?.scripts?.typecheck ?? null,
    testScript: pkg?.scripts?.test ?? null,
  };
}

function inventoryMobile(root, warnings) {
  if (!isDir(path.join(root, 'mobile'))) {
    warnings.push('mobile/ directory not found.');
    return { present: false };
  }
  const routeFiles = walk(root, 'mobile/app', { filter: (_f, n) => isCodeFile(n) });
  const layouts = routeFiles.filter((f) => path.posix.basename(f).startsWith('_layout.'));
  const screens = routeFiles.filter((f) => !path.posix.basename(f).startsWith('_layout.'));
  const components = walk(root, 'mobile/src/components', { filter: (_f, n) => isCodeFile(n) });
  const testFiles = walk(root, 'mobile/tests', { filter: (_f, n) => isTestFile(n) });
  let testCases = 0;
  for (const f of testFiles) testCases += countMatches(safeRead(path.join(root, ...f.split('/'))), /(?<![.\w$])(?:it|test)\s*\(/g);
  const plugins = walk(root, 'mobile/plugins', { filter: (_f, n) => isCodeFile(n) }).map((f) => path.posix.basename(f));

  const appJson = readJson(root, 'mobile/app.json', warnings);
  const expo = appJson && isObject(appJson.expo) ? appJson.expo : null;
  const pluginEntries = Array.isArray(expo?.plugins)
    ? expo.plugins.map((p) => (Array.isArray(p)
      ? { name: typeof p[0] === 'string' ? p[0] : null, options: isObject(p[1]) ? p[1] : null }
      : { name: typeof p === 'string' ? p : null, options: null }))
    : [];
  const buildProps = pluginEntries.find((p) => p.name === 'expo-build-properties')?.options;
  const androidBuildProps = isObject(buildProps?.android) ? buildProps.android : {};
  const blockedPermissions = Array.isArray(expo?.android?.blockedPermissions) ? expo.android.blockedPermissions : [];
  const easIgnoreFiles = ['mobile/.easignore', '.easignore'].filter((f) => isFile(path.join(root, ...f.split('/'))));

  return {
    present: true,
    routeFileCount: routeFiles.length,
    screenCount: screens.length,
    layoutCount: layouts.length,
    layouts,
    componentsCount: components.length,
    testFileCount: testFiles.length,
    testFiles,
    testCaseCount: testCases,
    pluginFiles: plugins,
    appJson: {
      present: expo !== null,
      name: expo?.name ?? null,
      version: expo?.version ?? null,
      scheme: expo?.scheme ?? null,
      androidPackage: expo?.android?.package ?? null,
      versionCode: expo?.android?.versionCode ?? null,
      blockedPermissions,
      recordAudioBlocked: blockedPermissions.includes('android.permission.RECORD_AUDIO'),
      allowBackup: expo?.android?.allowBackup ?? null,
      usesCleartextTraffic: expo?.android?.usesCleartextTraffic ?? androidBuildProps.usesCleartextTraffic ?? null,
      pluginNames: pluginEntries.map((p) => p.name).filter(Boolean),
      buildPropertiesAndroid: {
        enableMinifyInReleaseBuilds: androidBuildProps.enableMinifyInReleaseBuilds ?? null,
        enableShrinkResourcesInReleaseBuilds: androidBuildProps.enableShrinkResourcesInReleaseBuilds ?? null,
        useLegacyPackaging: androidBuildProps.useLegacyPackaging ?? null,
        buildArchs: Array.isArray(androidBuildProps.buildArchs) ? androidBuildProps.buildArchs : null,
      },
    },
    guards: {
      adminLayoutPresent: layouts.some((f) => /^mobile\/app\/\(app\)\/admin\/_layout\./.test(f)),
      superAdminLayoutPresent: layouts.some((f) => /^mobile\/app\/\(app\)\/super-admin\/_layout\./.test(f)),
    },
    easJsonPresent: isFile(path.join(root, 'mobile', 'eas.json')),
    easIgnoreFiles,
    androidDirPresent: isDir(path.join(root, 'mobile', 'android')),
  };
}

function inventoryRepository(root, warnings) {
  const lockfiles = ['package-lock.json', 'backend/package-lock.json', 'frontend/package-lock.json'].map((relPath) => ({
    path: relPath,
    present: isFile(path.join(root, ...relPath.split('/'))),
  }));
  const rootPkg = readJson(root, 'package.json', warnings) || {};
  const githubWorkflows = walk(root, '.github/workflows', { filter: (_f, n) => /\.ya?ml$/.test(n) }).map((f) => path.posix.basename(f));
  return {
    lockfiles,
    workspaces: rootPkg.workspaces ?? null,
    rootScripts: rootPkg.scripts ? Object.keys(rootPkg.scripts) : [],
    ci: {
      githubWorkflows,
      githubWorkflowCount: githubWorkflows.length,
      gitlabCi: isFile(path.join(root, '.gitlab-ci.yml')),
      circleCi: isFile(path.join(root, '.circleci', 'config.yml')),
    },
    easIgnorePresent: isFile(path.join(root, '.easignore')),
  };
}

export function buildInventory(repoRoot) {
  const root = path.resolve(repoRoot);
  if (!isDir(root)) throw new Error(`Repository root is not a directory: ${root}`);
  const warnings = [];
  const git = inventoryGit(root, warnings);
  const repository = inventoryRepository(root, warnings);
  const backend = inventoryBackend(root, warnings);
  const frontend = inventoryFrontend(root, warnings);
  const shared = inventoryShared(root, warnings);
  const mobile = inventoryMobile(root, warnings);

  return {
    inventoryVersion: INVENTORY_VERSION,
    tool: 'schoolchakra-static-inventory',
    generatedAt: new Date().toISOString(),
    repoRoot: root,
    readOnly: true,
    notes: [
      'Counts and flags are static heuristics from source text; verify at HEAD before reporting.',
      'Contents of .env/.env.* files are never read; tracked env paths come only from git ls-files.',
      'Does not run tests, execute repo code, access databases, or call external services.',
    ],
    git,
    repository,
    backend,
    frontend,
    shared,
    mobile,
    warnings,
  };
}

function renderSummary(inv) {
  const lines = [];
  lines.push('SchoolChakra static inventory (read-only snapshot)');
  lines.push(`Repo: ${inv.repoRoot}`);
  if (inv.git.available) {
    lines.push(`Git: ${inv.git.head} on ${inv.git.branch || '(detached)'} | dirty files: ${inv.git.dirtyFileCount}`);
    lines.push(`Tracked env files (names only): ${inv.git.trackedEnvFiles?.length ? inv.git.trackedEnvFiles.join(', ') : 'none'}`);
    if (inv.git.sensitiveTrackedFiles?.length) lines.push(`Tracked sensitive-looking files: ${inv.git.sensitiveTrackedFiles.join(', ')}`);
  } else {
    lines.push('Git: unavailable');
  }
  const b = inv.backend;
  if (b.present) {
    lines.push('');
    lines.push('BACKEND');
    lines.push(`  Route files: ${b.routeFiles} (feature routers: ${b.featureRouterFiles}; mounted prefixes: ${b.mountedRouterCount})`);
    lines.push(`  Mounted: ${b.mountedRouters.map((m) => `${m.prefix} -> ${m.router}`).join(' | ')}`);
    lines.push(`  Pre-limiter mounts: ${b.appMiddleware.preLimiterMounts.map((p) => `${p.name} (line ${p.line ?? 'n/a'}; beforeLimiter=${p.beforeGlobalLimiter})`).join(' | ')}`);
    lines.push(`  API security headers in app.js: ${b.appMiddleware.securityHeadersInAppJs.join(', ') || 'none detected'}`);
    lines.push(`  Counts: controllers=${b.counts.controllers} services=${b.counts.services} validators=${b.counts.validators} middlewares=${b.counts.middlewares} repositories=${b.counts.repositories} notificationFiles=${b.counts.notificationFiles}`);
    lines.push(`  Prisma: models=${b.prisma.modelCount} enums=${b.prisma.enumCount} migrations=${b.prisma.migrationsCount}`);
    lines.push(`  Notification events: ${b.notifications.eventKeyCount} | workflow files: ${b.notifications.workflowFiles.join(', ') || 'none'}`);
    lines.push(`  Tests: ${b.tests.testFileCount} .test.js files (${b.tests.testCaseCount} test() calls) + ${b.tests.parityTemplateCount} parity templates | script: ${b.tests.testScript ?? 'n/a'}`);
    lines.push(`  Seeds: ${b.seeds.map((s) => `${s.file}(present=${s.present}, mentionsNodeEnv=${s.mentionsNodeEnv}, mentionsConfirmation=${s.mentionsConfirmation})`).join(' | ')}`);
    lines.push(`  Raw SQL hotspot files: ${b.hotspots.rawSqlFiles.length} | rawUnsafe files: ${b.hotspots.rawUnsafeFiles.length}`);
  }
  const f = inv.frontend;
  if (f.present) {
    lines.push('');
    lines.push('FRONTEND');
    lines.push(`  Pages: ${f.pagesCount} | components: ${f.componentsCount} | test files: ${f.testFileCount} | runners: ${f.testRunnersInstalled.join(', ') || 'none'} | test script: ${f.testScript ?? 'none'}`);
    lines.push(`  _headers: [${f.publicFiles.headers.join(', ') || 'missing'}] | missing security headers: ${f.publicFiles.missingSecurityHeaders.join(', ') || 'none'}`);
    lines.push(`  public extras: serviceWorker=${f.publicFiles.serviceWorkerPresent} _redirects=${f.publicFiles.redirectsFilePresent} 404=${f.publicFiles.notFoundHtmlPresent} | prerender script=${f.prerenderScriptPresent}`);
    lines.push(`  External hosts: tokens.css=[${f.externalHosts.tokensCss.join(', ')}] index.html=[${f.externalHosts.indexHtml.join(', ')}]`);
  }
  const s = inv.shared;
  if (s.present) {
    lines.push('');
    lines.push('SHARED');
    lines.push(`  Source files: ${s.sourceFileCount} (API domain files: ${s.apiDomainFileCount}) | tests: ${s.testFileCount} files / ${s.testCaseCount} cases | DOM/storage refs in src: ${s.domOrStorageReferences}`);
  }
  const m = inv.mobile;
  if (m.present) {
    lines.push('');
    lines.push('MOBILE');
    lines.push(`  Route files: ${m.routeFileCount} => screens=${m.screenCount}, layouts=${m.layoutCount} | components: ${m.componentsCount} | tests: ${m.testFileCount} files / ${m.testCaseCount} cases`);
    lines.push(`  app.json: version=${m.appJson.version} versionCode=${m.appJson.versionCode} package=${m.appJson.androidPackage} recordAudioBlocked=${m.appJson.recordAudioBlocked} allowBackup=${m.appJson.allowBackup} usesCleartextTraffic=${m.appJson.usesCleartextTraffic}`);
    lines.push(`  Guards: admin/_layout=${m.guards.adminLayoutPresent} super-admin/_layout=${m.guards.superAdminLayoutPresent} | eas.json=${m.easJsonPresent} | .easignore=[${m.easIgnoreFiles.join(', ') || 'none'}] | android dir=${m.androidDirPresent}`);
    lines.push(`  Plugin files: ${m.pluginFiles.join(', ') || 'none'} | app.json plugin names: ${m.appJson.pluginNames.join(', ') || 'none'}`);
  }
  lines.push('');
  const r = inv.repository;
  lines.push('REPOSITORY');
  lines.push(`  Lockfiles: ${r.lockfiles.map((l) => `${l.path}=${l.present ? 'present' : 'MISSING'}`).join(' | ')}`);
  lines.push(`  CI: GitHub workflows=${r.ci.githubWorkflowCount} gitlab=${r.ci.gitlabCi} circle=${r.ci.circleCi} | root scripts: ${r.rootScripts.join(', ') || 'none'}`);
  if (inv.warnings.length) {
    lines.push('');
    lines.push('WARNINGS');
    for (const w of inv.warnings) lines.push(`  - ${w}`);
  }
  return lines.join('\n');
}

function parseArgs(argv) {
  const args = { root: null, out: null, json: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--json') args.json = true;
    else if (a === '--out') {
      i += 1;
      if (i >= argv.length) throw new Error('--out requires a file path');
      args.out = argv[i];
    } else if (a.startsWith('--out=')) args.out = a.slice('--out='.length);
    else if (a.startsWith('-')) throw new Error(`Unknown option: ${a}`);
    else if (args.root === null) args.root = a;
    else throw new Error(`Unexpected positional argument: ${a}`);
  }
  return args;
}

function usage() {
  return [
    'Usage: node scripts/static-inventory.mjs [repo-root] [--out inventory.json] [--json]',
    '',
    'Read-only SchoolChakra inventory. Never reads .env contents, never executes repo code, never touches DB/network.',
    '  repo-root   Path to SchoolChakra repository (default: current directory)',
    '  --out FILE  Also write the JSON inventory to FILE (only when explicitly requested)',
    '  --json      Print JSON to stdout instead of the human summary',
  ].join('\n');
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`ERROR: ${err.message}\n\n${usage()}`);
    process.exit(2);
  }
  if (args.help) {
    console.log(usage());
    process.exit(0);
  }
  const rootArg = args.root || process.cwd();
  let inventory;
  try {
    inventory = buildInventory(rootArg);
  } catch (err) {
    console.error(`ERROR: ${err.message}`);
    process.exit(2);
  }

  if (args.out) {
    const outPath = path.resolve(process.cwd(), args.out);
    try {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, `${JSON.stringify(inventory, null, 2)}\n`, 'utf8');
    } catch (err) {
      console.error(`ERROR: cannot write inventory to ${outPath}: ${err.message}`);
      process.exit(2);
    }
  }

  if (args.json) console.log(JSON.stringify(inventory, null, 2));
  else {
    console.log(renderSummary(inventory));
    if (args.out) console.log(`\nJSON inventory written to: ${path.resolve(process.cwd(), args.out)}`);
  }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isDirectRun) main();
