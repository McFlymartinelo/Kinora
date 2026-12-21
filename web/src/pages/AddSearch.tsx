import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../api';
import { SearchIcon } from '../components/icons';
import { Poster } from '../components/Poster';
import { ErrorMessage, inputStyle, PageTitle, secondaryButton } from '../components/ui';
import { plural } from '../labels';

export function AddSearch() {
  // La recherche reste dans l'adresse : « Retour » retrouve les résultats.
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get('q') ?? '');
  const q = text.trim();
  const [query, setQuery] = useState(q);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(q), 350);
    return () => clearTimeout(timer);
  }, [q]);
  useEffect(() => {
    setParams(query ? { q: query } : {}, { replace: true });
  }, [query, setParams]);

  const enabled = query.length >= 2;
  const search = useQuery({
    queryKey: ['tmdb-search', query],
    queryFn: ({ signal }) => api.searchTmdb(query, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
  const results = enabled ? search.data?.results : undefined;
  const manual = `/ajouter/manuel${q ? `?${new URLSearchParams({ titre: q })}` : ''}`;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back="/">Ajouter un film</PageTitle>
      <form role="search" className="relative" onSubmit={(e) => { e.preventDefault(); setQuery(q); }}>
        <label htmlFor="q" className="sr-only">Titre du film</label>
        <span className="pointer-events-none absolute top-3.5 left-3.5 text-muted"><SearchIcon size={20} /></span>
        <input id="q" type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={200}
          placeholder="Titre du film…" autoComplete="off" enterKeyHint="search" className={`${inputStyle} pl-11`} />
      </form>
      <p role="status" className="text-sm text-muted">
        {!enabled && 'Tape au moins deux lettres pour chercher sur TMDB.'}
        {enabled && search.isFetching && 'Recherche…'}
        {enabled && !search.isFetching && results &&
          (results.length ? plural(results.length, 'résultat') : `Aucun résultat pour « ${query} ».`)}
      </p>
      {enabled && search.isError && <ErrorMessage error={search.error} />}
      {results && results.length > 0 && (
        <ul className="flex flex-col gap-3">
          {results.map((r) => (
            <li key={r.tmdbId}>
              <Link to={`/ajouter/tmdb/${r.tmdbId}?${new URLSearchParams({ q: query })}`}
                className="flex gap-4 rounded-2xl border border-line bg-surface p-3 hover:border-accent">
                <Poster title={r.title} path={r.posterPath} size="w185" decorative className="w-16 shrink-0 self-start" />
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="font-display text-lg leading-tight font-bold wrap-anywhere">{r.title}</span>
                  <span className="text-sm text-muted">
                    {[r.year, r.originalTitle !== r.title && r.originalTitle].filter(Boolean).join(' · ')}
                  </span>
                  {r.filmId && <span className="text-sm font-semibold text-success">Déjà dans Kinora</span>}
                  {r.overview && <span className="line-clamp-2 text-sm text-muted">{r.overview}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link to={manual} className={secondaryButton}>Saisir le film à la main</Link>
    </div>
  );
}
