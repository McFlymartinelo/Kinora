import { apiErrorSchema } from '@kinora/shared';
import type {
  CollectionSummary, Copy, CopyInput, CopyList, CopyPatch, EanLookup, FilmDetail, FilmPatch, ImportInput, ImportReport, LoanInput, Loans, LoginInput, Me, Move,
  ShelfInput, Shelves, Stats,
  TmdbFilm, TmdbSearchResult, Wish, WishInput, WishPatch,
} from '@kinora/shared';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    // Session Access expirée : Cloudflare redirige vers sa page de connexion.
    res = await fetch(`/api${path}`, { redirect: 'manual', ...init });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError('offline', 'Serveur injoignable. Vérifie ta connexion.');
  }
  if (res.type === 'opaqueredirect') throw new ApiError('session', 'Ta session a expiré.');
  if (res.ok) return res;
  const body = apiErrorSchema.safeParse(await res.json().catch(() => null));
  const code = body.data?.error.code;
  if (res.status === 401 && code !== 'bad_credentials') {
    // Connexion par mot de passe : une lecture mène à la page de connexion. Un enregistrement
    // refusé reste à l'écran, pour ne pas perdre la saisie.
    if (code === 'login_required' && (init?.method ?? 'GET') === 'GET')
      window.location.replace(`/se-connecter?${returnQuery()}`);
    throw new ApiError('session', 'Ta session a expiré.');
  }
  throw new ApiError(
    body.data?.error.code ?? 'internal',
    body.data?.error.message ?? `Erreur inattendue du serveur (${res.status})`,
  );
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await request(path, init);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

const send = <T>(method: string, path: string, body: unknown = {}) =>
  call<T>(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Page servie par le réseau, qui déclenche la connexion Cloudflare puis revient ici. */
export const loginUrl = () => `/connexion?${returnQuery()}`;
const returnQuery = () => new URLSearchParams({ retour: window.location.pathname + window.location.search });

export const api = {
  me: () => call<Me>('/me'),
  login: (input: LoginInput) => send<void>('POST', '/login', input),
  logout: () => send<void>('POST', '/logout'),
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
  reorderShelf: (id: number, index: number) => send<Shelves>('POST', `/shelves/${id}/position`, { index }),
  sortShelf: (id: number, addUnplaced: boolean) => send<Shelves>('POST', `/shelves/${id}/sort`, { addUnplaced }),
  moveCopy: (move: Move) => send<Shelves>('POST', '/shelves/move', move),
  loans: () => call<Loans>('/loans'),
  lend: (input: LoanInput) => send<Loans>('POST', '/loans', input),
  returnLoan: (id: number, returnedOn: string) => send<Loans>('POST', `/loans/${id}/return`, { returnedOn }),
  wishlist: () => call<Wish[]>('/wishlist'),
  addWish: (input: WishInput) => send<Wish[]>('POST', '/wishlist', input),
  updateWish: (id: number, patch: WishPatch) => send<Wish[]>('PUT', `/wishlist/${id}`, patch),
  deleteWish: (id: number) => call<Wish[]>(`/wishlist/${id}`, { method: 'DELETE' }),
  stats: () => call<Stats>('/stats'),
  import: (input: ImportInput) => send<ImportReport>('POST', '/import', input),
  /** Par fetch et non par un lien : une session expirée enregistrerait la page de connexion comme sauvegarde. */
  download: async (kind: 'json' | 'csv') => {
    const res = await request(`/export/${kind}`);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    link.download = /filename="?([^";]+)/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `kinora.${kind}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  },
  ean: (ean: string) => call<EanLookup>(`/ean/${encodeURIComponent(ean)}`),
  searchTmdb: (q: string, signal: AbortSignal) =>
    call<{ results: TmdbSearchResult[] }>(`/tmdb/search?${new URLSearchParams({ q })}`, { signal }),
  tmdbFilm: (id: string) => call<TmdbFilm>(`/tmdb/movies/${encodeURIComponent(id)}`),
};
