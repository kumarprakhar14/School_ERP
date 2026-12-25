import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import { PRERENDER_ROUTES, buildHeadTagsHtml } from '../src/seo/routeMeta.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(FRONTEND_DIR, 'dist');
const SSR_OUT_DIR = path.join(DIST_DIR, '.ssr');

const ROUTE_OUTPUT_PATHS = {
  '/login': 'login.html',
  '/user-guide': path.join('user-guide', 'index.html'),
  '/user-guide/admin': path.join('user-guide', 'admin.html'),
  '/user-guide/teacher': path.join('user-guide', 'teacher.html'),
  '/user-guide/student': path.join('user-guide', 'student.html'),
  '/user-guide/accounts': path.join('user-guide', 'accounts.html'),
};

const SEO_HEAD_PATTERN = /<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/;
const ROOT_PATTERN = /<div id="root"><\/div>/;

async function prerender() {
  const templatePath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Missing built index.html at ${templatePath}. Run "vite build" first.`);
  }

  const template = fs.readFileSync(templatePath, 'utf-8');
  if (!SEO_HEAD_PATTERN.test(template)) {
    throw new Error('Could not find SEO_HEAD_START/SEO_HEAD_END markers in dist/index.html.');
  }
  if (!ROOT_PATTERN.test(template)) {
    throw new Error('Could not find <div id="root"></div> mount node in dist/index.html.');
  }

  await build({
    root: FRONTEND_DIR,
    logLevel: 'silent',
    build: {
      ssr: 'src/entry-prerender.jsx',
      outDir: 'dist/.ssr',
      emptyOutDir: true,
      rollupOptions: {
        output: {
          entryFileNames: 'entry-prerender.mjs',
        },
      },
    },
  });

  try {
    const ssrEntryPath = path.join(SSR_OUT_DIR, 'entry-prerender.mjs');
    const { render } = await import(pathToFileURL(ssrEntryPath).href);

    for (const route of PRERENDER_ROUTES) {
      const relativeOutPath = ROUTE_OUTPUT_PATHS[route.path];
      if (!relativeOutPath) {
        throw new Error(`Missing output path mapping for route: ${route.path}`);
      }

      const appHtml = render(route.path);
      if (!appHtml || appHtml.trim().length === 0) {
        throw new Error(`Prerender produced empty HTML for route: ${route.path}`);
      }

      const headTags = buildHeadTagsHtml(route);
      const html = template
        .replace(SEO_HEAD_PATTERN, headTags)
        .replace(ROOT_PATTERN, `<div id="root" data-prerendered="true">${appHtml}</div>`);

      const outFile = path.join(DIST_DIR, relativeOutPath);
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, html, 'utf-8');
      console.log(`[prerender] ${route.path} -> dist/${relativeOutPath.replace(/\\/g, '/')}`);
    }
  } finally {
    fs.rmSync(SSR_OUT_DIR, { recursive: true, force: true });
  }
}

prerender().catch((err) => {
  console.error('[prerender] Failed:', err);
  globalThis.process?.exit(1);
});
