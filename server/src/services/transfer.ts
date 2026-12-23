import fs from 'node:fs/promises';
import path from 'node:path';
import {
  type Backup, type BackupCopy, backupSchema, CONDITIONS, type Condition, fieldIssues, type Format, type ImportInput, type ImportReport,
  type ManualFilm,
} from '@kinora/shared';
import { type CsvRow, readCsv, writeCsv } from '../csv.js';
import type { Db } from '../db/index.js';
import { HttpError } from '../errors.js';
import { fold } from '../text.js';
import type { CopyService } from './copies.js';
import type { FilmService } from './films.js';
import type { ShelfService } from './shelves.js';

const FORMAT_NAMES: Record<Format, string> = { dvd: 'DVD', bluray: 'Blu-ray', uhd4k: '4K UHD' };
const CONDITION_NAMES: Record<Condition, string> = { new: 'Neuf', very_good: 'Très bon', good: 'Bon', fair: 'Correct', poor: 'Abîmé' };
const KEPT_BACKUPS = 3;
const COPY_FIELDS = ['title', 'edition', 'ean', 'region', 'video', 'audioDetails', 'contents', 'extras', 'notes'] as const;

/** Annule la transaction d'un essai à blanc. */
class Rollback extends Error {}

export class TransferService {
  constructor(
    private readonly db: Db,
    private readonly dir: string,
    private readonly films: FilmService,
    private readonly copies: CopyService,
    private readonly shelves: ShelfService,
  ) {}

  export(): Backup {
    const all = <T>(sql: string) => this.db.prepare(sql).all() as T[];
    const names = (sql: string) => {
      const map = Map.groupBy(all<{ id: number; name: string }>(sql), (r) => r.id);
      return (id: number) => (map.get(id) ?? []).map((r) => r.name);
    };
    const directors = names(`SELECT fc.film_id AS id, p.name FROM film_credits fc JOIN people p ON p.id = fc.person_id
      WHERE fc.role = 'director' ORDER BY fc.position`);
    const genres = names('SELECT fg.film_id AS id, g.name FROM film_genres fg JOIN genres g ON g.id = fg.genre_id ORDER BY g.name');
    const { shelves } = this.shelves.all();
    const places = new Map(shelves.flatMap((s, shelf) =>
      s.rows.flatMap((r, row) => r.copies.map((c, position) => [c.id, { shelf, row, position }] as const))));
    const loans = Map.groupBy(
      all<{ copyId: number } & BackupCopy['loans'][number]>(
        'SELECT copy_id AS copyId, borrower, loaned_on AS loanedOn, returned_on AS returnedOn, notes FROM loans ORDER BY loaned_on, id'),
      (l) => l.copyId,
    );
    return {
      app: 'kinora',
      version: 1,
      exportedAt: new Date().toISOString(),
      films: all<ManualFilm & { key: number; tmdbId: number | null }>(
        `SELECT id AS key, tmdb_id AS tmdbId, title, original_title AS originalTitle, release_year AS year, overview,
           runtime_minutes AS runtimeMinutes FROM films ORDER BY id`,
      ).map(({ originalTitle, overview, runtimeMinutes, ...f }) =>
        f.tmdbId ? f : { ...f, originalTitle, overview, runtimeMinutes, directors: directors(f.key), genres: genres(f.key) }),
      shelves: shelves.map((s) => ({ room: s.room, name: s.name, rows: s.rows.map((r) => r.capacity) })),
      copies: this.copies.everything().map((c) => ({
        ...Object.fromEntries(COPY_FIELDS.map((k) => [k, c[k]])),
        format: c.format, isSteelbook: c.isSteelbook, condition: c.condition, audio: c.audio, subtitles: c.subtitles,
        films: c.films.map((f) => f.id),
        addedAt: c.addedAt,
        place: places.get(c.id) ?? null,
        loans: (loans.get(c.id) ?? []).map(({ copyId: _, ...l }) => l),
      })),
      wishlist: all('SELECT film_id AS film, format, priority, notes, created_at AS createdAt FROM wishlist ORDER BY id'),
      eans: all<{ films: string; isSteelbook: number } & Omit<Backup['eans'][number], 'films' | 'isSteelbook'>>(
        `SELECT ean, title, format, is_steelbook AS isSteelbook, edition, validated_at AS validatedAt,
           (SELECT json_group_array(film_id) FROM (SELECT film_id FROM ean_mapping_films WHERE ean = m.ean ORDER BY position)) AS films
         FROM ean_mappings m WHERE EXISTS (SELECT 1 FROM ean_mapping_films x WHERE x.ean = m.ean) ORDER BY ean`,
      ).map((e) => ({ ...e, isSteelbook: e.isSteelbook === 1, films: JSON.parse(e.films) as number[] })),
    };
  }

