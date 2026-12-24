import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { api } from '../api';
import { CopyTile } from '../components/CopyTile';
import { SearchIcon } from '../components/icons';
import { Showcase } from '../components/Showcase';
import { ErrorMessage, inputStyle, Loading, Notice, PageTitle, primaryButton, secondaryButton } from '../components/ui';
import { Visitors } from '../components/Visitors';
import { useDebounced } from '../hooks';
import { plural } from '../labels';
import { useTheme } from '../theme';

const PAGE = 60;

const FILTERS: Record<string, { label: string; query: Record<string, string> }> = {
  '': { label: 'Tous', query: {} },
  '4k': { label: '4K UHD', query: { format: 'uhd4k' } },
  bluray: { label: 'Blu-ray', query: { format: 'bluray' } },
  dvd: { label: 'DVD', query: { format: 'dvd' } },
  steelbook: { label: 'Steelbook', query: { steelbook: 'true' } },
};
const SORTS: Record<string, { label: string; query: Record<string, string> }> = {
  '': { label: 'Ajouts récents', query: { sort: 'added', order: 'desc' } },
  titre: { label: 'Titre', query: { sort: 'title', order: 'asc' } },
  annee: { label: 'Année', query: { sort: 'year', order: 'desc' } },
  note: { label: 'Note TMDB', query: { sort: 'rating', order: 'desc' } },
};

const chip =
  'min-h-11 shrink-0 rounded-xl bg-surface px-4 text-sm font-medium hover:bg-raised aria-pressed:bg-text aria-pressed:font-semibold aria-pressed:text-bg ' +
  'galerie:rounded-none galerie:border-b-3 galerie:border-transparent galerie:bg-transparent galerie:px-0 galerie:text-muted ' +
  'galerie:hover:text-text galerie:aria-pressed:border-accent galerie:aria-pressed:bg-transparent galerie:aria-pressed:text-text';

