import { copyInputSchema, copyListQuerySchema, copyPatchSchema } from '@kinora/shared';
import { Router } from 'express';
import type { Services } from '../services/index.js';
import { parse, parseId } from '../validate.js';

export function copyRoutes({ copies }: Services): Router {
  const router = Router();
  router.get('/', (req, res) => {
    res.json(copies.list(parse(copyListQuerySchema, req.query)));
  });
  router.get('/summary', (_req, res) => {
    res.json(copies.summary());
  });
  router.post('/', async (req, res) => {
    res.status(201).json(await copies.create(parse(copyInputSchema, req.body)));
  });
  router.get('/:id', (req, res) => {
    res.json(copies.get(parseId(req.params.id)));
  });
  router.patch('/:id', async (req, res) => {
    res.json(await copies.update(parseId(req.params.id), parse(copyPatchSchema, req.body)));
  });
  router.delete('/:id', (req, res) => {
    copies.remove(parseId(req.params.id));
    res.status(204).end();
  });
  return router;
}
