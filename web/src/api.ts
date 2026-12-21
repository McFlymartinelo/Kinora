import { apiErrorSchema } from '@kinora/shared';
import type {
  CollectionSummary, Copy, CopyInput, CopyList, CopyPatch, EanLookup, FilmDetail, FilmPatch, Move, ShelfInput, Shelves,
  TmdbFilm, TmdbSearchResult,
} from '@kinora/shared';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    // Session Access expirée : Cloudflare redirige vers sa page de connexion.
    res = await fetch(`/api${path}`, { redirect: 'manual', ...init });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError('offline', 'Serveur injoignable. Vérifie ta connexion.');
  }
  if (res.type === 'opaqueredirect' || res.status === 401)
    throw new ApiError('session', 'Ta session a expiré.');
  if (res.ok) return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
  const body = apiErrorSchema.safeParse(await res.json().catch(() => null));
  throw new ApiError(
    body.data?.error.code ?? 'internal',
    body.data?.error.message ?? `Erreur inattendue du serveur (${res.status})`,
  );
}

const send = <T>(method: string, path: string, body: unknown = {}) =>
  call<T>(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Page servie par le réseau, qui déclenche la connexion Cloudflare puis revient ici. */
export const loginUrl = () =>
  `/connexion?${new URLSearchParams({ retour: window.location.pathname + window.location.search })}`;

export const api = {
  me: () => call<{ email: string | null }>('/me'),
  copies: (query: Record<string, string>) => call<CopyList>(`/copies?${new URLSearchParams(query)}`),
  summary: () => call<CollectionSummary>('/copies/summary'),
  copy: (id: string) => call<Copy>(`/copies/${encodeURIComponent(id)}`),
  addCopy: (input: CopyInput) => send<Copy>('POST', '/copies', input),
  updateCopy: (id: number, patch: CopyPatch) => send<Copy>('PATCH', `/copies/${id}`, patch),
  deleteCopy: (id: number) => call<void>(`/copies/${id}`, { method: 'DELETE' }),
  film: (id: string) => call<FilmDetail>(`/films/${encodeURIComponent(id)}`),
  updateFilm: (id: number, patch: FilmPatch) => send<FilmDetail>('PATCH', `/films/${id}`, patch),
  refreshFilm: (id: number, tmdbId?: number) => send<FilmDetail>('POST', `/films/${id}/refresh`, { tmdbId }),
  shelves: () => call<Shelves>('/shelves'),
  addShelf: (input: ShelfInput) => send<Shelves & { id: number }>('POST', '/shelves', input),
  updateShelf: (id: number, input: ShelfInput) => send<Shelves>('PUT', `/shelves/${id}`, input),
  deleteShelf: (id: number) => call<Shelves>(`/shelves/${id}`, { method: 'DELETE' }),
  sortShelf: (id: number, addUnplaced: boolean) => send<Shelves>('POST', `/shelves/${id}/sort`, { addUnplaced }),
  moveCopy: (move: Move) => send<Shelves>('POST', '/shelves/move', move),
  ean: (ean: string) => call<EanLookup>(`/ean/${encodeURIComponent(ean)}`),
  searchTmdb: (q: string, signal: AbortSignal) =>
    call<{ results: TmdbSearchResult[] }>(`/tmdb/search?${new URLSearchParams({ q })}`, { signal }),
  tmdbFilm: (id: string) => call<TmdbFilm>(`/tmdb/movies/${encodeURIComponent(id)}`),
};
