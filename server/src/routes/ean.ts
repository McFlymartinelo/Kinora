import { eanSchema } from '@kinora/shared';
import { Router } from 'express';
import type { Services } from '../services/index.js';
import { parse } from '../validate.js';

export function eanRoutes({ eans }: Services): Router {
  const router = Router();
  router.get('/:ean', async (req, res) => {
    res.json(await eans.lookup(parse(eanSchema, req.params.ean)));
  });
  return router;
}
