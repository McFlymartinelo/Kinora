import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 3210);

/** Teste le front compilé contre le vrai serveur, avec un faux TMDB : lancer `npm run build` avant. */
export default defineConfig({
  testDir: 'e2e',
  // Une seule base de démonstration, partagée par tous les tests.
  workers: 1,
  timeout: 20_000,
  expect: { timeout: 4_000 },
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: 'fr-FR',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run demo',
    env: { PORT: String(port) },
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
  },
});
