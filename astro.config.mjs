// https://astro.build/config
process.env.SHARP_CONCURRENCY = '1';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { VitePWA } from 'vite-plugin-pwa';

const SITE_URL = process.env.PUBLIC_SITE_URL || 'https://sydoryk.com/';
export default defineConfig({
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  markdown: {
    shikiConfig: {
    theme: "github-dark",
    wrap: true,
    }
  },
  envPrefix: 'PUBLIC_',
  site: SITE_URL,
  integrations: [
    sitemap({
      filter: (page) => {
        const lower = page.toLowerCase();
        return !(
          lower.includes('/upwork/') ||
          lower.includes('/packaging-showcase') ||
          lower.includes('/fabric-configurator') ||
          lower.includes('/coverletter_') ||
          lower.includes('/detail/fans') ||
          lower.includes('/embed/') ||
          lower.includes('/product_packaging_designer_upwork') ||
          lower.includes('/upwork_solidworks_rendering') ||
          lower.includes('/technical_implementation_specialist_neuroforecast')
        );
      },
    }),
  ],
  css: {
    preprocessorOptions: {
      sass: {
        api: "modern",
      },
    },
  },
  vite: {
    plugins: [
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        workbox: {
          navigateFallback: '/',
          runtimeCaching: [
            {
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/assets/') && url.pathname.endsWith('.mp4'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'video-cache',
                rangeRequests: true,
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
                },
              },
            },
          ],
        },
      }),
    ],
  },
})