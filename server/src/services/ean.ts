import type { Copy, EanLookup, FilmSummary, Format, TmdbSearchResult } from '@kinora/shared';
import { z } from 'zod';
import type { Db } from '../db/index.js';
import { HttpError } from '../errors.js';
import { fold } from '../text.js';
import type { BnfCatalogue } from './bnf.js';
import { type ApiCache, DAY, RateLimiter } from './cache.js';
import { SUMMARY_COLUMNS } from './films.js';
import type { FetchFn, TmdbClient } from './tmdb.js';

const responseSchema = z.object({ items: z.array(z.object({ title: z.string() })) });

/** Offre gratuite de UPCitemdb, sans clé : 100 recherches par jour et par adresse IP. */
export class UpcItemDb {
  private readonly limiter: RateLimiter;

  constructor(
    db: Db,
    private readonly cache: ApiCache,
    private readonly fetchFn: FetchFn = fetch,
  ) {
    this.limiter = new RateLimiter(db, 'upcitemdb', [
      { max: 6, seconds: 60 },
      { max: 100, seconds: DAY },
    ]);
  }

  /** Nom commercial du produit, ou null si le code est inconnu. */
  async title(ean: string): Promise<string | null> {
    const key = { provider: 'upcitemdb', key: ean };
    const read = (body: unknown) => responseSchema.parse(body).items[0]?.title.trim() || null;
    const title = read(await this.cache.load({ ...key, ttl: 90 * DAY }, () => this.request(ean)));
    // Un produit inconnu peut être ajouté à leur base : on redemande après une semaine.
    if (title === null) this.cache.shorten(key, 7 * DAY);
    return title;
  }

