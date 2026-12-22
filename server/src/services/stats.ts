import type { Stats } from '@kinora/shared';
import type { Db } from '../db/index.js';

export class StatsService {
  constructor(private readonly db: Db) {}

  all(): Stats {
    // Un film présent en deux exemplaires ne compte qu'une fois.
    const owned = 'EXISTS (SELECT 1 FROM copy_films cf WHERE cf.film_id = f.id)';
    const totals = this.db
      .prepare(
        `SELECT (SELECT count(*) FROM copies) AS copies,
           (SELECT count(*) FROM copies WHERE is_steelbook = 1) AS steelbooks,
           (SELECT count(*) FROM loans WHERE returned_on IS NULL) AS loaned,
           (SELECT count(*) FROM wishlist) AS wishes,
           count(*) AS films, coalesce(sum(runtime_minutes), 0) AS minutes, avg(tmdb_rating) AS averageRating
         FROM films f WHERE ${owned}`,
      )
      .get() as Omit<Stats, 'formats' | 'genres' | 'decades' | 'directors'>;
    const list = <T>(sql: string) => this.db.prepare(sql).all() as T[];
    return {
      ...totals,
      formats: list('SELECT format, count(*) AS count FROM copies GROUP BY format ORDER BY count DESC, format'),
      genres: list(
        `SELECT g.id, g.name AS label, count(*) AS count FROM genres g JOIN film_genres fg ON fg.genre_id = g.id
         JOIN films f ON f.id = fg.film_id WHERE ${owned} GROUP BY g.id ORDER BY count DESC, fold(g.name) LIMIT 8`,
      ),
      decades: list(
        `SELECT 'Années ' || (release_year / 10 * 10) AS label, count(*) AS count FROM films f
         WHERE release_year IS NOT NULL AND ${owned} GROUP BY release_year / 10 ORDER BY release_year / 10 DESC`,
      ),
      directors: list(
        `SELECT p.name AS label, count(*) AS count FROM people p JOIN film_credits fc ON fc.person_id = p.id AND fc.role = 'director'
         JOIN films f ON f.id = fc.film_id WHERE ${owned} GROUP BY p.id ORDER BY count DESC, fold(p.name) LIMIT 8`,
      ),
    };
  }
}
