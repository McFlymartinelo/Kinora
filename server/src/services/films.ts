import { setTimeout as sleep } from 'node:timers/promises';
import type {
  Backup, FilmDetail, FilmPatch, FilmRef, FilmSummary, ManualFilm, Person, TmdbFilm,
} from '@kinora/shared';
import type { Db } from '../db/index.js';
import { HttpError } from '../errors.js';
import { sortTitle } from '../text.js';
import type { CopyService } from './copies.js';
import type { TmdbClient } from './tmdb.js';
import type { WishlistService } from './wishlist.js';

export const SUMMARY_COLUMNS = `f.id, f.tmdb_id AS tmdbId, f.title, f.release_year AS year,
  f.runtime_minutes AS runtimeMinutes, f.tmdb_rating AS rating, f.poster_path AS posterPath`;

/** Référence dont les données distantes sont déjà chargées. */
export type LoadedRef = { filmId: number } | { tmdb: TmdbFilm } | { manual: ManualFilm };

export class FilmService {
  private refreshing = false;

  constructor(
    private readonly db: Db,
    private readonly tmdb: TmdbClient,
  ) {}

  /** Étape réseau, à faire avant d'ouvrir une transaction. */
  loadRefs(refs: FilmRef[]): Promise<LoadedRef[]> {
    return Promise.all(
      refs.map(async (ref) => {
        if (!('tmdbId' in ref)) return ref;
        const filmId = this.idByTmdb(ref.tmdbId);
        return filmId ? { filmId } : { tmdb: await this.tmdb.film(ref.tmdbId) };
      }),
    );
  }

  /** Étape locale, à appeler dans une transaction. */
  save(ref: LoadedRef): number {
    if ('tmdb' in ref) return this.saveTmdb(ref.tmdb, this.idByTmdb(ref.tmdb.tmdbId));
    if ('manual' in ref) return this.createManual(ref.manual);
    this.assertExists(ref.filmId);
    return ref.filmId;
  }

  /** Film d'une sauvegarde : retrouvé s'il existait avant l'import (`newest`), sinon créé avec le peu que contient le fichier. */
  importOne(film: Backup['films'][number], newest: number): number {
    if (film.tmdbId)
      return (
        this.idByTmdb(film.tmdbId) ??
        Number(
          this.db
            .prepare('INSERT INTO films (tmdb_id, title, sort_title, release_year) VALUES (?, ?, ?, ?)')
            .run(film.tmdbId, film.title, sortTitle(film.title), film.year ?? null).lastInsertRowid,
        )
      );
    const known = this.db
      .prepare('SELECT id FROM films WHERE fold(title) = fold(?) AND release_year IS ? AND id <= ? ORDER BY tmdb_id IS NULL DESC LIMIT 1')
      .pluck()
      .get(film.title, film.year ?? null, newest) as number | undefined;
    return known ?? this.createManual(film);
  }

