import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  main: {
    build: {
      externalizeDeps: { exclude: ['date-fns', 'fast-xml-parser', 'zod', 'linkedom', '@supabase/supabase-js'] },
      rollupOptions: {
        input: { main: resolve('src/main/main.ts'), 'migrate-workspace': resolve('src/main/migrate-workspace.ts') },
        external: ['better-sqlite3']
      }
    }
  },
  preload: {
    build: {
      rollupOptions: {
        input: { index: resolve('src/preload/index.ts'), journal: resolve('src/preload/journal.ts') },
        output: { format: 'cjs', entryFileNames: '[name].cjs' }
      }
    }
  },
  renderer: {
    root: 'src/renderer',
    // Keep standard media queries in component CSS. In the desktop renderer the
    // three windows share the user's effective choice, including a local override.
    css: {
      postcss: {
        plugins: [{
          postcssPlugin: 'workbench-motion-preference',
          AtRule: {
            media(rule) {
              const query = /^\(prefers-reduced-motion:\s*(reduce|no-preference)\)$/.exec(rule.params)
              if (!query) return
              const level = query[1] === 'reduce' ? 'reduced' : 'full'
              rule.name = 'container'
              rule.params = `style(--workbench-motion: ${level})`
            }
          }
        }]
      }
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'workbench-csp',
        transformIndexHtml(html, context) {
          // Vite's React refresh preamble is inline; only the dev server permits it.
          return context.server
            ? html.replace("script-src 'self' 'wasm-unsafe-eval';", "script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline';")
            : html.replace("connect-src 'self' ws://127.0.0.1:*", "connect-src 'self'")
        }
      }
    ],
    server: { host: '127.0.0.1' },
    build: { minify: true, rollupOptions: { input: { main: resolve('src/renderer/index.html'), widget: resolve('src/renderer/widget.html'), rail: resolve('src/renderer/rail.html'), journal: resolve('src/renderer/journal.html') } } }
  }
})
