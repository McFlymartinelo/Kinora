import type { TmdbFilm, TmdbSearchResult } from '@kinora/shared';
import { z } from 'zod';
import type { Db } from '../db/index.js';
import { HttpError } from '../errors.js';
import { type ApiCache, DAY, RateLimiter } from './cache.js';

export type FetchFn = typeof fetch;

const nullableText = z.string().nullish().transform((v) => v?.trim() || null);
const releaseYear = z
  .string()
  .nullish()
  .transform((v) => (v && /^\d{4}/.test(v) ? Number(v.slice(0, 4)) : null));

const searchSchema = z.object({
  results: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      original_title: nullableText,
      release_date: releaseYear,
      overview: nullableText,
      poster_path: nullableText,
    }),
  ),
});

const person = { id: z.number(), name: z.string(), profile_path: nullableText };
const movieSchema = z.object({
  id: z.number(),
  title: z.string(),
  original_title: nullableText,
  release_date: releaseYear,
  overview: nullableText,
  runtime: z.number().nullish(),
  vote_average: z.number().nullish(),
  vote_count: z.number().nullish(),
  poster_path: nullableText,
  backdrop_path: nullableText,
  genres: z.array(z.object({ id: z.number(), name: z.string() })).default([]),
  credits: z
    .object({
      cast: z.array(z.object({ ...person, character: nullableText, order: z.number().nullish() })),
      crew: z.array(z.object({ ...person, job: z.string() })),
    })
    .default({ cast: [], crew: [] }),
  videos: z
    .object({
      results: z.array(
        z.object({
          key: z.string(),
          site: z.string(),
          type: z.string(),
          official: z.boolean().nullish(),
          iso_639_1: z.string().nullish(),
        }),
      ),
    })
    .default({ results: [] }),
  translations: z
    .object({
      translations: z.array(
        z.object({ iso_639_1: z.string(), data: z.object({ overview: nullableText }) }),
      ),
    })
    .default({ translations: [] }),
  release_dates: z
    .object({
      results: z.array(
        z.object({
          iso_3166_1: z.string(),
          release_dates: z.array(z.object({ certification: nullableText })),
        }),
      ),
    })
    .default({ results: [] }),
});
type Movie = z.infer<typeof movieSchema>;

const CAST_SIZE = 20;

export class TmdbClient {
  private readonly limiter: RateLimiter;

  constructor(
    private readonly db: Db,
    private readonly cache: ApiCache,
    private readonly token: string,
    private readonly fetchFn: FetchFn = fetch,
  ) {
    this.limiter = new RateLimiter(db, 'tmdb', [{ max: 40, seconds: 1 }]);
  }

  get configured(): boolean {
    return this.token !== '';
  }

  async search(q: string, year?: number): Promise<TmdbSearchResult[]> {
    const params = new URLSearchParams({ query: q, language: 'fr-FR', include_adult: 'false' });
    if (year) params.set('year', String(year));
    const { results } = await this.get(searchSchema, `/search/movie?${params}`, DAY);
    const known = this.db.prepare(
      // Un film retenu seulement pour son code-barres n'est pas dans la collection.
      'SELECT id FROM films f WHERE tmdb_id = ? AND EXISTS (SELECT 1 FROM copy_films cf WHERE cf.film_id = f.id)',
    ).pluck();
    return results.map((r) => ({
      tmdbId: r.id,
      title: r.title,
      originalTitle: r.original_title,
      year: r.release_date,
      overview: r.overview,
      posterPath: r.poster_path,
      filmId: (known.get(r.id) as number | undefined) ?? null,
    }));
  }

  async film(tmdbId: number, force = false): Promise<TmdbFilm> {
    const params = new URLSearchParams({
      language: 'fr-FR',
      append_to_response: 'credits,videos,translations,release_dates',
      include_video_language: 'fr,en',
    });
    return toFilm(await this.get(movieSchema, `/movie/${tmdbId}?${params}`, 30 * DAY, force));
  }

