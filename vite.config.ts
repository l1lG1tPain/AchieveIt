import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/favicon.ico', 'icons-neon/*.png', 'mascot.webp', 'mascot-neon.webp'],
      manifest: {
        name: 'AchieveIt — задачи, фокус и уровни',
        short_name: 'AchieveIt',
        description: 'Планнер задач, встреч и напоминаний с фокус-таймером, отчётами и системой уровней.',
        lang: 'ru',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0B0B0E',
        theme_color: '#0B0B0E',
        categories: ['productivity'],
        id: '/',
        screenshots: [
          { src: '/screenshots/home.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'План на сегодня и календарь' },
          { src: '/screenshots/month.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'Месяц с нагрузкой по дням' },
          { src: '/screenshots/reports.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'Отчёты о фокусе и задачах' },
          { src: '/screenshots/desktop.png', sizes: '1440x900', type: 'image/png', form_factor: 'wide', label: 'AchieveIt на компьютере' },
        ],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Новая задача', url: '/?new=task', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Отчёты', url: '/reports', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,ico,webp,woff2,svg,mp3}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        globIgnores: ['screenshots/**'],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: { chunkSizeWarningLimit: 1000 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as any);
