import type { Copy } from '@kinora/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { api } from '../api';
import { Poster } from '../components/Poster';
import { ErrorMessage, Loading, PageTitle, primaryButton, secondaryButton } from '../components/ui';
import { FORMAT_LABELS, FORMAT_SHORT, plural } from '../labels';

const PAGE = 60;
const BADGES = {
  bluray: 'bg-bluray text-bluray-on',
  uhd4k: 'bg-uhd4k text-uhd4k-on',
  dvd: 'bg-dvd text-dvd-on',
} as const;

/** Grille provisoire : recherche, filtres et accès à la fiche arrivent à l'étape 3. */
export function Collection() {
  const added = (useLocation().state as { added?: string } | null)?.added;
  const copies = useInfiniteQuery({
    queryKey: ['copies'],
    queryFn: ({ pageParam }) => api.copies(PAGE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.length * PAGE;
      return loaded < last.total ? loaded : undefined;
    },
  });
  const total = copies.data?.pages[0]?.total;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <PageTitle>Ma collection</PageTitle>
        {total !== undefined && <p className="mt-1 text-sm text-muted">{plural(total, 'exemplaire')}</p>}
      </div>
      {added && (
        <p role="status" className="rounded-xl border border-success bg-surface px-4 py-3">
          « {added} » est dans ta collection.
        </p>
      )}
      {copies.isPending && <Loading />}
      {copies.isError && (
        <ErrorMessage error={copies.error}>
          <button type="button" className={secondaryButton} onClick={() => copies.refetch()}>Réessayer</button>
        </ErrorMessage>
      )}
      {total === 0 && (
        <div className="mx-auto flex max-w-sm flex-col gap-5 py-12 text-center">
          <p className="text-muted">Ta collection est vide. Commence par ton premier boîtier.</p>
          <Link to="/ajouter" className={primaryButton}>Ajouter un film</Link>
        </div>
      )}
      {!!total && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {copies.data!.pages.flatMap((p) => p.items).map((copy) => <Tile key={copy.id} copy={copy} />)}
        </ul>
      )}
      {copies.hasNextPage && (
        <button type="button" className={secondaryButton} onClick={() => copies.fetchNextPage()}>
          {copies.isFetchingNextPage ? 'Chargement…' : 'Afficher la suite'}
        </button>
      )}
    </div>
  );
}

function Tile({ copy }: { copy: Copy }) {
  const film = copy.films[0];
  return (
    <li className="relative">
      <Poster title={copy.displayTitle} year={film?.year} path={film?.posterPath ?? null} size="w342" className="w-full" />
      <span className={`absolute top-2 right-2 rounded px-1.5 py-0.5 text-xs font-semibold ${BADGES[copy.format]}`}>
        <span aria-hidden="true">{FORMAT_SHORT[copy.format]}</span>
        <span className="sr-only">{FORMAT_LABELS[copy.format]}{copy.isSteelbook && ', Steelbook'}</span>
      </span>
      {copy.isSteelbook && (
        <span aria-hidden="true" className="absolute top-8.5 right-2 rounded bg-steelbook px-1.5 py-0.5 text-xs font-semibold text-steelbook-on">
          Steel
        </span>
      )}
    </li>
  );
}
