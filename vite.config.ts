import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './', // relative paths, so it works from any folder on any host
  // the app ships with a copy of the weekly data, so the first offline start works too
  define: { __WORLD__: JSON.stringify(JSON.parse(readFileSync(new URL('./public/world/world.json', import.meta.url), 'utf8'))) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-180.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,png,webp,woff2}'] },
      manifest: {
        name: 'Tutor Simulator',
        short_name: 'Tutor Sim',
        description: 'Run a private tutoring business in Tashkent.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