  private async get<T extends z.ZodType>(
    schema: T,
    path: string,
    ttl: number,
    force = false,
  ): Promise<z.output<T>> {
    // Seules les réponses au format attendu entrent dans le cache.
    const body = await this.cache.load({ provider: 'tmdb', key: path, ttl, force }, async () => {
      const raw = await this.request(path);
      if (!schema.safeParse(raw).success)
        throw new HttpError(502, 'tmdb_invalid', 'Réponse inattendue de TMDB');
      return raw;
    });
    return schema.parse(body);
  }

  private async request(path: string): Promise<unknown> {
    if (!this.configured)
      throw new HttpError(503, 'tmdb_not_configured', "TMDB_TOKEN n'est pas défini sur le serveur");
    this.limiter.take();
    let res: Response;
    try {
      res = await this.fetchFn(`https://api.themoviedb.org/3${path}`, {
        headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return await res.json();
    } catch (err) {
      console.error('TMDB injoignable :', err);
      throw new HttpError(502, 'tmdb_unavailable', 'TMDB est injoignable');
    }
    if (res.status === 404) throw new HttpError(404, 'tmdb_not_found', 'Film introuvable sur TMDB');
    if (res.status === 401) throw new HttpError(502, 'tmdb_auth', 'TMDB refuse le jeton configuré');
    if (res.status === 429)
      throw new HttpError(429, 'rate_limited', 'TMDB limite les requêtes, réessaie dans un instant', {
        'Retry-After': res.headers.get('retry-after') ?? '10',
      });
    throw new HttpError(502, 'tmdb_unavailable', `TMDB a répondu ${res.status}`);
  }
}

function toFilm(m: Movie): TmdbFilm {
  const translated = (lang: string) =>
    m.translations.translations.find((t) => t.iso_639_1 === lang && t.data.overview)?.data.overview;
  const toPerson = (p: { id: number; name: string; profile_path: string | null }) => ({
    tmdbId: p.id,
    name: p.name,
    profilePath: p.profile_path,
  });
  return {
    tmdbId: m.id,
    title: m.title,
    originalTitle: m.original_title,
    year: m.release_date,
    overview: m.overview ?? translated('fr') ?? translated('en') ?? null,
    runtimeMinutes: m.runtime || null,
    // Sans vote, TMDB renvoie 0 : ce n'est pas une note.
    rating: m.vote_count ? (m.vote_average ?? null) : null,
    certification:
      m.release_dates.results
        .find((r) => r.iso_3166_1 === 'FR')
        ?.release_dates.find((r) => r.certification)?.certification ?? null,
    posterPath: m.poster_path,
    backdropPath: m.backdrop_path,
    trailerYoutubeKey: pickTrailer(m.videos.results),
    genres: m.genres.map((g) => ({ tmdbId: g.id, name: g.name })),
    directors: m.credits.crew.filter((c) => c.job === 'Director').map(toPerson),
    cast: m.credits.cast
      .toSorted((a, b) => (a.order ?? 999) - (b.order ?? 999))
      .slice(0, CAST_SIZE)
      .map((c) => ({ ...toPerson(c), character: c.character ?? '' })),
  };
}

/** Bande-annonce plutôt que teaser, puis français, puis officielle. */
function pickTrailer(videos: Movie['videos']['results']): string | null {
  const score = (v: (typeof videos)[number]) =>
    (v.type === 'Trailer' ? 4 : 0) + (v.iso_639_1 === 'fr' ? 2 : 0) + (v.official ? 1 : 0);
  const candidates = videos.filter(
    (v) =>
      v.site === 'YouTube' && ['Trailer', 'Teaser'].includes(v.type) && /^[\w-]{6,20}$/.test(v.key),
  );
  return candidates.toSorted((a, b) => score(b) - score(a))[0]?.key ?? null;
}
