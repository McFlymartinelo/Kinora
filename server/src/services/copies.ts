import type {
  CollectionSummary, Copy, CopyFields, CopyInput, CopyList, CopyListQuery, CopyPatch, FilmSummary,
} from '@kinora/shared';
import type { Db } from '../db/index.js';
import { HttpError } from '../errors.js';
import { fold } from '../text.js';
import type { EanService } from './ean.js';
import type { LoanService } from './loans.js';
import { SUMMARY_COLUMNS, type FilmService, type LoadedRef } from './films.js';
import type { ShelfService } from './shelves.js';
import type { WishlistService } from './wishlist.js';

type CopyRow = Omit<Copy, 'films' | 'displayTitle' | 'isSteelbook' | 'audio' | 'subtitles' | 'place' | 'loan'> & {
  isSteelbook: 0 | 1;
};

const COLUMNS = {
  format: 'format',
  isSteelbook: 'is_steelbook',
  ean: 'ean',
  title: 'title',
  edition: 'edition',
  region: 'region',
  condition: 'condition',
  video: 'video',
  audioDetails: 'audio_details',
  contents: 'contents',
  extras: 'extras',
  notes: 'notes',
} as const satisfies Partial<Record<keyof CopyInput, string>>;

const SELECT = `SELECT c.id, c.title, c.format, c.is_steelbook AS isSteelbook, c.ean, c.edition, c.region,
  c.condition, c.video, c.audio_details AS audioDetails, c.contents, c.extras, c.notes, c.added_at AS addedAt, c.updated_at AS updatedAt FROM copies c`;

export class CopyService {
  constructor(
    private readonly db: Db,
    private readonly films: FilmService,
    private readonly eans: EanService,
    private readonly shelves: ShelfService,
    private readonly loans: LoanService,
    private readonly wishlist: WishlistService,
  ) {}

  async create(input: CopyInput): Promise<Copy> {
    const refs = await this.films.loadRefs(input.films);
    return this.db.transaction(() => {
      const id = Number(
        this.db.prepare('INSERT INTO copies (format) VALUES (?)').run(input.format).lastInsertRowid,
      );
      this.write(id, input, refs);
      this.wishlist.fulfil(id);
      return this.remembered(id);
    })();
  }

  async update(id: number, patch: CopyPatch): Promise<Copy> {
    this.get(id);
    const refs = patch.films && (await this.films.loadRefs(patch.films));
    return this.db.transaction(() => {
      this.get(id); // a pu être supprimé pendant l'appel réseau
      this.write(id, patch, refs);
      const copy = this.remembered(id);
      this.films.removeUnused();
      return copy;
    })();
  }

  remove(id: number): void {
    this.db.transaction(() => {
      const { place } = this.get(id);
      this.db.prepare('DELETE FROM copies WHERE id = ?').run(id);
      if (place) this.shelves.closeGaps(place.rowId);
      this.films.removeUnused();
    })();
  }

  /** Import d'une sauvegarde : ni réseau, ni rangement automatique, ni code-barres retenu (voir `learnEan`). À appeler dans une transaction. */
  importOne(fields: CopyFields, filmIds: number[], addedAt?: string): number {
    const id = Number(this.db.prepare('INSERT INTO copies (format) VALUES (?)').run(fields.format).lastInsertRowid);
    this.write(id, fields, filmIds.map((filmId) => ({ filmId })));
    if (addedAt) this.db.prepare('UPDATE copies SET added_at = ? WHERE id = ?').run(addedAt, id);
    return id;
  }

  /** Après un import : retient le code-barres d'un boîtier, sans toucher à un code déjà connu. */
  learnEan(id: number): void {
    const copy = this.get(id);
    if (copy.ean && !this.eans.isKnown(copy.ean)) this.eans.remember(copy);
  }

  /** Toute la collection, dans l'ordre d'ajout. */
  everything(): Copy[] {
    return this.hydrate(this.db.prepare(`${SELECT} ORDER BY c.added_at, c.id`).all() as CopyRow[]);
  }

  get(id: number): Copy {
    const row = this.db.prepare(`${SELECT} WHERE c.id = ?`).get(id) as CopyRow | undefined;
    if (!row) throw notFound();
    return this.hydrate([row])[0]!;
  }

  private remembered(id: number): Copy {
    const copy = this.get(id);
    this.eans.remember(copy);
    return copy;
  }

  byFilm(filmId: number): Copy[] {
    return this.hydrate(
      this.db
        .prepare(
          `${SELECT} JOIN copy_films cf ON cf.copy_id = c.id WHERE cf.film_id = ? ORDER BY c.added_at, c.id`,
        )
        .all(filmId) as CopyRow[],
    );
  }

