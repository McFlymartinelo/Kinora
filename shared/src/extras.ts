import { z } from 'zod';
import { type CopyInput, copyInputSchema, filmRefSchema, type FilmSummary, type Format, FORMATS, manualFilmSchema } from './core.js';

const id = z.number().int().positive();
const text = (max: number) => z.string().trim().min(1).max(max);

// Prêts ---------------------------------------------------------------------------

/** Demain est toléré : le serveur est à l'heure UTC, pas forcément le téléphone. */
const day = z.iso.date('Date attendue').refine(
  (d) => Date.parse(d) <= Date.now() + 86_400_000,
  'La date est dans le futur',
);
export const loanInputSchema = z.strictObject({
  copyId: id,
  borrower: z.string().trim().min(1, 'Indique à qui tu prêtes ce film.').max(100),
  loanedOn: day,
  notes: text(1000).nullish(),
});
export type LoanInput = z.infer<typeof loanInputSchema>;
export const loanReturnSchema = z.strictObject({ returnedOn: day });

export interface OpenLoan {
  id: number;
  borrower: string;
  loanedOn: string;
}
export interface Loan extends OpenLoan {
  copyId: number;
  filmId: number;
  title: string;
  format: Format;
  isSteelbook: boolean;
  posterPath: string | null;
  returnedOn: string | null;
  notes: string | null;
}
export interface Loans {
  /** Les plus anciens d'abord. */
  open: Loan[];
  /** Les 100 derniers retours. */
  returned: Loan[];
  borrowers: string[];
}

// Envies --------------------------------------------------------------------------

const wishFields = {
  /** null : peu importe. */
  format: z.enum(FORMATS).nullable(),
  /** 1 : très envie ; 3 : un jour. */
  priority: z.number().int().min(1).max(3),
  notes: text(1000).nullish(),
};
export const wishInputSchema = z.strictObject({ film: filmRefSchema, ...wishFields });
export type WishInput = z.infer<typeof wishInputSchema>;
export const wishPatchSchema = z.strictObject(wishFields);
export type WishPatch = z.infer<typeof wishPatchSchema>;
export interface Wish {
  id: number;
  film: FilmSummary;
  format: Format | null;
  priority: number;
  notes: string | null;
  createdAt: string;
  /** Formats déjà dans la collection. */
  owned: Format[];
}

// Statistiques --------------------------------------------------------------------

export interface Count {
  label: string;
  count: number;
}
export interface Stats {
  copies: number;
  films: number;
  steelbooks: number;
  minutes: number;
  loaned: number;
  wishes: number;
  averageRating: number | null;
  formats: { format: Format; count: number }[];
  genres: (Count & { id: number })[];
  decades: Count[];
  directors: Count[];
}

// Sauvegarde ----------------------------------------------------------------------

const key = z.number().int().min(0);
const stamp = z.iso.datetime();
const copyFields = copyInputSchema.omit({ films: true, row: true });
/** Les fiches TMDB n'y sont que par référence : elles sont retéléchargées à l'import. */
export const backupSchema = z.object({
  app: z.literal('kinora', "Ce fichier n'est pas une sauvegarde Kinora"),
  version: z.literal(1, 'Version de sauvegarde inconnue'),
  exportedAt: stamp.optional(),
  films: z.array(manualFilmSchema.extend({ key, tmdbId: id.nullish() })).max(20_000),
  shelves: z
    .array(z.strictObject({ room: text(60), name: text(60), rows: z.array(z.number().int().min(1).max(100)).min(1).max(12) }))
    .max(500),
  copies: z
    .array(copyFields.extend({
      films: z.array(key).min(1).max(30),
      addedAt: stamp.optional(),
      place: z.strictObject({ shelf: key, row: key, position: key }).nullish(),
      loans: z
        .array(z.strictObject({
          borrower: text(100), loanedOn: z.iso.date(), returnedOn: z.iso.date().nullish(), notes: text(1000).nullish(),
        }))
        .default([]),
    }))
    .max(20_000),
  wishlist: z.array(z.strictObject({ film: key, ...wishFields, createdAt: stamp.optional() })).max(20_000),
  eans: z
    .array(z.strictObject({
      ean: z.string(), title: text(300).nullish(), format: z.enum(FORMATS).nullish(), isSteelbook: z.boolean(),
      edition: text(200).nullish(), films: z.array(key).min(1), validatedAt: stamp.optional(),
    }))
    .max(50_000),
});
export type Backup = z.infer<typeof backupSchema>;
export type BackupCopy = Backup['copies'][number];
export type CopyFields = Omit<CopyInput, 'films' | 'row'>;

export const importSchema = z.strictObject({
  /** Contenu du fichier, JSON ou CSV. */
  content: z.string().min(1, 'Le fichier est vide'),
  /** replace : efface tout avant ; réservé aux sauvegardes JSON. */
  mode: z.enum(['add', 'replace']),
  /** Vérifie et compte, sans rien enregistrer. */
  dryRun: z.boolean(),
});
export type ImportInput = z.infer<typeof importSchema>;
export interface ImportReport {
  kind: 'json' | 'csv';
  copies: number;
  /** Exemplaires déjà présents, ignorés. */
  skipped: number;
  films: number;
  shelves: number;
  loans: number;
  wishes: number;
}