  detail(id: number, copies: CopyService, wishlist: WishlistService): FilmDetail {
    const film = this.db
      .prepare(
        `SELECT ${SUMMARY_COLUMNS}, f.original_title AS originalTitle, f.overview, f.certification,
           f.backdrop_path AS backdropPath, f.trailer_youtube_key AS trailerYoutubeKey,
           f.tmdb_refreshed_at AS refreshedAt
         FROM films f WHERE f.id = ?`,
      )
      .get(id) as Omit<FilmDetail, 'genres' | 'directors' | 'cast' | 'copies' | 'wishes' | 'sameDirector'> | undefined;
    if (!film) throw notFound();
    const credits = (role: 'director' | 'cast') =>
      this.db
        .prepare(
          `SELECT p.id, p.name, p.profile_path AS profilePath, c.character
           FROM film_credits c JOIN people p ON p.id = c.person_id
           WHERE c.film_id = ? AND c.role = ? ORDER BY c.position`,
        )
        .all(id, role) as (Person & { character: string })[];
    return {
      ...film,
      genres: this.db
        .prepare(
          `SELECT g.id, g.name FROM film_genres fg JOIN genres g ON g.id = fg.genre_id
           WHERE fg.film_id = ? ORDER BY g.name`,
        )
        .all(id) as FilmDetail['genres'],
      directors: credits('director').map(({ character: _, ...p }) => p),
      cast: credits('cast'),
      copies: copies.byFilm(id),
      wishes: wishlist.all(id),
      sameDirector: this.db
        .prepare(
          `SELECT ${SUMMARY_COLUMNS} FROM films f
           WHERE f.id <> @id
             AND EXISTS (SELECT 1 FROM copy_films cf WHERE cf.film_id = f.id)
             AND EXISTS (
               SELECT 1 FROM film_credits a JOIN film_credits b ON b.person_id = a.person_id
               WHERE a.film_id = f.id AND b.film_id = @id AND a.role = 'director' AND b.role = 'director')
           ORDER BY f.release_year, f.sort_title`,
        )
        .all({ id }) as FilmSummary[],
    };
  }

  /** Les films TMDB ne sont pas modifiables : le rafraîchissement écraserait la saisie. */
  patch(id: number, patch: FilmPatch): void {
    this.db.transaction(() => {
      const film = this.db
        .prepare(
          `SELECT tmdb_id AS tmdbId, title, original_title AS originalTitle, release_year AS year,
             overview, runtime_minutes AS runtimeMinutes FROM films WHERE id = ?`,
        )
        .get(id) as (ManualFilm & { tmdbId: number | null }) | undefined;
      if (!film) throw notFound();
      if (film.tmdbId !== null)
        throw new HttpError(409, 'tmdb_film', 'Cette fiche vient de TMDB et ne peut pas être modifiée');
      const next = { ...film, ...patch };
      this.db
        .prepare(
          `UPDATE films SET title = ?, original_title = ?, sort_title = ?, release_year = ?, overview = ?,
             runtime_minutes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`,
        )
        .run(next.title, next.originalTitle ?? null, sortTitle(next.title), next.year ?? null,
          next.overview ?? null, next.runtimeMinutes ?? null, id);
      if (patch.directors) this.setManualDirectors(id, patch.directors);
      if (patch.genres) this.setGenres(id, patch.genres.map((name) => ({ name })));
      this.removeUnused();
    })();
  }

  /** Recharge depuis TMDB. `tmdbId` permet de relier un film saisi à la main. */
  async refresh(id: number, tmdbId?: number): Promise<void> {
    const current = this.db.prepare('SELECT tmdb_id FROM films WHERE id = ?').pluck().get(id) as
      | number
      | null
      | undefined;
    if (current === undefined) throw notFound();
    const target = tmdbId ?? current;
    if (target === null) throw new HttpError(400, 'validation', 'tmdbId est requis pour un film manuel');
    const film = await this.tmdb.film(target, true);
    this.db.transaction(() => {
      this.assertExists(id);
      const owner = this.idByTmdb(film.tmdbId);
      if (owner && owner !== id && !this.absorb(owner, id))
        throw new HttpError(409, 'duplicate_film', 'Ce film TMDB existe déjà dans Kinora');
      this.saveTmdb(film, id);
      this.removeUnused();
    })();
  }

  /** Remplace un film gardé seulement pour son code-barres. Refuse s'il sert ailleurs. */
  private absorb(old: number, id: number): boolean {
    const used = this.db
      .prepare(
        `SELECT EXISTS (SELECT 1 FROM copy_films WHERE film_id = @old)
             OR EXISTS (SELECT 1 FROM wishlist WHERE film_id = @old)`,
      )
      .pluck()
      .get({ old });
    if (used) return false;
    this.db.prepare('UPDATE OR IGNORE ean_mapping_films SET film_id = ? WHERE film_id = ?').run(id, old);
    this.db.prepare('DELETE FROM films WHERE id = ?').run(old);
    return true;
  }

