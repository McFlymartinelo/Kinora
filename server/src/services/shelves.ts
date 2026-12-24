import {
  type Backup, type Move, type Place, type Shelf, type ShelfCopy, type ShelfInput, type Shelves, suggestRow,
} from '@kinora/shared';
import type { Db } from '../db/index.js';
import { HttpError } from '../errors.js';

const SORT_KEY = "coalesce(sort_title(c.title), f.sort_title, '')";
const FIRST_FILM = `LEFT JOIN films f ON f.id =
  (SELECT film_id FROM copy_films WHERE copy_id = c.id ORDER BY position LIMIT 1)`;
/** La pièce suffit à désigner sa seule étagère. */
const LABEL = `CASE WHEN (SELECT count(*) FROM shelves o WHERE o.room_id = r.id) > 1
  THEN r.name || ' · ' || s.name ELSE r.name END`;

/** Dans chaque rangée, les positions se suivent toujours à partir de 0. */
export class ShelfService {
  constructor(private readonly db: Db) {}

  all(): Shelves {
    const rows = this.db
      .prepare(
        `SELECT s.id, r.name AS room, s.name, ${LABEL} AS label, sr.id AS rowId, sr.capacity
         FROM shelves s JOIN rooms r ON r.id = s.room_id JOIN shelf_rows sr ON sr.shelf_id = s.id
         ORDER BY s.position, r.id, s.id, sr.position`,
      )
      .all() as (Omit<Shelf, 'rows'> & { rowId: number; capacity: number })[];
    const copies = (
      this.db
        .prepare(
          `SELECT c.id, c.row_id AS rowId, f.id AS filmId, coalesce(c.title, f.title, 'Sans titre') AS title,
             ${SORT_KEY} AS sortKey, f.release_year AS year, c.format, c.is_steelbook AS isSteelbook,
             f.poster_path AS posterPath
           FROM copies c ${FIRST_FILM}
           ORDER BY c.row_id, CASE WHEN c.row_id IS NOT NULL THEN c.position END, sortKey, year, c.id`,
        )
        .all() as (Omit<ShelfCopy, 'isSteelbook'> & { rowId: number | null; isSteelbook: 0 | 1 })[]
    ).map((c) => ({ ...c, isSteelbook: c.isSteelbook === 1 }));
    const byRow = Map.groupBy(copies, (c) => c.rowId);
    const inRow = (id: number | null): ShelfCopy[] => (byRow.get(id) ?? []).map(({ rowId: _, ...c }) => c);
    const shelves = new Map<number, Shelf>();
    for (const { rowId, capacity, ...shelf } of rows) {
      if (!shelves.has(shelf.id)) shelves.set(shelf.id, { ...shelf, rows: [] });
      shelves.get(shelf.id)!.rows.push({ id: rowId, capacity, copies: inRow(rowId) });
    }
    return { shelves: [...shelves.values()], unplaced: inRow(null) };
  }

  /** Emplacements d'un lot d'exemplaires, donné en JSON. */
  places(copyIds: string): Map<number, Place> {
    const found = this.db
      .prepare(
        `SELECT c.id AS copyId, sr.id AS rowId, ${LABEL} AS shelf, sr.position + 1 AS row, c.position + 1 AS position
         FROM copies c JOIN shelf_rows sr ON sr.id = c.row_id JOIN shelves s ON s.id = sr.shelf_id
         JOIN rooms r ON r.id = s.room_id WHERE c.id IN (SELECT value FROM json_each(?))`,
      )
      .all(copyIds) as (Place & { copyId: number })[];
    return new Map(found.map(({ copyId, ...place }) => [copyId, place]));
  }

  create(input: ShelfInput): number {
    return this.db.transaction(() => {
      const roomId = this.room(input.room);
      this.assertFree(roomId, input.name);
      const id = Number(
        // Tant que rien n'a été réordonné (tout à 0), les étagères restent groupées par pièce. Ensuite, la nouvelle va en bas.
        this.db.prepare(`INSERT INTO shelves (room_id, name, position)
          SELECT ?, ?, coalesce(max(position) + (max(position) > 0), 0) FROM shelves`).run(roomId, input.name).lastInsertRowid,
      );
      this.setRows(id, input);
      return id;
    })();
  }

  /** Étagère d'une sauvegarde : retrouvée par son nom, sinon créée. Suit l'ordre de la sauvegarde. Renvoie ses rangées. */
  importOne({ room, name, rows }: Backup['shelves'][number]): number[] {
    const roomId = this.room(room);
    const known = this.db.prepare('SELECT id FROM shelves WHERE room_id = ? AND fold(name) = fold(?)').pluck().get(roomId, name);
    const id = known ?? this.db.prepare(`INSERT INTO shelves (room_id, name, position)
      SELECT ?, ?, coalesce(max(position) + 1, 0) FROM shelves`).run(roomId, name).lastInsertRowid;
    const insert = this.db.prepare('INSERT INTO shelf_rows (shelf_id, position, capacity) VALUES (?, ?, ?)');
    const count = this.db.prepare('SELECT count(*) FROM shelf_rows WHERE shelf_id = ?').pluck().get(id) as number;
    for (let i = count; i < rows.length; i++) insert.run(id, i, rows[i]);
    return this.db.prepare('SELECT id FROM shelf_rows WHERE shelf_id = ? ORDER BY position').pluck().all(id) as number[];
  }

  /** Une rangée supprimée rend ses boîtiers à la pile « à ranger ». */
  update(id: number, input: ShelfInput): void {
    this.db.transaction(() => {
      this.assertExists('shelves', id);
      const roomId = this.room(input.room);
      this.assertFree(roomId, input.name, id);
      this.db.prepare('UPDATE shelves SET room_id = ?, name = ? WHERE id = ?').run(roomId, input.name, id);
      this.setRows(id, input);
      this.removeEmptyRooms();
    })();
  }

