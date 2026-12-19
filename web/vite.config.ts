import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    dedupe: ['vue', 'vue-router'],
  },
  server: {
    host: '127.0.0.1',
    port: 4173,
    proxy: {
      '^/mcp$': {
        target: process.env.VITE_DEV_API_TARGET || 'http://127.0.0.1:8080',
        changeOrigin: process.env.VITE_DEV_API_CHANGE_ORIGIN === 'true',
      },
      '/api': {
        ws: true,
        target: process.env.VITE_DEV_API_TARGET || 'http://127.0.0.1:8080',
        changeOrigin: process.env.VITE_DEV_API_CHANGE_ORIGIN === 'true',
      },
      '^/f/': {
        target: process.env.VITE_DEV_API_TARGET || 'http://127.0.0.1:8080',
        changeOrigin: process.env.VITE_DEV_API_CHANGE_ORIGIN === 'true',
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    assetsDir: 'assets',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Keep static startup dependencies together without pulling in lazy pages.
            { name: 'boot', tags: ['$initial'], priority: 3 },
            { name: 'icons', test: /[\\/]@lucide[\\/]vue[\\/]/, minShareCount: 2, priority: 2 },
            // Login and public shares use these controls without the authenticated shell.
            { name: 'common', test: /[\\/]components[\\/](common[\\/](LogoMark|LanguageSelector)|feedback[\\/]StatusBadge)\.vue$/, priority: 1 },
            { name: 'shell', test: /[\\/]AppShell\.vue$/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    css: true,
    // Keep jsdom resource use bounded while release checks also run Go.
    maxWorkers: 2,
    // Reuse compiled dependencies across isolated workers. Keep coverage and caller overrides intact.
    env: process.env.NODE_COMPILE_CACHE || process.env.NODE_DISABLE_COMPILE_CACHE || process.env.NODE_V8_COVERAGE
      ? {}
      : { NODE_COMPILE_CACHE: fileURLToPath(new URL('./node_modules/.cache/vitest-compile', import.meta.url)) },
  },
})
