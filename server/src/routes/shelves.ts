import { moveSchema, shelfInputSchema, shelfPositionSchema, shelfSortSchema } from '@kinora/shared';
import { Router } from 'express';
import type { Services } from '../services/index.js';
import { parse, parseId } from '../validate.js';

/** Chaque écriture renvoie toutes les étagères : le front n'a rien à recalculer. */
export function shelfRoutes({ shelves }: Services): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    res.json(shelves.all());
  });
  router.post('/', (req, res) => {
    const id = shelves.create(parse(shelfInputSchema, req.body));
    res.status(201).json({ ...shelves.all(), id });
  });
  router.post('/move', (req, res) => {
    shelves.move(parse(moveSchema, req.body));
    res.json(shelves.all());
  });
  router.post('/:id/position', (req, res) => {
    shelves.reorder(parseId(req.params.id), parse(shelfPositionSchema, req.body).index);
    res.json(shelves.all());
  });
  router.post('/:id/sort', (req, res) => {
    shelves.sort(parseId(req.params.id), parse(shelfSortSchema, req.body).addUnplaced);
    res.json(shelves.all());
  });
  router.put('/:id', (req, res) => {
    shelves.update(parseId(req.params.id), parse(shelfInputSchema, req.body));
    res.json(shelves.all());
  });
  router.delete('/:id', (req, res) => {
    shelves.remove(parseId(req.params.id));
    res.json(shelves.all());
  });
  return router;
}
