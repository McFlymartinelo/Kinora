import type { TmdbSearchResult } from '@kinora/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { api } from '../api';
import { useDebounced } from '../hooks';
import { plural } from '../labels';
import { SearchIcon } from './icons';
import { Poster } from './Poster';
import { ErrorMessage, inputStyle } from './ui';

export const resultStyle =
  'flex w-full gap-4 rounded-2xl border border-transparent bg-surface p-3 text-left hover:border-control';

interface Props {
  initial?: string;
  onQuery?: (query: string) => void;
  /** Enveloppe chaque résultat dans un lien ou un bouton. */
  renderResult: (result: TmdbSearchResult, content: ReactNode) => ReactNode;
}

export function TmdbSearch({ initial = '', onQuery, renderResult }: Props) {
  const id = useId();
  const [text, setText] = useState(initial);
  const query = useDebounced(text.trim());
  useEffect(() => onQuery?.(query), [query, onQuery]);
  const enabled = query.length >= 2;
  const search = useQuery({
    queryKey: ['tmdb-search', query],
    queryFn: ({ signal }) => api.searchTmdb(query, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
  const results = enabled ? search.data?.results : undefined;
  return (
    <div className="flex flex-col gap-4">
      {/* Pas de <form> : ce champ sert aussi à l'intérieur du formulaire d'un exemplaire. */}
      <div role="search" className="relative">
        <label htmlFor={id} className="sr-only">Titre du film</label>
        <span className="pointer-events-none absolute top-3.5 left-3.5 z-1 text-muted bibliotheque:text-[#6a4a2c]"><SearchIcon size={20} /></span>
        <input id={id} type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={200}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          placeholder="Titre du film…" autoComplete="off" enterKeyHint="search" className={`${inputStyle} pl-11`} />
      </div>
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
              {renderResult(r, <>
                <Poster title={r.title} path={r.posterPath} size="w185" decorative className="w-16 shrink-0 self-start" />
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="font-display text-lg leading-tight font-bold wrap-anywhere">{r.title}</span>
                  <span className="text-sm text-muted">
                    {[r.year, r.originalTitle !== r.title && r.originalTitle].filter(Boolean).join(' · ')}
                  </span>
                  {r.filmId && <span className="text-sm font-semibold text-success">Déjà dans Kinora</span>}
                  {r.overview && <span className="line-clamp-2 text-sm text-muted">{r.overview}</span>}
                </span>
              </>)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
