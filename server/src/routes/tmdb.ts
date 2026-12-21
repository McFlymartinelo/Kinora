import { tmdbSearchQuerySchema } from '@kinora/shared';
import { Router } from 'express';
import type { Services } from '../services/index.js';
import { parse, parseId } from '../validate.js';

export function tmdbRoutes({ tmdb }: Services): Router {
  const router = Router();
  router.get('/search', async (req, res) => {
    const { q, year } = parse(tmdbSearchQuerySchema, req.query);
    res.json({ results: await tmdb.search(q, year) });
  });
  router.get('/movies/:id', async (req, res) => {
    res.json(await tmdb.film(parseId(req.params.id)));
  });
  return router;
}
