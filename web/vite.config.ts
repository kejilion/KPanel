import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    vue(),
    {
      name: 'kpanel-locale-catalogs',
      enforce: 'pre',
      transform(source, id) {
        const [file, query] = id.split('?')
        if (file?.endsWith('/src/i18n/messages/labels.json')) {
          const locale = new URLSearchParams(query).get('messages')
          const column = ['zh-CN', 'en-US', 'zh-TW'].indexOf(locale ?? '')
          if (column < 0) throw new Error(`Missing message locale in ${id}`)
          const labels: Record<string, string[]> = JSON.parse(source)
          const selected = Object.fromEntries(Object.entries(labels).map(([key, row]) => [key, row[column]]))
          return { code: JSON.stringify(selected), moduleType: 'json' }
        }
        if (!file?.includes('/src/i18n/pages/') || !file.endsWith('/phrases.json')) return
        // Select one language before Vite emits the JSON module, including in dev.
        const locale = new URLSearchParams(query).get('locale')
        if (locale !== 'en-US' && locale !== 'zh-TW') throw new Error(`Missing phrase locale in ${id}`)
        const rows: [string, string, string][] = JSON.parse(source)
        const column = locale === 'en-US' ? 1 : 2
        return { code: JSON.stringify(rows.map(row => [row[0], row[column]])), moduleType: 'json' }
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    dedupe: ['vue', 'vue-router'],
  },
  // Discover the lazy QR dependency up front so opening Settings cannot restart the dev page.
  optimizeDeps: { include: ['qrcode'] },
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
            // A page edit changes the router's import hashes. Keep Vue and the
            // default dictionary cacheable across such builds, without lazy pages.
            {
              name: 'framework', test: /[\\/]node_modules[\\/](?:@vue|vue|vue-router)[\\/]/,
              priority: 4, includeDependenciesRecursively: false,
            },
            {
              name: 'labels', test: /i18n[\\/]messages[\\/]labels\.json\?messages=zh-CN$/,
              priority: 4, includeDependenciesRecursively: false,
            },
            { name: 'boot', tags: ['$initial'], priority: 3 },
            // Login, public shares and the panel use the same controls and shared icons.
            {
              name: 'common',
              test: /[\\/](?:@lucide[\\/]vue[\\/]|components[\\/](?:common[\\/](?:LogoMark|LanguageSelector)|feedback[\\/]StatusBadge)\.vue$)/,
              minShareCount: 2,
              priority: 2,
            },
            // Pair each host badge with its lookup. Individual SVG flags stay lazy.
            { name: 'os-mark', test: /[\\/]OperatingSystemIcon\.vue$/ },
            { name: 'country-flag', test: /[\\/]CountryFlagIcon\.vue$/ },
            { name: 'shell', test: /[\\/]AppShell\.vue$/ },
            // Keep shared icon and desktop dependencies outside these dialogs,
            // so unrelated views can still load them on their own.
            {
              name: 'panel-tools',
              test: /[\\/](panelAccess|DnsResolutionGuide|KPanelUpdateDialog|SiteBindingProgress|useKPanelRelease|SiteDeleteDialog)\.(vue|ts)(\?|$)/,
              includeDependenciesRecursively: false,
            },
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
