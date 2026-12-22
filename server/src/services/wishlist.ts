import type { FilmSummary, Format, Wish, WishInput, WishPatch } from '@kinora/shared';
import type { Db } from '../db/index.js';
import { HttpError } from '../errors.js';
import { type FilmService, SUMMARY_COLUMNS } from './films.js';

export class WishlistService {
  constructor(
    private readonly db: Db,
    private readonly films: FilmService,
  ) {}

  all(filmId?: number): Wish[] {
    const rows = this.db
      .prepare(
        `SELECT w.id AS wishId, w.format, w.priority, w.notes, w.created_at AS createdAt,
           (SELECT json_group_array(DISTINCT c.format) FROM copy_films cf JOIN copies c ON c.id = cf.copy_id
            WHERE cf.film_id = w.film_id) AS owned, ${SUMMARY_COLUMNS}
         FROM wishlist w JOIN films f ON f.id = w.film_id ${filmId ? 'WHERE f.id = ?' : ''}
         ORDER BY w.priority, f.sort_title, w.id`,
      )
      .all(...(filmId ? [filmId] : [])) as (Omit<Wish, 'id' | 'film' | 'owned'> &
      FilmSummary & { wishId: number; owned: string })[];
    return rows.map(({ wishId, format, priority, notes, createdAt, owned, ...film }) => ({
      id: wishId, film, format, priority, notes, createdAt, owned: JSON.parse(owned) as Format[],
    }));
  }

  async create({ film, format, priority, notes }: WishInput): Promise<void> {
    const [ref] = await this.films.loadRefs([film]);
    this.db.transaction(() => {
      const filmId = this.films.save(ref!);
      this.assertFree(filmId, format);
      this.db
        .prepare('INSERT INTO wishlist (film_id, format, priority, notes) VALUES (?, ?, ?, ?)')
        .run(filmId, format, priority, notes ?? null);
    })();
  }

  update(id: number, { format, priority, notes }: WishPatch): void {
    const filmId = this.db.prepare('SELECT film_id FROM wishlist WHERE id = ?').pluck().get(id) as number | undefined;
    if (!filmId) throw notFound();
    this.assertFree(filmId, format, id);
    this.db.prepare('UPDATE wishlist SET format = ?, priority = ?, notes = ? WHERE id = ?').run(format, priority, notes ?? null, id);
  }

  remove(id: number): void {
    this.db.transaction(() => {
      if (this.db.prepare('DELETE FROM wishlist WHERE id = ?').run(id).changes === 0) throw notFound();
      this.films.removeUnused();
    })();
  }

  /** Une envie est comblée par un exemplaire du bon format, ou de n'importe lequel si elle n'en précise pas. */
  fulfil(copyId: number): void {
    this.db
      .prepare(
        `DELETE FROM wishlist WHERE film_id IN (SELECT film_id FROM copy_films WHERE copy_id = @copyId)
           AND (format IS NULL OR format = (SELECT format FROM copies WHERE id = @copyId))`,
      )
      .run({ copyId });
  }

  private assertFree(filmId: number, format: Format | null, except = 0): void {
    if (this.db.prepare('SELECT 1 FROM wishlist WHERE film_id = ? AND format IS ? AND id <> ?').get(filmId, format, except))
      throw new HttpError(409, 'duplicate_wish', 'Ce film est déjà dans tes envies, dans ce format');
  }
}
const notFound = () => new HttpError(404, 'not_found', 'Envie introuvable');
