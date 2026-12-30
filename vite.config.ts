import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// نسخة المعاينة (mode=preview) تُعرض داخل إطار معزول لا يدعم Service Worker
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === 'preview'
      ? []
      : [
          VitePWA({
            registerType: 'prompt',
            injectRegister: null,
            includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
            manifest: {
              id: './',
              name: 'عيادة الحرانية للأسنان',
              short_name: 'الحرانية للأسنان',
              description: 'نظام إدارة عيادة أسنان: الاستقبال والمواعيد والملفات الطبية ومخطط الأسنان والفواتير والورديات.',
              lang: 'ar',
              dir: 'rtl',
              start_url: './',
              scope: './',
              display: 'standalone',
              background_color: '#0B2545',
              theme_color: '#0B2545',
              categories: ['medical', 'business', 'productivity'],
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
              shortcuts: [
                { name: 'الاستقبال', url: './#/reception', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
                { name: 'المتابعات', url: './#/followups', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
                { name: 'المواعيد', url: './#/appointments', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
                { name: 'الورديات', url: './#/shifts', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
              ],
              screenshots: [
                { src: 'screenshot-wide.png', sizes: '1280x800', type: 'image/png', form_factor: 'wide', label: 'لوحة المتابعة' },
                { src: 'screenshot-narrow.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'مخطط الأسنان على الموبايل' },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,css,html,svg,woff2,png}'],
              globIgnores: ['screenshot-*.png'],
              maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
              cleanupOutdatedCaches: true,
            },
          }),
        ]),
  ],
  build: { chunkSizeWarningLimit: 900, target: 'es2022' },
}))
