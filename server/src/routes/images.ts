import { IMAGE_SIZES } from '@kinora/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { Services } from '../services/index.js';
import { parse } from '../validate.js';

const paramsSchema = z.object({
  size: z.enum(IMAGE_SIZES),
  // Interdit tout séparateur : ni sortie du dossier, ni autre adresse que TMDB.
  file: z.string().regex(/^[A-Za-z0-9_-]{1,100}\.(jpg|png)$/),
});

export function imageRoutes({ images }: Services): Router {
  const router = Router();
  router.get('/:size/:file', async (req, res) => {
    const { size, file } = parse(paramsSchema, req.params);
    const relative = await images.ensure(size, file);
    res.sendFile(relative, {
      root: images.dir,
      cacheControl: false,
      headers: { 'Cache-Control': 'private, max-age=2592000, immutable' },
    });
  });
  return router;
}
