import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import { resultStyle, TmdbSearch } from '../components/TmdbSearch';
import { PageTitle, secondaryButton } from '../components/ui';

export function AddSearch() {
  // La recherche reste dans l'adresse : « Retour » retrouve les résultats.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const remember = useCallback(
    (query: string) => setParams(query ? { q: query } : {}, { replace: true }),
    [],
  );
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back="/">Ajouter un film</PageTitle>
      <TmdbSearch initial={q} onQuery={remember}
        renderResult={(r, content) => (
          <Link to={`/ajouter/tmdb/${r.tmdbId}?${new URLSearchParams({ q })}`} className={resultStyle}>{content}</Link>
        )} />
      <Link to={`/ajouter/manuel${q ? `?${new URLSearchParams({ titre: q })}` : ''}`} className={secondaryButton}>
        Saisir le film à la main
      </Link>
    </div>
  );
}
