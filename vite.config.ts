import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['pwa-192.png', 'pwa-512.png', 'pwa-maskable-512.png'],
        workbox: {
          // Cache all JS/CSS/HTML assets for offline use
          globPatterns: ['**/*.{js,css,html,woff2,woff,ttf,svg,png,ico}'],
          // Runtime cache for Google Fonts
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
        },
        manifest: {
          name: 'राष्ट्रिय सतर्कता केन्द्र — कार्यबोझ विश्लेषण',
          short_name: 'NVC डायरी',
          description: 'National Vigilance Centre Employee Workload Tracking & Analysis System',
          theme_color: '#1e3a8a',
          background_color: '#f8fafc',
          display: 'standalone',
          orientation: 'portrait-primary',
          scope: '/',
          start_url: '/',
          lang: 'ne',
          icons: [
            {
              src: 'pwa-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'pwa-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'pwa-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          categories: ['productivity', 'government'],
          shortcuts: [
            {
              name: 'दैनिक कार्य सम्पादन',
              short_name: 'कार्य अभिलेख',
              description: 'आजको कार्य लग गर्नुहोस्',
              url: '/?tab=emp-logs',
              icons: [{ src: 'pwa-192.png', sizes: '192x192' }],
            },
            {
              name: 'ड्यासबोर्ड',
              short_name: 'ड्यासबोर्ड',
              description: 'कार्यबोझ विश्लेषण हेर्नुहोस्',
              url: '/?tab=emp-dashboard',
              icons: [{ src: 'pwa-192.png', sizes: '192x192' }],
            },
          ],
        },
        devOptions: {
          enabled: false, // dev मा SW चलाउँदा Firebase SDK सँग conflict हुन्छ
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