  /** Une ligne par boîtier. Dans un coffret, les films sont séparés par « | ». */
  exportCsv(): string {
    const directors = this.db.prepare(
      `SELECT p.name FROM film_credits fc JOIN people p ON p.id = fc.person_id WHERE fc.film_id = ? AND fc.role = 'director' ORDER BY fc.position`,
    ).pluck();
    const rows = this.copies.everything().map((c) => {
      const each = (get: (f: (typeof c.films)[number]) => string | number | null) => c.films.map((f) => get(f) ?? '').join(' | ');
      return [
        each((f) => f.title), each((f) => f.year), each((f) => (directors.all(f.id) as string[]).join(', ')), each((f) => f.tmdbId),
        c.title, FORMAT_NAMES[c.format], c.isSteelbook ? 'oui' : 'non', c.edition, c.ean, c.region,
        c.condition && CONDITION_NAMES[c.condition], c.audio.join(', '), c.subtitles.join(', '), c.video, c.audioDetails, c.contents,
        c.extras, c.notes, c.place && `${c.place.shelf} · Rangée ${c.place.row} · Position ${c.place.position}`,
        c.loan?.borrower, c.loan?.loanedOn, c.addedAt,
      ];
    });
    return writeCsv([COLUMNS.map((c) => c.header), ...rows]);
  }

