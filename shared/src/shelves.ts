import { z } from 'zod';
import type { Format } from './core.js';

export const MAX_ROWS = 12;
export const MAX_CAPACITY = 100;

const whole = (max: number) => {
  const message = `Nombre attendu entre 1 et ${max}`;
  return z.number(message).int(message).min(1, message).max(max, message);
};
const name = (message: string) => z.string().trim().min(1, message).max(60);
export const shelfInputSchema = z.strictObject({
  room: name('Indique la pièce.'),
  name: name("Donne un nom à l'étagère."),
  rows: whole(MAX_ROWS),
  /** Nombre de boîtiers par rangée. */
  capacity: whole(MAX_CAPACITY),
});
export type ShelfInput = z.infer<typeof shelfInputSchema>;

const id = z.number().int().positive();
export const moveSchema = z.strictObject({
  copyId: id,
  /** null : retire le boîtier des étagères. */
  rowId: id.nullable(),
  /** Place dans la rangée, à partir de 0. */
  index: z.number().int().min(0),
});
export type Move = z.infer<typeof moveSchema>;
/** Place d'une étagère dans la pile, à partir de 0 (tout en haut). */
export const shelfPositionSchema = z.strictObject({ index: z.number().int().min(0) });
export const shelfSortSchema = z.strictObject({ addUnplaced: z.boolean() });

export interface ShelfCopy {
  id: number;
  filmId: number;
  title: string;
  /** Clé alphabétique, sans article ni accents. */
  sortKey: string;
  year: number | null;
  format: Format;
  isSteelbook: boolean;
  posterPath: string | null;
}
export interface ShelfRow {
  id: number;
  capacity: number;
  copies: ShelfCopy[];
}
export interface Shelf {
  id: number;
  room: string;
  name: string;
  /** « Salon », ou « Salon · Billy » si la pièce a plusieurs étagères. */
  label: string;
  rows: ShelfRow[];
}
export interface Shelves {
  shelves: Shelf[];
  unplaced: ShelfCopy[];
}

/** Emplacement d'un exemplaire ; rangée et position comptées à partir de 1. */
export interface Place {
  rowId: number;
  shelf: string;
  row: number;
  position: number;
}

/** Rangée où se trouve le voisin alphabétique précédent. */
export function suggestRow(shelves: Shelf[], sortKey: string): ShelfRow | undefined {
  const rows = shelves.flatMap((s) => s.rows);
  let before: { row: ShelfRow; key: string } | undefined;
  let first: { row: ShelfRow; key: string } | undefined;
  for (const row of rows)
    for (const { sortKey: key } of row.copies) {
      if (key <= sortKey && (!before || key >= before.key)) before = { row, key };
      if (!first || key < first.key) first = { row, key };
    }
  return (before ?? first)?.row ?? rows[0];
}