  private async request(ean: string): Promise<unknown> {
    this.limiter.take();
    const upc = ean.length === 13 && ean.startsWith('0') ? ean.slice(1) : ean;
    let res: Response;
    let body: unknown;
    try {
      res = await this.fetchFn(`https://api.upcitemdb.com/prod/trial/lookup?upc=${upc}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8_000),
      });
      body = await res.json();
    } catch (err) {
      console.error('UPCitemdb injoignable :', err);
      throw new HttpError(502, 'ean_unavailable', 'La base de codes-barres est injoignable');
    }
    if (res.status === 404) return { items: [] };
    if (res.status === 429)
      throw new HttpError(429, 'rate_limited', 'Le quota de la base de codes-barres est atteint');
    if (!res.ok || !responseSchema.safeParse(body).success) {
      console.error(`UPCitemdb a répondu ${res.status}`);
      throw new HttpError(502, 'ean_unavailable', 'Réponse inattendue de la base de codes-barres');
    }
    return body;
  }
}

export class EanService {
  constructor(
    private readonly db: Db,
    private readonly bnf: BnfCatalogue,
    private readonly products: UpcItemDb,
    private readonly tmdb: TmdbClient,
  ) {}

  async lookup(ean: string): Promise<EanLookup> {
    const known = this.known(ean);
    if (known) return known;
    const base = { ean, films: [], title: null, edition: null, owned: 0 };
    let productTitle: string | null;
    try {
      productTitle = await this.productTitle(ean);
    } catch (err) {
      // Une panne ou un quota atteint n'empêche pas d'ajouter le disque à la main.
      if (!(err instanceof HttpError)) throw err;
      return { ...base, ...NOTHING, status: err.status === 429 ? 'quota' : 'unavailable' };
    }
    if (!productTitle) return { ...base, ...NOTHING, status: 'unknown' };
    const parsed = parseProductTitle(productTitle);
    return {
      ...base,
      status: 'suggested',
      productTitle,
      format: parsed.format,
      isSteelbook: parsed.isSteelbook,
      ...(await this.match(parsed.query, parsed.year)),
    };
  }

  /** La BnF d'abord : UPCitemdb connaît mal les éditions françaises, et son quota est faible. */
  private async productTitle(ean: string): Promise<string | null> {
    let failure: unknown;
    try {
      const title = await this.bnf.title(ean);
      if (title) return title;
    } catch (err) {
      if (!(err instanceof HttpError)) throw err;
      failure = err;
    }
    const title = await this.products.title(ean);
    // Sans réponse de la BnF, on ne peut pas dire que le code est inconnu.
    if (!title && failure) throw failure;
    return title;
  }

  /** Retient ce que l'utilisateur a validé. À appeler dans la transaction de l'exemplaire. */
  remember(copy: Copy): void {
    if (!copy.ean) return;
    this.db
      .prepare(
        `INSERT INTO ean_mappings (ean, title, format, is_steelbook, edition) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (ean) DO UPDATE SET title = excluded.title, format = excluded.format,
           is_steelbook = excluded.is_steelbook, edition = excluded.edition,
           validated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')`,
      )
      .run(copy.ean, copy.title, copy.format, Number(copy.isSteelbook), copy.edition);
    this.db.prepare('DELETE FROM ean_mapping_films WHERE ean = ?').run(copy.ean);
    const insert = this.db.prepare('INSERT INTO ean_mapping_films (ean, film_id, position) VALUES (?, ?, ?)');
    copy.films.forEach((film, i) => insert.run(copy.ean, film.id, i));
  }

  isKnown(ean: string): boolean {
    return this.db.prepare('SELECT 1 FROM ean_mapping_films WHERE ean = ?').get(ean) !== undefined;
  }

  private known(ean: string): EanLookup | null {
    const films = this.db
      .prepare(
        `SELECT ${SUMMARY_COLUMNS} FROM ean_mapping_films m JOIN films f ON f.id = m.film_id
         WHERE m.ean = ? ORDER BY m.position`,
      )
      .all(ean) as FilmSummary[];
    if (films.length === 0) return null;
    const mapping = this.db
      .prepare('SELECT title, format, is_steelbook AS isSteelbook, edition FROM ean_mappings WHERE ean = ?')
      .get(ean) as { title: string | null; format: Format | null; isSteelbook: 0 | 1; edition: string | null };
    const owned = this.db.prepare('SELECT count(*) FROM copies WHERE ean = ?').pluck().get(ean) as number;
    return {
      ...NOTHING, ...mapping, ean, status: 'known', isSteelbook: mapping.isSteelbook === 1, films, owned,
    };
  }

  /**
   * Un film n'est proposé d'office que si un seul porte exactement ce titre. Si le titre complet
   * ne donne rien (« Avengers : end game »), on cherche le titre principal.
   */
  private async match(full: string, year: number | null): Promise<{ query: string; match: TmdbSearchResult | null }> {
    const wanted = lettersOf(full);
    try {
      for (const query of new Set([full, full.split(' : ')[0]!])) {
        const results = await this.tmdb.search(query, year ?? undefined);
        if (results.length === 0) continue;
        const exact = results.filter((r) => [r.title, r.originalTitle].some((t) => t && lettersOf(t) === wanted));
        return { query, match: exact.length === 1 ? exact[0]! : null };
      }
    } catch (err) {
      if (!(err instanceof HttpError)) throw err; // la page de recherche affichera l'erreur
    }
    return { query: full, match: null };
  }
}

/** Les catalogues ne ponctuent pas les titres de la même façon. */
const lettersOf = (title: string) => fold(title).replace(/[^\p{L}\p{N}]+/gu, '');

const NOTHING = { productTitle: null, query: '', format: null, isSteelbook: false, match: null };

const FORMAT_WORDS = /\b(?:4k\s*)?ultra\s*hd\b|\b4k\b|\buhd\b|\bblu[\s-]?ray\b|\bdvd\b|\b3d\b/gi;
const PACKAGING =
  /\b(?:steel\s?book|combo|digital(?:\s+(?:copy|hd))?|import|coffret|bo[iî]tier\s+\S+|region\s+\S+|zone\s+\S+|widescreen|full\s?screen|\d+\s*(?:discs?|disques?))(?![\p{L}])/giu;
const EDITION =
  /(?:[-–,:]\s*)?(?:(?:[ée]dition|version)\s+(?:collector|limit[ée]e|sp[ée]ciale|simple|ultime|prestige|longue|remasteris[ée]e|\d+).*|(?:limited|special|collector'?s?|ultimate|deluxe|anniversary)\s+edition.*)$/iu;

/** « Nuit Blanche (2019) [4K Ultra HD + Blu-ray] » → titre à chercher, année, format. */
export function parseProductTitle(raw: string) {
  const format: Format | null = /\b4k\b|\buhd\b|ultra\s*hd/i.test(raw)
    ? 'uhd4k'
    : /\bblu[\s-]?ray\b/i.test(raw)
      ? 'bluray'
      : /\bdvd\b/i.test(raw)
        ? 'dvd'
        : null;
  const year = /[([]((?:19|20)\d{2})[)\]]/.exec(raw)?.[1];
  const tidy = (s: string) =>
    s.replace(/\s+/g, ' ').replace(/(?:\s*[-–+/|,:&]\s*)+$/, '').replace(/^(?:\s*[-–+/|,:&]\s*)+/, '').trim();
  const query = tidy(
    tidy(raw.replace(/\[[^\]]*\]|\([^)]*\)/g, ' '))
      .replace(EDITION, ' ')
      .replace(FORMAT_WORDS, ' ')
      .replace(PACKAGING, ' '),
  );
  return {
    query: (query || raw).slice(0, 200),
    year: year ? Number(year) : null,
    format,
    isSteelbook: /steel\s?book/i.test(raw),
  };
}
