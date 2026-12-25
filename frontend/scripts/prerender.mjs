import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import { PRERENDER_ROUTES, buildHeadTagsHtml } from '../src/seo/routeMeta.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(FRONTEND_DIR, 'dist');
const SSR_OUT_DIR = path.join(DIST_DIR, '.ssr');
const SEO_OUT_DIR = path.join(DIST_DIR, '_seo');

const ROUTE_OUTPUT_NAMES = {
  '/login': 'login.html',
  '/user-guide': 'user-guide.html',
  '/user-guide/admin': 'user-guide-admin.html',
  '/user-guide/teacher': 'user-guide-teacher.html',
  '/user-guide/student': 'user-guide-student.html',
  '/user-guide/accounts': 'user-guide-accounts.html',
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

    fs.mkdirSync(SEO_OUT_DIR, { recursive: true });

    for (const route of PRERENDER_ROUTES) {
      const outputName = ROUTE_OUTPUT_NAMES[route.path];
      if (!outputName) {
        throw new Error(`Missing output filename mapping for route: ${route.path}`);
      }

      const appHtml = render(route.path);
      if (!appHtml || appHtml.trim().length === 0) {
        throw new Error(`Prerender produced empty HTML for route: ${route.path}`);
      }

      const headTags = buildHeadTagsHtml(route);
      const html = template
        .replace(SEO_HEAD_PATTERN, headTags)
        .replace(ROOT_PATTERN, `<div id="root" data-prerendered="true">${appHtml}</div>`);

      const outFile = path.join(SEO_OUT_DIR, outputName);
      fs.writeFileSync(outFile, html, 'utf-8');
      console.log(`[prerender] ${route.path} -> dist/_seo/${outputName}`);
    }
  } finally {
    fs.rmSync(SSR_OUT_DIR, { recursive: true, force: true });
  }
}

prerender().catch((err) => {
  console.error('[prerender] Failed:', err);
  globalThis.process?.exit(1);
});