  async import({ content, mode, dryRun }: ImportInput): Promise<ImportReport> {
    const json = /^\s*[[{]/.test(content.replace(/^\uFEFF/, ''));
    if (!json && mode === 'replace') throw invalid(['Seule une sauvegarde JSON peut remplacer la collection']);
    const backup = json ? parseBackup(content) : parseCsv(content);
    if (mode === 'replace' && !dryRun) await this.keepCopyOfDatabase();
    let report: ImportReport | undefined;
    try {
      this.db.transaction(() => {
        report = { kind: json ? 'json' : 'csv', ...this.write(backup, mode === 'replace') };
        if (dryRun) throw new Rollback();
      })();
    } catch (err) {
      if (!(err instanceof Rollback)) throw err;
    }
    return report!;
  }

  private write(data: Backup, replace: boolean): Omit<ImportReport, 'kind'> {
    const { db } = this;
    if (replace)
      db.exec(`DELETE FROM copies; DELETE FROM wishlist; DELETE FROM ean_mappings; DELETE FROM shelves; DELETE FROM rooms; DELETE FROM films;`);
    const count = (table: string) => db.prepare(`SELECT count(*) FROM ${table}`).pluck().get() as number;
    const before = { films: count('films'), shelves: count('shelves'), wishlist: count('wishlist') };
    const newestFilm = db.prepare('SELECT coalesce(max(id), 0) FROM films').pluck().get() as number;
    const films = new Map(data.films.map((f) => [f.key, this.films.importOne(f, newestFilm)]));
    const rowIds = data.shelves.map((s) => this.shelves.importOne(s));
    // Seuls comptent les boîtiers présents avant l'import : le fichier peut contenir deux exemplaires identiques.
    const newest = db.prepare('SELECT coalesce(max(id), 0) FROM copies').pluck().get();
    const twin = db.prepare(
      `SELECT 1 FROM copies c JOIN copy_films cf ON cf.copy_id = c.id AND cf.position = 0
       WHERE c.id <= ? AND c.added_at = ? AND c.format = ? AND cf.film_id = ?`,
    );
    const addLoan = db.prepare('INSERT INTO loans (copy_id, borrower, loaned_on, returned_on, notes) VALUES (?, ?, ?, ?, ?)');
    const touched = new Set<number>();
    const added: number[] = [];
    let loans = 0;
    // Les nouveaux venus se placent après les boîtiers déjà rangés, dans leur ordre d'origine.
    const setPlace = db.prepare('UPDATE copies SET row_id = ?, position = ? WHERE id = ?');
    for (const { films: keys, addedAt, place, loans: history, ...fields } of data.copies) {
      const filmIds = [...new Set(keys.map((k) => films.get(k)!))];
      if (addedAt && twin.get(newest, tidyStamp(addedAt), fields.format, filmIds[0])) continue;
      const id = this.copies.importOne(fields, filmIds, addedAt && tidyStamp(addedAt));
      added.push(id);
      for (const l of history) addLoan.run(id, l.borrower, l.loanedOn, l.returnedOn ?? null, l.notes ?? null);
      loans += history.length;
      const rowId = place && rowIds[place.shelf]?.[place.row];
      if (rowId) {
        setPlace.run(rowId, 1_000_000 + place.position, id);
        touched.add(rowId);
      }
    }
    for (const rowId of touched) this.shelves.closeGaps(rowId);
    const addWish = db.prepare(
      `INSERT INTO wishlist (film_id, format, priority, notes, created_at)
       VALUES (?, ?, ?, ?, coalesce(?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))) ON CONFLICT DO NOTHING`,
    );
    for (const w of data.wishlist) addWish.run(films.get(w.film), w.format, w.priority, w.notes ?? null, w.createdAt ? tidyStamp(w.createdAt) : null);
    const addEan = db.prepare(
      `INSERT INTO ean_mappings (ean, title, format, is_steelbook, edition, validated_at)
       VALUES (?, ?, ?, ?, ?, coalesce(?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')))
       ON CONFLICT (ean) DO UPDATE SET title = excluded.title, format = excluded.format, is_steelbook = excluded.is_steelbook,
         edition = excluded.edition, validated_at = excluded.validated_at WHERE excluded.validated_at > validated_at`,
    );
    const clearEan = db.prepare('DELETE FROM ean_mapping_films WHERE ean = ?');
    const addEanFilm = db.prepare('INSERT OR IGNORE INTO ean_mapping_films (ean, film_id, position) VALUES (?, ?, ?)');
    for (const e of data.eans) {
      const done = addEan.run(e.ean, e.title ?? null, e.format ?? null, Number(e.isSteelbook), e.edition ?? null,
        e.validatedAt ? tidyStamp(e.validatedAt) : null);
      if (done.changes === 0) continue; // ce que l'on sait déjà est plus récent
      clearEan.run(e.ean);
      e.films.forEach((k, i) => addEanFilm.run(e.ean, films.get(k), i));
    }
    // En dernier : un boîtier ne doit pas remplacer un code corrigé depuis, dans la sauvegarde ou dans la base.
    for (const id of added) this.copies.learnEan(id);
    this.films.removeUnused();
    return {
      copies: added.length, skipped: data.copies.length - added.length, loans,
      films: Math.max(0, count('films') - before.films),
      shelves: count('shelves') - before.shelves,
      wishes: count('wishlist') - before.wishlist,
    };
  }

  /** Filet de sécurité avant un remplacement complet. */
  private async keepCopyOfDatabase(): Promise<void> {
    const dir = path.join(this.dir, 'sauvegardes');
    await fs.mkdir(dir, { recursive: true });
    await this.db.backup(path.join(dir, `avant-import-${new Date().toISOString().replace(/[:.]/g, '-')}.db`));
    const old = (await fs.readdir(dir)).filter((f) => /^avant-import-.*\.db$/.test(f)).sort().slice(0, -KEPT_BACKUPS);
    for (const file of old) await fs.rm(path.join(dir, file), { force: true });
  }
}

/** Même écriture que la base : à la seconde, en UTC. */
const tidyStamp = (iso: string) => `${new Date(iso).toISOString().slice(0, 19)}Z`;

const SHOWN_ERRORS = 5;
function invalid(problems: string[]): HttpError {
  const more = problems.length - SHOWN_ERRORS;
  return new HttpError(400, 'invalid_file',
    problems.slice(0, SHOWN_ERRORS).join('\n') + (more > 0 ? `\n… et ${more} autre${more > 1 ? 's' : ''} erreur${more > 1 ? 's' : ''}` : ''));
}

function parseBackup(content: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch {
    throw invalid(['Le fichier JSON est incomplet ou abîmé']);
  }
  const result = backupSchema.safeParse(raw);
  if (!result.success)
    throw invalid(fieldIssues(result.error.issues).map((i) => (i.path[0] === 'app' ? i.message : `${i.path.join('.')} : ${i.message}`)));
  const { data } = result;
  const keys = new Set(data.films.map((f) => f.key));
  const problems: string[] = [];
  if (keys.size !== data.films.length) problems.push('films : une clé est utilisée deux fois');
  const check = (where: string, used: number[]) => {
    if (used.some((k) => !keys.has(k))) problems.push(`${where} : film absent du fichier`);
  };
  data.copies.forEach((c, i) => {
    check(`copies.${i}`, c.films);
    if (c.loans.filter((l) => !l.returnedOn).length > 1) problems.push(`copies.${i} : deux prêts en cours`);
    if (c.loans.some((l) => l.returnedOn && l.returnedOn < l.loanedOn)) problems.push(`copies.${i} : retour avant le prêt`);
  });
  data.wishlist.forEach((w, i) => check(`wishlist.${i}`, [w.film]));
  data.eans.forEach((e, i) => {
    check(`eans.${i}`, e.films);
    if (!/^(\d{8}|\d{12,13})$/.test(e.ean)) problems.push(`eans.${i} : code invalide`);
  });
  if (problems.length) throw invalid(problems);
  return data;
}

type Column = { header: string; names: string[]; field?: string };
const column = (header: string, field?: string, ...names: string[]): Column => ({ header, field, names: [header, ...names].map(fold) });
/** Ordre de l'export. À l'import, seul « Titre » est obligatoire ; d'autres noms courants sont acceptés. */
const COLUMNS: Column[] = [
  column('Titre', 'titles', 'title', 'film', 'nom', 'name'),
  column('Année', 'years', 'year', 'annee de sortie'),
  column('Réalisation', 'directors', 'realisateur', 'director'),
  column('TMDB', 'tmdb', 'tmdb id', 'tmdbid'),
  column('Titre du coffret', 'title', 'coffret'),
  column('Format', 'format', 'support', 'type'),
  column('Steelbook', 'steelbook'),
  column('Édition', 'edition', 'version'),
  column('Code-barres', 'ean', 'ean', 'upc', 'barcode', 'code barre', 'code barres'),
  column('Zone', 'region', 'region'),
  column('État', 'condition', 'condition'),
  column('Langues', 'audio', 'audio'),
  column('Sous-titres', 'subtitles', 'subtitles'),
  column('Image', 'video'),
  column('Formats audio', 'audioDetails'),
  column('Contenu', 'contents'),
  column('Bonus', 'extras'),
  column('Notes', 'notes', 'commentaire', 'commentaires'),
  column('Rangement'),
  column('Prêté à', 'borrower'),
  column('Prêté le', 'loanedOn'),
  column('Ajouté le', 'addedAt', 'date added'),
];

function parseCsv(content: string): Backup {
  const [header, ...rows] = readCsv(content);
  const fields = (header?.cells ?? []).map((name) => COLUMNS.find((c) => c.names.includes(fold(name)))?.field);
  if (!fields.includes('titles')) throw invalid(['Aucune colonne « Titre » sur la première ligne du fichier']);
  const problems: string[] = [];
  const films = new Map<string, Backup['films'][number]>();
  const copies = rows.flatMap((row): unknown[] => {
    try {
      return [csvCopy(row, fields, films)];
    } catch (err) {
      problems.push(`Ligne ${row.line} : ${(err as Error).message}`);
      return [];
    }
  });
  const result = backupSchema.safeParse({ app: 'kinora', version: 1, films: [...films.values()], shelves: [], copies, wishlist: [], eans: [] });
  if (problems.length) throw invalid(problems);
  if (!result.success)
    throw invalid(fieldIssues(result.error.issues).map(({ path: [list, index, field], message }) =>
      list === 'copies'
        ? `Ligne ${rows[Number(index)]!.line}, ${COLUMNS.find((c) => c.field === field)?.header ?? String(field)} : ${message}`
        : `${[...films.values()][Number(index)]?.title || 'Film sans titre'}, ${String(field)} : ${message}`));
  return result.data;
}

function csvCopy({ cells }: CsvRow, fields: (string | undefined)[], films: Map<string, Backup['films'][number]>) {
  const get = (field: string) => {
    const i = fields.indexOf(field);
    return (i === -1 ? '' : (cells[i] ?? '')).trim();
  };
  const split = (field: string, by: string | RegExp) => get(field).split(by).map((s) => s.trim());
  const titles = split('titles', '|');
  if (titles.some((t) => !t)) throw new Error('titre manquant');
  const [years, directors, tmdb] = [split('years', '|'), split('directors', '|'), split('tmdb', '|')];
  const keys = titles.map((title, i) => {
    const number = (value: string | undefined, what: string) => {
      if (!value) return null;
      if (!/^\d+$/.test(value)) throw new Error(`${what} « ${value} » illisible`);
      return Number(value);
    };
    const tmdbId = number(tmdb[i], 'identifiant TMDB');
    const year = number(years[i], 'année');
    const id = tmdbId ? `tmdb ${tmdbId}` : `${fold(title)} ${year}`;
    if (!films.has(id))
      films.set(id, {
        key: films.size, tmdbId, title, year,
        ...(!tmdbId && { directors: (directors[i] ?? '').split(',').map((s) => s.trim()).filter(Boolean) }),
      });
    return films.get(id)!.key;
  });
  const kind = fold(get('format'));
  const format: Format | undefined = !kind || /blu|^bd/.test(kind) && !/4k|uhd|ultra/.test(kind) ? 'bluray'
    : /4k|uhd|ultra/.test(kind) ? 'uhd4k' : /dvd/.test(kind) ? 'dvd' : undefined;
  if (!format) throw new Error(`format « ${get('format')} » inconnu (DVD, Blu-ray ou 4K UHD)`);
  const state = fold(get('condition'));
  const condition = state ? CONDITIONS.find((c) => fold(CONDITION_NAMES[c]) === state || c === state) : null;
  if (condition === undefined) throw new Error(`état « ${get('condition')} » inconnu (${Object.values(CONDITION_NAMES).join(', ')})`);
  const codes = (field: string) => split(field, ',').filter(Boolean);
  const added = get('addedAt');
  if (added && Number.isNaN(Date.parse(added))) throw new Error(`date « ${added} » illisible`);
  const loanedOn = get('loanedOn') || new Date().toISOString().slice(0, 10);
  return {
    films: keys, format, condition,
    isSteelbook: /^(oui|yes|true|vrai|1|x)$/.test(fold(get('steelbook'))) || /steelbook/.test(kind),
    ...Object.fromEntries(COPY_FIELDS.map((k) => [k, get(k) || null])),
    ean: get('ean').replace(/[\s-]/g, '') || null,
    audio: codes('audio'), subtitles: codes('subtitles'),
    addedAt: added ? new Date(added).toISOString() : undefined,
    loans: get('borrower') ? [{ borrower: get('borrower'), loanedOn }] : [],
  };
}
