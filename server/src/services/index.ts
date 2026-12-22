import path from 'node:path';
import type { Config } from '../config.js';
import type { Db } from '../db/index.js';
import { BnfCatalogue } from './bnf.js';
import { ApiCache } from './cache.js';
import { CopyService } from './copies.js';
import { EanService, UpcItemDb } from './ean.js';
import { FilmService } from './films.js';
import { ImageStore } from './images.js';
import { LoanService } from './loans.js';
import { ShelfService } from './shelves.js';
import { StatsService } from './stats.js';
import { TransferService } from './transfer.js';
import { WishlistService } from './wishlist.js';
import { type FetchFn, TmdbClient } from './tmdb.js';

export function createServices(
  db: Db,
  config: Pick<Config, 'DATA_DIR' | 'TMDB_TOKEN'>,
  fetchFn: FetchFn = fetch,
) {
  const cache = new ApiCache(db);
  const tmdb = new TmdbClient(db, cache, config.TMDB_TOKEN, fetchFn);
  const films = new FilmService(db, tmdb);
  const eans = new EanService(db, new BnfCatalogue(cache, fetchFn), new UpcItemDb(db, cache, fetchFn), tmdb);
  const shelves = new ShelfService(db);
  const loans = new LoanService(db);
  const wishlist = new WishlistService(db, films);
  const copies = new CopyService(db, films, eans, shelves, loans, wishlist);
  const images = new ImageStore(path.join(config.DATA_DIR, 'images'), fetchFn);
  const stats = new StatsService(db);
  const transfer = new TransferService(db, config.DATA_DIR, films, copies, shelves);
  return { loans, wishlist, stats, transfer, cache, tmdb, films, eans, shelves, copies, images };
}
export type Services = ReturnType<typeof createServices>;

/** Purge et rafraîchissement, au démarrage puis toutes les 6 heures. */
export function startMaintenance({ cache, films, images }: Services): () => void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      cache.purge();
      await images.purge();
      await films.refreshStale();
    } catch (err) {
      console.error('Maintenance en échec :', err);
    } finally {
      running = false;
    }
  };
  const first = setTimeout(run, 10_000);
  const timer = setInterval(run, 6 * 3_600_000);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
