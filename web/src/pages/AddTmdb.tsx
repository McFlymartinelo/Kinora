import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router';
import { api } from '../api';
import { CopyForm } from '../components/CopyForm';
import { Poster } from '../components/Poster';
import { ErrorMessage, Loading, PageTitle, secondaryButton, textButton } from '../components/ui';
import { addUrl, copyFromCode, useAdded, useEan } from '../ean';
import { duration } from '../labels';

export function AddTmdb() {
  const { tmdbId = '' } = useParams();
  const [params] = useSearchParams();
  const added = useAdded();
  const q = params.get('q');
  const ean = params.get('ean');
  const back = addUrl('/ajouter', { q, ean });
  const code = useEan(ean);
  const { data: film, error, isPending, refetch } = useQuery({
    queryKey: ['tmdb-film', tmdbId],
    queryFn: () => api.tmdbFilm(tmdbId),
  });
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back={back}>Film trouvé</PageTitle>
      {(isPending || code.isLoading) && <Loading />}
      {error && (
        <ErrorMessage error={error}>
          <button type="button" className={secondaryButton} onClick={() => refetch()}>Réessayer</button>
        </ErrorMessage>
      )}
      {film && !code.isLoading && (
        <>
          <section aria-label="Film choisi" className="flex gap-4 rounded-2xl border border-line bg-surface p-3.5">
            <Poster title={film.title} path={film.posterPath} size="w185" decorative className="w-24 shrink-0 self-start" />
            <div className="flex min-w-0 flex-col gap-1.5 text-sm text-muted">
              {code.data?.match?.tmdbId === film.tmdbId && (
                <p className="self-start rounded-md border border-success px-2 py-0.5 text-xs font-semibold text-success">
                  Correspondance probable
                </p>
              )}
              <h2 className="font-display text-xl leading-tight font-bold wrap-anywhere text-text">{film.title}</h2>
              <p>
                {[film.year, film.runtimeMinutes && duration(film.runtimeMinutes), film.genres[0]?.name]
                  .filter(Boolean).join(' · ')}
              </p>
              {film.directors.length > 0 && <p>De {film.directors.map((d) => d.name).join(', ')}</p>}
              {film.overview && <p className="line-clamp-3">{film.overview}</p>}
              {ean && <p className="text-xs">EAN {ean}</p>}
            </div>
          </section>
          <CopyForm films={[{ ...film, ref: { tmdbId: film.tmdbId } }]} submitLabel="Ajouter à ma collection"
            copy={ean ? copyFromCode(ean, code.data) : undefined}
            save={api.addCopy} onSaved={(copy) => added(copy, ean)}
            footer={<Link to={back} className={textButton}>Ce n'est pas le bon film</Link>} />
        </>
      )}
    </div>
  );
}