export function Collection() {
  // Recherche et filtres vivent dans l'adresse : ils survivent à l'aller-retour vers une fiche.
  const [params, setParams] = useSearchParams();
  const set = (name: string, value: string) => {
    // On part de l'adresse réelle : `params` peut avoir un rendu de retard, et un second
    // choix rapide annulerait le premier. Si une fiche s'ouvre déjà, il n'y a plus rien à noter.
    if (window.location.pathname !== '/') return;
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  };

  const [text, setText] = useState(params.get('q') ?? '');
  const q = useDebounced(text.trim(), 250);
  useEffect(() => {
    if (q !== (params.get('q') ?? '')) set('q', q);
  }, [q]);
  // L'onglet « Collection » et les flèches du navigateur changent l'adresse : le champ suit.
  const { key } = useLocation();
  const navigation = useNavigationType();
  useEffect(() => {
    if (navigation !== 'REPLACE') setText(params.get('q') ?? '');
  }, [key]);

  const filter = params.get('filtre') ?? '';
  const sort = params.get('tri') ?? '';
  const genre = params.get('genre') ?? '';
  const query: Record<string, string> = {
    ...(FILTERS[filter] ?? FILTERS['']!).query,
    ...(SORTS[sort] ?? SORTS['']!).query,
    ...(q && { q }),
    ...(/^\d+$/.test(genre) && { genre }),
  };
  const filtered = Boolean(q || filter || genre);
  // La Salle obscure s'ouvre sur une vitrine ; toute recherche ou « Tous » mène à la grille.
  const cinema = useTheme() === 'salle';
  const showcase = cinema && !filtered && !text.trim() && !sort && !params.get('vue');

  const summary = useQuery({ queryKey: ['copies', 'summary'], queryFn: api.summary });
  const copies = useInfiniteQuery({
    queryKey: ['copies', 'list', query],
    queryFn: ({ pageParam }) => api.copies({ ...query, limit: String(PAGE), offset: String(pageParam) }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (pages.length * PAGE < last.total ? pages.length * PAGE : undefined),
    placeholderData: keepPreviousData,
    enabled: !showcase,
  });
  const total = copies.data?.pages[0]?.total;
  const reset = () => {
    setText('');
    setParams({ ...(sort && { tri: sort }), ...(cinema && { vue: 'tout' }) }, { replace: true });
  };

  const select = 'min-h-11 min-w-0 rounded-xl bg-transparent px-2 text-sm font-medium text-muted hover:text-text [&>option]:bg-raised [&>option]:text-text';
  const choose = (value: string) => {
    // « Tous » quitte la vitrine : il lui faut une adresse à lui.
    if (cinema && !value) reset();
    else set('filtre', value);
  };
  const empty = summary.data?.total === 0;
  return (
    <div className="flex flex-col gap-5">
      <div className="page-head flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
      <div>
        <PageTitle>Ma collection</PageTitle>
        {!!summary.data?.total && (
          <p className="mt-1 text-sm text-muted">
            {plural(summary.data.total, 'exemplaire')}
            {summary.data.uhd4k > 0 && ` · ${summary.data.uhd4k} en 4K UHD`}
            {summary.data.loaned > 0 && (
              <> · <Link to="/prets" className="font-semibold text-accent underline">{plural(summary.data.loaned, 'prêté')}</Link></>
            )}
          </p>
        )}
      </div>
      {!empty && (
        <div role="search" className="relative lg:w-96">
          <label htmlFor="q" className="sr-only">Rechercher dans ma collection</label>
          <span className="pointer-events-none absolute top-3.5 left-3.5 z-1 text-muted bibliotheque:text-[#6a4a2c]"><SearchIcon size={20} /></span>
          <input id="q" type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={200}
            placeholder="Titre, réalisateur, acteur…" autoComplete="off" enterKeyHint="search" className={`${inputStyle} pl-11`} />
        </div>
      )}
      </div>
      <Visitors />
      <Notice />
      {empty ? (
        <div className="mx-auto flex max-w-sm flex-col gap-5 py-12 text-center">
          <p className="text-muted">Ta collection est vide. Commence par ton premier boîtier.</p>
          <Link to="/scanner" className={primaryButton}>Ajouter un film</Link>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div role="group" aria-label="Format" className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] galerie:gap-6 galerie:border-b galerie:border-line galerie:py-0 lg:galerie:border-0">
              {Object.entries(FILTERS).map(([value, { label }]) => (
                <button key={value} type="button" aria-pressed={!showcase && filter === value} onClick={() => choose(value)} className={chip}>
                  {label}
                </button>
              ))}
            </div>
            {!showcase && (
            <div className="-mx-2 -my-2 flex justify-between gap-2">
              <select aria-label="Genre" value={genre} onChange={(e) => set('genre', e.target.value)} className={select}>
                <option value="">Tous les genres</option>
                {summary.data?.genres.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.count})</option>)}
              </select>
              <select aria-label="Trier par" value={sort} onChange={(e) => set('tri', e.target.value)} className={select}>
                {Object.entries(SORTS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            )}
          </div>
          <p role="status" className={filtered ? 'text-sm text-muted' : 'sr-only'}>
            {!showcase && total !== undefined && (total ? plural(total, 'résultat') : 'Aucun exemplaire ne correspond.')}
          </p>
          {showcase && <Showcase genres={summary.data?.genres ?? []} />}
          {!showcase && copies.isPending && <Loading />}
          {copies.isError && (
            <ErrorMessage error={copies.error}>
              <button type="button" className={secondaryButton} onClick={() => copies.refetch()}>Réessayer</button>
            </ErrorMessage>
          )}
          {total === 0 && filtered && (
            <button type="button" className={`${secondaryButton} max-w-sm`} onClick={reset}>Effacer les filtres</button>
          )}
          {!showcase && !!total && (
            <ul
              // Ouvrir une fiche juste après avoir tapé ne doit pas perdre la recherche.
              onClickCapture={() => text.trim() !== (params.get('q') ?? '') && set('q', text.trim())}
              className={`tiles grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-x-3.5 gap-y-6 videoclub:gap-x-5 galerie:gap-x-5 sm:grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] lg:gap-x-6 lg:gap-y-8 ${copies.isPlaceholderData ? 'opacity-60' : ''}`}>
              {copies.data!.pages.flatMap((p) => p.items).map((copy) => <CopyTile key={copy.id} copy={copy} />)}
            </ul>
          )}
          {!showcase && copies.hasNextPage && (
            <button type="button" className={`${secondaryButton} mx-auto max-w-sm`} onClick={() => copies.fetchNextPage()}>
              {copies.isFetchingNextPage ? 'Chargement…' : 'Afficher la suite'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