  remove(id: number): void {
    this.db.transaction(() => {
      this.assertExists('shelves', id);
      this.db.prepare('DELETE FROM shelves WHERE id = ?').run(id);
      this.removeEmptyRooms();
    })();
  }

  /** Change la place d'une étagère dans la pile ; 0 = tout en haut. */
  reorder(id: number, index: number): void {
    this.db.transaction(() => {
      this.assertExists('shelves', id);
      const ids = this.all().shelves.map((s) => s.id).filter((other) => other !== id);
      ids.splice(index, 0, id);
      const set = this.db.prepare('UPDATE shelves SET position = ? WHERE id = ?');
      ids.forEach((shelfId, i) => set.run(i, shelfId));
    })();
  }

  move({ copyId, rowId, index }: Move): void {
    this.db.transaction(() => {
      const from = this.db.prepare('SELECT row_id FROM copies WHERE id = ?').pluck().get(copyId) as
        | number | null | undefined;
      if (from === undefined) throw new HttpError(404, 'not_found', 'Exemplaire introuvable');
      if (rowId !== null) this.assertExists('shelf_rows', rowId);
      this.db.prepare('UPDATE copies SET row_id = NULL WHERE id = ?').run(copyId);
      if (rowId !== null) {
        const ids = this.idsIn(rowId);
        ids.splice(index, 0, copyId);
        this.fill(rowId, ids);
      }
      if (from !== null && from !== rowId) this.closeGaps(from);
    })();
  }

  /** Range un exemplaire à sa place alphabétique. À appeler dans une transaction. */
  place(copyId: number, row: number | 'auto' | null): void {
    const { shelves, unplaced } = this.all();
    const rows = shelves.flatMap((s) => s.rows);
    const copy = [...unplaced, ...rows.flatMap((r) => r.copies)].find((c) => c.id === copyId)!;
    const rowId = row === 'auto' ? (suggestRow(shelves, copy.sortKey)?.id ?? null) : row;
    const others = rows.find((r) => r.id === rowId)?.copies.filter((c) => c.id !== copyId) ?? [];
    const next = others.findIndex((c) => c.sortKey > copy.sortKey);
    this.move({ copyId, rowId, index: next === -1 ? others.length : next });
  }

  /** Trie de A à Z et répartit selon la taille des rangées, pour laisser du jeu partout. */
  sort(id: number, addUnplaced: boolean): void {
    this.db.transaction(() => {
      this.assertExists('shelves', id);
      const { shelves, unplaced } = this.all();
      const { rows } = shelves.find((s) => s.id === id)!;
      const placed = rows.flatMap((r) => r.copies);
      const capacity = rows.reduce((sum, r) => sum + r.capacity, 0);
      const added = addUnplaced ? unplaced.slice(0, Math.max(0, capacity - placed.length)) : [];
      const sorted = [...placed, ...added].sort(
        (a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : (a.year ?? 0) - (b.year ?? 0) || a.id - b.id),
      );
      let start = 0;
      let before = 0;
      for (const row of rows) {
        before += row.capacity;
        const end = Math.round((sorted.length * before) / capacity);
        this.fill(row.id, sorted.slice(start, end).map((c) => c.id));
        start = end;
      }
    })();
  }

  closeGaps(rowId: number): void {
    this.fill(rowId, this.idsIn(rowId));
  }

  private idsIn(rowId: number): number[] {
    return this.db.prepare('SELECT id FROM copies WHERE row_id = ? ORDER BY position, id').pluck().all(rowId) as number[];
  }

  private fill(rowId: number, copyIds: number[]): void {
    const set = this.db.prepare('UPDATE copies SET row_id = ?, position = ? WHERE id = ?');
    copyIds.forEach((id, i) => set.run(rowId, i, id));
  }

  private setRows(shelfId: number, { rows, capacity }: ShelfInput): void {
    this.db.prepare('DELETE FROM shelf_rows WHERE shelf_id = ? AND position >= ?').run(shelfId, rows);
    this.db.prepare('UPDATE shelf_rows SET capacity = ? WHERE shelf_id = ?').run(capacity, shelfId);
    const count = this.db.prepare('SELECT count(*) FROM shelf_rows WHERE shelf_id = ?').pluck().get(shelfId) as number;
    const insert = this.db.prepare('INSERT INTO shelf_rows (shelf_id, position, capacity) VALUES (?, ?, ?)');
    for (let i = count; i < rows; i++) insert.run(shelfId, i, capacity);
  }

  /** « salon » et « Salon » sont la même pièce. */
  private room(name: string): number {
    const known = this.db.prepare('SELECT id FROM rooms WHERE fold(name) = fold(?)').pluck().get(name);
    return (known as number | undefined)
      ?? Number(this.db.prepare('INSERT INTO rooms (name) VALUES (?)').run(name).lastInsertRowid);
  }

  private removeEmptyRooms(): void {
    this.db.exec('DELETE FROM rooms WHERE NOT EXISTS (SELECT 1 FROM shelves s WHERE s.room_id = rooms.id)');
  }

  private assertFree(roomId: number, name: string, except = 0): void {
    if (this.db.prepare('SELECT 1 FROM shelves WHERE room_id = ? AND fold(name) = fold(?) AND id <> ?').get(roomId, name, except))
      throw new HttpError(409, 'duplicate_shelf', 'Cette pièce a déjà une étagère de ce nom');
  }

  private assertExists(table: 'shelves' | 'shelf_rows', id: number): void {
    if (!this.db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(id))
      throw new HttpError(404, 'not_found', table === 'shelves' ? 'Étagère introuvable' : 'Rangée introuvable');
  }
}