  /** Rafraîchit les fiches les plus anciennes ; s'arrête à la première panne. */
  async refreshStale(olderThanDays = 30, max = 50): Promise<number> {
    if (!this.tmdb.configured || this.refreshing) return 0;
    this.refreshing = true;
    try {
      return await this.refreshOldest(olderThanDays, max);
    } finally {
      this.refreshing = false;
    }
  }

  private async refreshOldest(olderThanDays: number, max: number): Promise<number> {
    const ids = this.db
      .prepare(
        `SELECT id FROM films WHERE tmdb_id IS NOT NULL
           AND (tmdb_refreshed_at IS NULL OR tmdb_refreshed_at < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', ?))
         ORDER BY tmdb_refreshed_at LIMIT ?`,
      )
      .pluck()
      .all(`-${olderThanDays} days`, max) as number[];
    let done = 0;
    for (const id of ids) {
      try {
        await this.refresh(id);
        done++;
        await sleep(200); // laisse de la place aux requêtes de l'utilisateur
      } catch (err) {
        if (err instanceof HttpError && err.status === 404) {
          console.warn(`Film ${id} : fiche absente de TMDB ou supprimée`);
          continue;
        }
        console.warn('Rafraîchissement TMDB interrompu :', (err as Error).message);
        break;
      }
    }
    return done;
  }

  /** Supprime les films, personnes et genres que plus rien n'utilise. */
  removeUnused(): void {
    this.db.exec(`
      DELETE FROM films WHERE NOT EXISTS (SELECT 1 FROM copy_films x WHERE x.film_id = films.id)
        AND NOT EXISTS (SELECT 1 FROM wishlist x WHERE x.film_id = films.id)
        AND NOT EXISTS (SELECT 1 FROM ean_mapping_films x WHERE x.film_id = films.id);
      DELETE FROM people WHERE NOT EXISTS (SELECT 1 FROM film_credits x WHERE x.person_id = people.id);
      DELETE FROM genres WHERE NOT EXISTS (SELECT 1 FROM film_genres x WHERE x.genre_id = genres.id);
    `);
  }

  private idByTmdb(tmdbId: number): number | undefined {
    return this.db.prepare('SELECT id FROM films WHERE tmdb_id = ?').pluck().get(tmdbId) as
      | number
      | undefined;
  }

  private assertExists(id: number): void {
    if (!this.db.prepare('SELECT 1 FROM films WHERE id = ?').get(id)) throw notFound();
  }

