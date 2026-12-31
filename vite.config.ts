import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  build: {
    target: 'es2017',
    assetsInlineLimit: 0,
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
  },
});
