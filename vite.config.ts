import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { coachMiddleware } from './server/coach.mjs'

// Cross-origin isolation enables the multi-threaded engine; without it the app falls back to one thread.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }

export default defineConfig(({ mode }) => {
  // `--mode web` builds the version for GitHub Pages, which lives in a folder named after the repository.
  const base = mode === 'web' ? process.env.BASE_PATH || '/chess-grandmaster-lab/' : '/'
  return {
  base,
  server: { port: 5173, host: '127.0.0.1', headers },
  preview: { port: 4173, host: '127.0.0.1', headers },
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
  plugins: [
    react(),
    { name: 'coach-api', configureServer: (s) => { s.middlewares.use(coachMiddleware()) }, configurePreviewServer: (s) => { s.middlewares.use(coachMiddleware()) } },
    VitePWA({
      disable: mode === 'app',
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Chess Grandmaster Lab', short_name: 'GM Lab', description: 'A personal chess academy that is free and runs on your own phone or computer.',
        theme_color: '#120f0a', background_color: '#120f0a', display: 'standalone', start_url: base, scope: base, id: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm,json}'],
        // GitHub Pages can only run the one-thread engine, so its visitors do not download the other one.
        globIgnores: ['engine/*-single-full*', 'engine/stockfish-19-single.*', ...(mode === 'web' ? ['engine/stockfish-19-lite.*'] : [])],
        maximumFileSizeToCacheInBytes: 4_000_000,
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'] },
  }
})