  list(query: CopyListQuery): CopyList {
    const where: string[] = [];
    const params: (string | number)[] = [];
    // Chaque mot doit être trouvé, dans l'exemplaire ou dans l'un de ses films.
    for (const word of fold(query.q ?? '').split(' ').filter(Boolean)) {
      where.push(`(instr(fold(coalesce(c.title, '') || ' ' || coalesce(c.edition, '') || ' ' || coalesce(c.ean, '')), ?)
        OR EXISTS (SELECT 1 FROM copy_films cf JOIN films f ON f.id = cf.film_id WHERE cf.copy_id = c.id
          AND instr(fold(f.title || ' ' || coalesce(f.original_title, '')), ?))
        OR EXISTS (SELECT 1 FROM copy_films cf JOIN film_credits fc ON fc.film_id = cf.film_id
          JOIN people p ON p.id = fc.person_id WHERE cf.copy_id = c.id AND instr(fold(p.name), ?)))`);
      params.push(word, word, word);
    }
    if (query.format) {
      where.push(`c.format IN (${query.format.map(() => '?').join(', ')})`);
      params.push(...query.format);
    }
    if (query.steelbook !== undefined) {
      where.push('c.is_steelbook = ?');
      params.push(Number(query.steelbook));
    }
    if (query.genre) {
      where.push(`EXISTS (SELECT 1 FROM copy_films cf JOIN film_genres fg ON fg.film_id = cf.film_id
        WHERE cf.copy_id = c.id AND fg.genre_id = ?)`);
      params.push(query.genre);
    }
    const sorts: Record<CopyListQuery['sort'], string> = {
      title: `coalesce(sort_title(c.title), f1.sort_title)`,
      added: 'c.added_at',
      year: 'f1.release_year',
      rating: 'f1.tmdb_rating',
    };
    const from = `LEFT JOIN films f1 ON f1.id =
        (SELECT film_id FROM copy_films WHERE copy_id = c.id ORDER BY position LIMIT 1)
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`;
    const dir = query.order === 'desc' ? 'DESC' : 'ASC';
    const rows = this.db
      .prepare(
        `${SELECT} ${from}
         ORDER BY ${sorts[query.sort]} ${dir} NULLS LAST, ${sorts.title}, c.id ${dir} LIMIT ? OFFSET ?`,
      )
      .all(...params, query.limit, query.offset) as CopyRow[];
    const total = this.db
      .prepare(`SELECT count(*) FROM copies c ${from}`)
      .pluck()
      .get(...params) as number;
    return { items: this.hydrate(rows), total };
  }

  summary(): CollectionSummary {
    const counts = this.db
      .prepare("SELECT count(*) AS total, count(*) FILTER (WHERE format = 'uhd4k') AS uhd4k, (SELECT count(*) FROM loans WHERE returned_on IS NULL) AS loaned FROM copies")
      .get() as { total: number; uhd4k: number; loaned: number };
    const genres = this.db
      .prepare(
        `SELECT g.id, g.name, count(DISTINCT cf.copy_id) AS count
         FROM genres g JOIN film_genres fg ON fg.genre_id = g.id JOIN copy_films cf ON cf.film_id = fg.film_id
         GROUP BY g.id ORDER BY fold(g.name)`,
      )
      .all() as CollectionSummary['genres'];
    return { ...counts, genres };
  }

  private write(id: number, input: CopyPatch, refs?: LoadedRef[]): void {
    const sets = ["updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')"];
    const values: (string | number | null)[] = [];
    for (const [key, column] of Object.entries(COLUMNS)) {
      const value = input[key as keyof typeof COLUMNS];
      if (value === undefined) continue;
      sets.push(`${column} = ?`);
      values.push(typeof value === 'boolean' ? Number(value) : value);
    }
    this.db.prepare(`UPDATE copies SET ${sets.join(', ')} WHERE id = ?`).run(...values, id);

    for (const [kind, list] of [['audio', input.audio], ['subtitle', input.subtitles]] as const) {
      if (!list) continue;
      this.db.prepare('DELETE FROM copy_languages WHERE copy_id = ? AND kind = ?').run(id, kind);
      const insert = this.db.prepare('INSERT INTO copy_languages (copy_id, kind, language) VALUES (?, ?, ?)');
      for (const language of list) insert.run(id, kind, language);
    }
    if (refs) {
      const filmIds = new Set(refs.map((ref) => this.films.save(ref)));
      this.db.prepare('DELETE FROM copy_films WHERE copy_id = ?').run(id);
      const insert = this.db.prepare('INSERT INTO copy_films (copy_id, film_id, position) VALUES (?, ?, ?)');
      [...filmIds].forEach((filmId, i) => insert.run(id, filmId, i));
    }
    if (input.row !== undefined) this.shelves.place(id, input.row);
  }

  private hydrate(rows: CopyRow[]): Copy[] {
    if (rows.length === 0) return [];
    const ids = JSON.stringify(rows.map((r) => r.id));
    const films = Map.groupBy(
      this.db
        .prepare(
          `SELECT cf.copy_id AS copyId, ${SUMMARY_COLUMNS} FROM copy_films cf JOIN films f ON f.id = cf.film_id
           WHERE cf.copy_id IN (SELECT value FROM json_each(?)) ORDER BY cf.position`,
        )
        .all(ids) as (FilmSummary & { copyId: number })[],
      (f) => f.copyId,
    );
    const languages = Map.groupBy(
      this.db
        .prepare(
          `SELECT copy_id AS copyId, kind, language FROM copy_languages
           WHERE copy_id IN (SELECT value FROM json_each(?)) ORDER BY language`,
        )
        .all(ids) as { copyId: number; kind: string; language: string }[],
      (l) => l.copyId,
    );
    const places = this.shelves.places(ids);
    const loans = this.loans.openFor(ids);
    return rows.map((row) => {
      const copyFilms = (films.get(row.id) ?? []).map(({ copyId: _, ...f }) => f);
      const spoken = (kind: string) =>
        (languages.get(row.id) ?? []).filter((l) => l.kind === kind).map((l) => l.language);
      return {
        ...row,
        isSteelbook: row.isSteelbook === 1,
        films: copyFilms,
        displayTitle: row.title ?? copyFilms[0]?.title ?? 'Sans titre',
        audio: spoken('audio'),
        subtitles: spoken('subtitle'),
        place: places.get(row.id) ?? null,
        loan: loans.get(row.id) ?? null,
      };
    });
  }
}

const notFound = () => new HttpError(404, 'not_found', 'Exemplaire introuvable');
