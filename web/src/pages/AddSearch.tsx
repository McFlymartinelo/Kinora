import type { EanLookup } from '@kinora/shared';
import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import { resultStyle, TmdbSearch } from '../components/TmdbSearch';
import { PageTitle, secondaryButton } from '../components/ui';
import { addUrl, useEan } from '../ean';

const EXPLANATIONS: Record<EanLookup['status'], string> = {
  known: 'Choisis le bon film : il remplacera celui retenu pour ce code.',
  suggested: 'Vérifie le titre, puis choisis le bon film.',
  unknown: "Ce code n'est pas référencé. Cherche le titre : il sera retenu pour la prochaine fois.",
  quota: 'La limite de recherches de codes-barres est atteinte. Cherche le titre : il sera retenu.',
  unavailable: 'La base de codes-barres ne répond pas. Cherche le titre : il sera retenu.',
};

export function AddSearch() {
  // La recherche reste dans l'adresse : « Retour » retrouve les résultats.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const ean = params.get('ean');
  const { data: found } = useEan(ean);
  const remember = useCallback(
    (query: string) => setParams(new URLSearchParams({ ...(query && { q: query }), ...(ean && { ean }) }), { replace: true }),
    [ean],
  );
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back={ean ? '/scanner' : '/'}>Ajouter un film</PageTitle>
      {ean && (
        <div role="status" className="rounded-xl bg-surface px-4 py-3 text-sm text-muted">
          <p className="font-semibold text-text wrap-anywhere">{found?.productTitle ?? `Code ${ean}`}</p>
          {found && <p className="mt-1">{EXPLANATIONS[found.status]}</p>}
        </div>
      )}
      <TmdbSearch initial={q} onQuery={remember}
        renderResult={(r, content) => (
          <Link to={addUrl(`/ajouter/tmdb/${r.tmdbId}`, { q, ean })} className={resultStyle}>{content}</Link>
        )} />
      {!ean && !q && <Link to="/scanner" className={secondaryButton}>Scanner un code-barres</Link>}
      <Link to={addUrl('/ajouter/manuel', { titre: q, ean })} className={secondaryButton}>
        Saisir le film à la main
      </Link>
    </div>
  );
}
