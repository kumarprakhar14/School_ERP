import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GUIDE_IDS = ['home', 'admin', 'teacher', 'student', 'accounts'];
const DOCS_DIR = path.resolve(__dirname, 'public/docs');

function userGuidesPlugin() {
  const virtualId = 'virtual:user-guides';
  const resolvedId = `\0${virtualId}`;

  return {
    name: 'schoolchakra-user-guides',
    resolveId(id) {
      if (id === virtualId) return resolvedId;
      return null;
    },
    load(id) {
      if (id !== resolvedId) return null;
      const guides = {};
      for (const guideId of GUIDE_IDS) {
        const filePath = path.join(DOCS_DIR, `${guideId}.md`);
        this.addWatchFile(filePath);
        guides[guideId] = fs.readFileSync(filePath, 'utf-8');
      }
      return `export default ${JSON.stringify(guides)};`;
    },
    handleHotUpdate({ file, server }) {
      if (file.startsWith(DOCS_DIR) && file.endsWith('.md')) {
        const mod = server.moduleGraph.getModuleById(resolvedId);
        if (mod) {
          server.moduleGraph.invalidateModule(mod);
          server.ws.send({ type: 'full-reload' });
        }
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [userGuidesPlugin(), react(), tailwindcss()],
});
