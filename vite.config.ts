import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

/** The commit the page is built from, for the benchmark's result (src/game/bench.ts); none outside a repository. */
function commit(): string {
  try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; }
}

// The site is a project page: it lives under /hairpin-theory/, in development too.
export default defineConfig({
  base: '/hairpin-theory/',
  define: { __COMMIT__: JSON.stringify(commit()) },
  build: {
    chunkSizeWarningLimit: 800,      // three.js alone is about 530 kB minified
  },
});
