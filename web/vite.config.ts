import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const icon = (name: string, size: number, purpose: 'any' | 'maskable') => ({
  src: `/icons/${name}-${size}.png`,
  sizes: `${size}x${size}`,
  type: 'image/png',
  purpose,
});

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // La mise à jour attend l'accord de l'utilisateur : un formulaire en cours n'est jamais perdu.
      registerType: 'prompt',
      injectRegister: false,
      // Le manifeste doit être demandé avec le cookie de Cloudflare Access.
      useCredentials: true,
      manifest: {
        id: '/',
        name: 'Kinora',
        short_name: 'Kinora',
        description: 'Catalogue personnel de films physiques',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          icon('kinora-pwa', 192, 'any'),
          icon('kinora-pwa', 512, 'any'),
          icon('kinora-pwa-maskable', 192, 'maskable'),
          icon('kinora-pwa-maskable', 512, 'maskable'),
        ],
      },
      workbox: {
        globPatterns: ['index.html', 'theme.js', 'assets/*.{js,css}', 'assets/*latin*.woff2', 'icons/*.svg'],
        // La 3D est lourde et facultative : téléchargée à la première ouverture seulement.
        globIgnores: ['assets/Shelf3D-*'],
        // À laisser au réseau : API, reconnexion et pages internes de Cloudflare Access.
        navigateFallbackDenylist: [/^\/api\//, /^\/connexion/, /^\/cdn-cgi\//],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/api/images/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'affiches',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 400, maxAgeSeconds: 30 * 86_400, purgeOnQuotaError: true },
            },
          },
        ],
      },
    }),
  ],
  server: { proxy: { '/api': 'http://127.0.0.1:3000', '/connexion': 'http://127.0.0.1:3000' } },
  test: { environment: 'jsdom' },
});
