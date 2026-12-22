import { importSchema, loanInputSchema, loanReturnSchema, wishInputSchema, wishPatchSchema } from '@kinora/shared';
import express, { Router } from 'express';
import type { Services } from '../services/index.js';
import { parse, parseId } from '../validate.js';

/** Prêts, envies, statistiques. */
export function extraRoutes({ loans, wishlist, stats }: Services): Router {
  const router = Router();
  router.get('/loans', (_req, res) => {
    res.json(loans.all());
  });
  router.post('/loans', (req, res) => {
    loans.create(parse(loanInputSchema, req.body));
    res.status(201).json(loans.all());
  });
  router.post('/loans/:id/return', (req, res) => {
    loans.giveBack(parseId(req.params.id), parse(loanReturnSchema, req.body).returnedOn);
    res.json(loans.all());
  });

  router.get('/wishlist', (_req, res) => {
    res.json(wishlist.all());
  });
  router.post('/wishlist', async (req, res) => {
    await wishlist.create(parse(wishInputSchema, req.body));
    res.status(201).json(wishlist.all());
  });
  router.put('/wishlist/:id', (req, res) => {
    wishlist.update(parseId(req.params.id), parse(wishPatchSchema, req.body));
    res.json(wishlist.all());
  });
  router.delete('/wishlist/:id', (req, res) => {
    wishlist.remove(parseId(req.params.id));
    res.json(wishlist.all());
  });

  router.get('/stats', (_req, res) => {
    res.json(stats.all());
  });
  return router;
}

/** À monter avant la limite générale de taille : une sauvegarde peut peser plusieurs mégaoctets. */
export function transferRoutes({ transfer, films }: Services): Router {
  const router = Router();
  const name = (extension: string) => `kinora-${new Date().toISOString().slice(0, 10)}.${extension}`;
  router.get('/export/json', (_req, res) => {
    res.attachment(name('json')).send(JSON.stringify(transfer.export(), null, 1));
  });
  router.get('/export/csv', (_req, res) => {
    res.attachment(name('csv')).send(transfer.exportCsv());
  });
  router.post('/import', express.json({ limit: '40mb' }), async (req, res) => {
    const input = parse(importSchema, req.body);
    const report = await transfer.import(input);
    res.json(report);
    // Les fiches importées n'ont que leur titre : TMDB les complète en arrière-plan.
    if (!input.dryRun) films.refreshStale(30, 5000).catch((err) => console.error('Complément TMDB en échec :', err));
  });
  return router;
}
