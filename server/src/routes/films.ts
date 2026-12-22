import { filmPatchSchema, filmRefreshSchema } from '@kinora/shared';
import { Router } from 'express';
import type { Services } from '../services/index.js';
import { parse, parseId } from '../validate.js';

export function filmRoutes({ films, copies, wishlist }: Services): Router {
  const router = Router();
  router.get('/:id', (req, res) => {
    res.json(films.detail(parseId(req.params.id), copies, wishlist));
  });
  router.patch('/:id', (req, res) => {
    const id = parseId(req.params.id);
    films.patch(id, parse(filmPatchSchema, req.body));
    res.json(films.detail(id, copies, wishlist));
  });
  router.post('/:id/refresh', async (req, res) => {
    const id = parseId(req.params.id);
    await films.refresh(id, parse(filmRefreshSchema, req.body ?? {}).tmdbId);
    res.json(films.detail(id, copies, wishlist));
  });
  return router;
}
