import type { OpenLoan, Wish } from './extras.js';
import type { Place } from './shelves.js';
import { z } from 'zod';

export const FORMATS = ['dvd', 'bluray', 'uhd4k'] as const;
export const formatSchema = z.enum(FORMATS);
export type Format = z.infer<typeof formatSchema>;

export const CONDITIONS = ['new', 'very_good', 'good', 'fair', 'poor'] as const;
export const conditionSchema = z.enum(CONDITIONS);
export type Condition = z.infer<typeof conditionSchema>;

export const healthSchema = z.object({
  status: z.literal('ok'),
  schemaVersion: z.number().int(),
});
export type Health = z.infer<typeof healthSchema>;

/** `account` : connexion par mot de passe, gérée par Kinora. */
export const meSchema = z.object({ email: z.string().nullable(), account: z.boolean().optional() });
export const loginSchema = z.object({ email: z.string().min(1).max(200), password: z.string().min(1).max(200) });
export type LoginInput = z.infer<typeof loginSchema>;
export type Me = z.infer<typeof meSchema>;

/** Toutes les erreurs de l'API ont cette forme. */
export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;


// Codes-barres ------------------------------------------------------------------

/** Vérifie la longueur et la clé de contrôle d'un EAN-8, UPC-A ou EAN-13. */
export function isValidEan(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return false;
  const digits = [...code].map(Number).reverse();
  const sum = digits.reduce((acc, d, i) => acc + d * (i % 2 === 1 ? 3 : 1), 0);
  return sum % 10 === 0;
}

/** Un UPC-A est un EAN-13 commençant par 0 : on garde toujours la forme à 13 chiffres. */
export const eanSchema = z
  .string()
  .refine(isValidEan, 'Code-barres invalide')
  .transform((code) => (code.length === 12 ? `0${code}` : code));

// Films -------------------------------------------------------------------------

const text = (max: number) => z.string().trim().min(1).max(max);
const id = z.number().int().positive();
const between = (min: number, max: number, message: string) =>
  z.number(message).int(message).min(min, message).max(max, message);
const year = between(1880, 2100, 'Année attendue entre 1880 et 2100');

export const manualFilmSchema = z.strictObject({
  title: text(300),
  originalTitle: text(300).nullish(),
  year: year.nullish(),
  overview: text(5000).nullish(),
  runtimeMinutes: between(1, 2000, 'Durée attendue entre 1 et 2000 minutes').nullish(),
  directors: z.array(text(200)).max(10).optional(),
  genres: z.array(text(60)).max(10).optional(),
});
export type ManualFilm = z.infer<typeof manualFilmSchema>;

export const filmPatchSchema = manualFilmSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Aucune modification');
export type FilmPatch = z.infer<typeof filmPatchSchema>;

/** Film déjà en base, film TMDB à importer, ou film saisi à la main. */
export const filmRefSchema = z.union([
  z.strictObject({ filmId: id }),
  z.strictObject({ tmdbId: id }),
  z.strictObject({ manual: manualFilmSchema }),
]);
export type FilmRef = z.infer<typeof filmRefSchema>;

export const filmRefreshSchema = z.strictObject({ tmdbId: id.optional() });

export const tmdbSearchQuerySchema = z.object({
  q: text(200),
  year: z.coerce.number().pipe(year).optional(),
});

export interface TmdbSearchResult {
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  year: number | null;
  overview: string | null;
  posterPath: string | null;
  /** Renseigné si le film est déjà connu de Kinora. */
  filmId: number | null;
}

export interface TmdbFilm {
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  year: number | null;
  overview: string | null;
  runtimeMinutes: number | null;
  rating: number | null;
  certification: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  trailerYoutubeKey: string | null;
  genres: { tmdbId: number; name: string }[];
  directors: TmdbPerson[];
  cast: (TmdbPerson & { character: string })[];
}
export interface TmdbPerson {
  tmdbId: number;
  name: string;
  profilePath: string | null;
}

export interface FilmSummary {
  id: number;
  tmdbId: number | null;
  title: string;
  year: number | null;
  runtimeMinutes: number | null;
  rating: number | null;
  posterPath: string | null;
}
export interface Person {
  id: number;
  name: string;
  profilePath: string | null;
}
export interface FilmDetail extends FilmSummary {
  originalTitle: string | null;
  overview: string | null;
  /** Âge conseillé en France, tel que fourni par TMDB : « 12 », « TP »… */
  certification: string | null;
  backdropPath: string | null;
  trailerYoutubeKey: string | null;
  refreshedAt: string | null;
  genres: { id: number; name: string }[];
  directors: Person[];
  cast: (Person & { character: string })[];
  copies: Copy[];
  wishes: Wish[];
  /** Autres films du ou des mêmes réalisateurs présents dans la collection. */
  sameDirector: FilmSummary[];
}

