import path from 'node:path';
import type { Health, Me } from '@kinora/shared';
import express, { type RequestHandler } from 'express';
import helmet from 'helmet';
import { schemaVersion, type Db } from './db/index.js';
import { apiNotFound, errorHandler } from './errors.js';
import { sameOriginWrites } from './middleware/auth.js';
import type { passwordAuth } from './middleware/password.js';
import { copyRoutes } from './routes/copies.js';
import { eanRoutes } from './routes/ean.js';
import { extraRoutes, transferRoutes } from './routes/extras.js';
import { filmRoutes } from './routes/films.js';
import { imageRoutes } from './routes/images.js';
import { shelfRoutes } from './routes/shelves.js';
import { tmdbRoutes } from './routes/tmdb.js';
import type { Services } from './services/index.js';

export interface AppDeps {
  db: Db;
  services: Services;
  webDir: string;
  /** Cloudflare Access. null avec `password`, ou en développement. */
  auth: RequestHandler | null;
  /** Connexion par mot de passe : seule l'API est protégée, la page de connexion reste servie. */
  password?: ReturnType<typeof passwordAuth>;
}

export function createApp({ db, services, webDir, auth, password }: AppDeps) {
  const app = express();
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // La TLS est assurée par Cloudflare ; localhost doit rester utilisable en HTTP.
          upgradeInsecureRequests: null,
          frameSrc: ['https://www.youtube-nocookie.com'],
          // ZXing, qui lit les codes-barres, est compilé en WebAssembly.
          scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
          workerSrc: ["'self'", 'blob:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
        },
      },
      // YouTube exige l'origine de la page pour lire une vidéo intégrée.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  // Seule route publique : utilisée par le contrôle de santé de Docker.
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', schemaVersion: schemaVersion(db) } satisfies Health);
  });

  // Rien de personnel ici : le téléphone peut lire icônes et manifeste sans session.
  app.use('/icons', express.static(path.join(webDir, 'icons'), { maxAge: '1d', fallthrough: false }));
  app.get('/manifest.webmanifest', (_req, res) => {
    res.sendFile('manifest.webmanifest', { root: webDir });
  });

  if (auth) app.use(auth);
  app.use(sameOriginWrites);
  if (password) app.use('/api', password.routes, password.requireSession);

  // Toujours demandée au réseau, jamais au service worker : Cloudflare Access peut
  // donc afficher sa connexion, puis on revient à la page d'origine.
  app.get('/connexion', (req, res) => {
    const target = String(req.query.retour ?? '/');
    res.set('Cache-Control', 'no-store');
    res.redirect(/^\/(?![/\\])[^\s\\]*$/.test(target) ? target : '/');
  });

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(transferRoutes(services));
  api.use(express.json({ limit: '1mb' }));
  api.get('/me', (_req, res) => {
    res.json({ email: res.locals.email ?? null, account: res.locals.account } satisfies Me);
  });
  api.use('/tmdb', tmdbRoutes(services));
  api.use('/films', filmRoutes(services));
  api.use('/copies', copyRoutes(services));
  api.use('/shelves', shelfRoutes(services));
  api.use('/ean', eanRoutes(services));
  api.use(extraRoutes(services));
  api.use('/images', imageRoutes(services));
  api.use(apiNotFound);
  app.use('/api', api);

  app.use('/assets', express.static(path.join(webDir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use(express.static(webDir, { cacheControl: false, setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') }));
  // Routes du front (React Router).
  app.get('/{*route}', (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.sendFile('index.html', { root: webDir });
  });

  app.use(errorHandler);
  return app;
}