  private createManual(film: ManualFilm): number {
    const id = Number(
      this.db
        .prepare(
          `INSERT INTO films (title, original_title, sort_title, release_year, overview, runtime_minutes)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(film.title, film.originalTitle ?? null, sortTitle(film.title), film.year ?? null,
          film.overview ?? null, film.runtimeMinutes ?? null).lastInsertRowid,
    );
    this.setManualDirectors(id, film.directors ?? []);
    this.setGenres(id, (film.genres ?? []).map((name) => ({ name })));
    return id;
  }

  private saveTmdb(film: TmdbFilm, existing?: number): number {
    const values = {
      tmdbId: film.tmdbId,
      title: film.title,
      originalTitle: film.originalTitle,
      sortTitle: sortTitle(film.title),
      year: film.year,
      overview: film.overview,
      runtimeMinutes: film.runtimeMinutes,
      rating: film.rating,
      certification: film.certification,
      posterPath: film.posterPath,
      backdropPath: film.backdropPath,
      trailer: film.trailerYoutubeKey,
    };
    let id = existing;
    if (id) {
      this.db
        .prepare(
          `UPDATE films SET tmdb_id = @tmdbId, title = @title, original_title = @originalTitle,
             sort_title = @sortTitle, release_year = @year, overview = @overview,
             runtime_minutes = @runtimeMinutes, tmdb_rating = @rating, certification = @certification, poster_path = @posterPath,
             backdrop_path = @backdropPath, trailer_youtube_key = @trailer,
             tmdb_refreshed_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'),
             updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
           WHERE id = @id`,
        )
        .run({ ...values, id });
    } else {
      id = Number(
        this.db
          .prepare(
            `INSERT INTO films (tmdb_id, title, original_title, sort_title, release_year, overview,
               runtime_minutes, tmdb_rating, poster_path, backdrop_path, trailer_youtube_key, certification, tmdb_refreshed_at)
             VALUES (@tmdbId, @title, @originalTitle, @sortTitle, @year, @overview, @runtimeMinutes,
               @rating, @posterPath, @backdropPath, @trailer, @certification, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`,
          )
          .run(values).lastInsertRowid,
      );
    }
    this.db.prepare('DELETE FROM film_credits WHERE film_id = ?').run(id);
    film.directors.forEach((p, i) => this.addCredit(id, this.tmdbPersonId(p), 'director', '', i));
    film.cast.forEach((p, i) => this.addCredit(id, this.tmdbPersonId(p), 'cast', p.character, i));
    this.setGenres(id, film.genres);
    return id;
  }

  private addCredit(filmId: number, personId: number, role: string, character: string, position: number) {
    this.db
      .prepare(
        `INSERT INTO film_credits (film_id, person_id, role, character, position)
         VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
      )
      .run(filmId, personId, role, character, position);
  }

  private tmdbPersonId(p: { tmdbId: number; name: string; profilePath: string | null }): number {
    return this.db
      .prepare(
        `INSERT INTO people (tmdb_id, name, profile_path) VALUES (?, ?, ?)
         ON CONFLICT (tmdb_id) DO UPDATE SET name = excluded.name, profile_path = excluded.profile_path
         RETURNING id`,
      )
      .pluck()
      .get(p.tmdbId, p.name, p.profilePath) as number;
  }

  private setManualDirectors(filmId: number, names: string[]): void {
    this.db.prepare("DELETE FROM film_credits WHERE film_id = ? AND role = 'director'").run(filmId);
    names.forEach((name, i) => {
      // Rattache au réalisateur déjà connu, pour « autres films du même réalisateur ».
      const known = this.db
        .prepare(
          `SELECT p.id FROM people p WHERE fold(p.name) = fold(?)
           ORDER BY EXISTS (SELECT 1 FROM film_credits c WHERE c.person_id = p.id AND c.role = 'director') DESC, p.id
           LIMIT 1`,
        )
        .pluck()
        .get(name) as number | undefined;
      const personId =
        known ?? Number(this.db.prepare('INSERT INTO people (name) VALUES (?)').run(name).lastInsertRowid);
      this.addCredit(filmId, personId, 'director', '', i);
    });
  }

  private setGenres(filmId: number, genres: { tmdbId?: number; name: string }[]): void {
    this.db.prepare('DELETE FROM film_genres WHERE film_id = ?').run(filmId);
    for (const { tmdbId = null, name } of genres) {
      const known = this.db
        .prepare(
          'SELECT id FROM genres WHERE tmdb_id = @tmdbId OR fold(name) = fold(@name) ORDER BY tmdb_id IS @tmdbId DESC LIMIT 1',
        )
        .pluck()
        .get({ tmdbId, name }) as number | undefined;
      if (known && tmdbId)
        this.db.prepare('UPDATE genres SET tmdb_id = ? WHERE id = ? AND tmdb_id IS NULL').run(tmdbId, known);
      const genreId =
        known ??
        Number(this.db.prepare('INSERT INTO genres (tmdb_id, name) VALUES (?, ?)').run(tmdbId, name).lastInsertRowid);
      this.db
        .prepare('INSERT INTO film_genres (film_id, genre_id) VALUES (?, ?) ON CONFLICT DO NOTHING')
        .run(filmId, genreId);
    }
  }
}

const notFound = () => new HttpError(404, 'not_found', 'Film introuvable');