// Exemplaires --------------------------------------------------------------------

const languages = z
  .array(z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, 'Code de langue attendu, par exemple fr ou fr-CA'))
  .max(50)
  .transform((l) => [...new Set(l)]);

// Pas de .default() ici : ils s'appliqueraient aussi aux modifications partielles.
export const copyInputSchema = z.strictObject({
  films: z.array(filmRefSchema).min(1).max(30),
  format: formatSchema,
  isSteelbook: z.boolean().optional(),
  ean: eanSchema.nullish(),
  title: text(300).nullish(),
  edition: text(200).nullish(),
  region: text(50).nullish(),
  condition: conditionSchema.nullish(),
  video: text(300).nullish(),
  audioDetails: text(300).nullish(),
  contents: text(300).nullish(),
  extras: text(5000).nullish(),
  notes: text(5000).nullish(),
  audio: languages.optional(),
  subtitles: languages.optional(),
  /** Rangée où le ranger ; « auto » : à côté de son voisin alphabétique. */
  row: z.union([id, z.literal('auto')]).nullish(),
});
export type CopyInput = z.infer<typeof copyInputSchema>;

export const copyPatchSchema = copyInputSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Aucune modification');
export type CopyPatch = z.infer<typeof copyPatchSchema>;

export interface Copy {
  id: number;
  films: FilmSummary[];
  /** Titre du boîtier, ou à défaut celui du premier film. */
  displayTitle: string;
  title: string | null;
  format: Format;
  isSteelbook: boolean;
  ean: string | null;
  edition: string | null;
  region: string | null;
  condition: Condition | null;
  video: string | null;
  audioDetails: string | null;
  contents: string | null;
  extras: string | null;
  notes: string | null;
  audio: string[];
  subtitles: string[];
  place: Place | null;
  loan: OpenLoan | null;
  addedAt: string;
  updatedAt: string;
}

export const COPY_SORTS = ['title', 'added', 'year', 'rating'] as const;
export const copyListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  /** Un ou plusieurs formats séparés par des virgules. */
  format: z.string().transform((v) => v.split(',')).pipe(z.array(formatSchema)).optional(),
  steelbook: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  genre: z.coerce.number().int().positive().optional(),
  sort: z.enum(COPY_SORTS).default('title'),
  order: z.enum(['asc', 'desc']).default('asc'),
  limit: z.coerce.number().int().min(1).max(200).default(60),
  offset: z.coerce.number().int().min(0).default(0),
});
export type CopyListQuery = z.infer<typeof copyListQuerySchema>;
export interface CopyList {
  items: Copy[];
  total: number;
}

/** Ce que l'on sait d'un code-barres. Rien n'est ajouté sans validation. */
export interface EanLookup {
  ean: string;
  /** known : déjà validé ici ; suggested : proposé par la BnF ou UPCitemdb ; quota : limite du jour atteinte. */
  status: 'known' | 'suggested' | 'unknown' | 'quota' | 'unavailable';
  /** Nom commercial, tel que reçu. */
  productTitle: string | null;
  /** Titre à chercher sur TMDB. */
  query: string;
  format: Format | null;
  isSteelbook: boolean;
  /** Titre du coffret. */
  title: string | null;
  edition: string | null;
  films: FilmSummary[];
  match: TmdbSearchResult | null;
  /** Nombre d'exemplaires portant déjà ce code. */
  owned: number;
}

/** Chiffres et genres de toute la collection, sans filtre. */
export interface CollectionSummary {
  total: number;
  uhd4k: number;
  loaned: number;
  genres: { id: number; name: string; count: number }[];
}

// Images --------------------------------------------------------------------------

export const IMAGE_SIZES = ['w92', 'w185', 'w342', 'w500', 'w780', 'w1280'] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];

// Erreurs de validation --------------------------------------------------------------

export interface FieldIssue {
  path: PropertyKey[];
  message: string;
}
/**
 * Déplie les erreurs d'union : au lieu d'un vague « entrée invalide » sur le film,
 * garde les erreurs de la variante dont les champs correspondent à la saisie.
 */
export function fieldIssues(issues: readonly z.core.$ZodIssue[]): FieldIssue[] {
  return issues.flatMap((issue) => {
    const variant =
      issue.code === 'invalid_union' &&
      issue.errors.find((list) => !list.some((i) => i.code === 'unrecognized_keys' && i.path.length === 0));
    if (!variant || variant.length === 0) return [{ path: issue.path, message: issue.message }];
    return fieldIssues(variant).map((i) => ({ ...i, path: [...issue.path, ...i.path] }));
  });
}
