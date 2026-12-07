import { defineConfig } from 'vite';

// The site is a project page: it lives under /hairpin-theory/, in development too.
export default defineConfig({
  base: '/hairpin-theory/',
  build: {
    chunkSizeWarningLimit: 800,      // three.js alone is about 530 kB minified
  },
});
