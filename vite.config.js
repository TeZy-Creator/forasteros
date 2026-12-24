import { defineConfig } from 'vite';

// Dev stays at http://127.0.0.1:5173/ ; the production build and its local preview
// target the GitHub Pages project site https://tezy-creator.github.io/forasteros/
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/forasteros/' : '/',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
}));
