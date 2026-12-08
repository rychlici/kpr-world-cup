import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt', // nikdy neobnovovat samo uprostřed soutěže, viz src/data/verze.ts
      injectRegister: null,
      includeAssets: ['ikona.svg', 'ikona-192.png', 'ikona-512.png'],
      manifest: {
        name: 'KPR World Cup Rychlíci',
        short_name: 'KPR World Cup',
        description: 'Řízení soutěže v kvalitě srdeční masáže. Funguje bez internetu.',
        lang: 'cs',
        start_url: './index.html',
        scope: './',
        display: 'standalone',
        background_color: '#f8f9f9',
        theme_color: '#243054',
        icons: [
          { src: 'ikona-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'ikona-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'ikona-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,woff,webmanifest}'],
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  build: {
    target: 'es2020',
    rollupOptions: {
      input: { index: 'index.html', obrazovka: 'obrazovka.html', tisk: 'tisk.html' },
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
