import path from 'node:path';
import type { Health, Me } from '@kinora/shared';
import express, { type RequestHandler } from 'express';
import helmet from 'helmet';
import { schemaVersion, type Db } from './db/index.js';
import { apiNotFound, errorHandler } from './errors.js';
import { sameOriginWrites } from './middleware/auth.js';
import { copyRoutes } from './routes/copies.js';
import { filmRoutes } from './routes/films.js';
import { imageRoutes } from './routes/images.js';
import { tmdbRoutes } from './routes/tmdb.js';
import type { Services } from './services/index.js';

export interface AppDeps {
  db: Db;
  services: Services;
  webDir: string;
  /** null : aucune authentification (développement uniquement). */
  auth: RequestHandler | null;
}

export function createApp({ db, services, webDir, auth }: AppDeps) {
  const app = express();
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // La TLS est assurée par Cloudflare ; localhost doit rester utilisable en HTTP.
          upgradeInsecureRequests: null,
          frameSrc: ['https://www.youtube-nocookie.com'],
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

  if (auth) app.use(auth);
  app.use(sameOriginWrites);

  const api = express.Router();
  api.use(express.json({ limit: '1mb' }));
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.get('/me', (_req, res) => {
    res.json({ email: res.locals.email ?? null } satisfies Me);
  });
  api.use('/tmdb', tmdbRoutes(services));
  api.use('/films', filmRoutes(services));
  api.use('/copies', copyRoutes(services));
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
