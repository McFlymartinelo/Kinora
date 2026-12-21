import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api } from '../api';
import { CopyForm } from '../components/CopyForm';
import { Poster } from '../components/Poster';
import { ErrorMessage, Loading, PageTitle, secondaryButton, textButton } from '../components/ui';
import { addedNotice, duration } from '../labels';

export function AddTmdb() {
  const { tmdbId = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get('q');
  const back = `/ajouter${q ? `?${new URLSearchParams({ q })}` : ''}`;
  const { data: film, error, isPending, refetch } = useQuery({
    queryKey: ['tmdb-film', tmdbId],
    queryFn: () => api.tmdbFilm(tmdbId),
  });
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back={back}>Film trouvé</PageTitle>
      {isPending && <Loading />}
      {error && (
        <ErrorMessage error={error}>
          <button type="button" className={secondaryButton} onClick={() => refetch()}>Réessayer</button>
        </ErrorMessage>
      )}
      {film && (
        <>
          <section aria-label="Film choisi" className="flex gap-4 rounded-2xl border border-line bg-surface p-3.5">
            <Poster title={film.title} path={film.posterPath} size="w185" decorative className="w-24 shrink-0 self-start" />
            <div className="flex min-w-0 flex-col gap-1.5 text-sm text-muted">
              <h2 className="font-display text-xl leading-tight font-bold wrap-anywhere text-text">{film.title}</h2>
              <p>
                {[film.year, film.runtimeMinutes && duration(film.runtimeMinutes), film.genres[0]?.name]
                  .filter(Boolean).join(' · ')}
              </p>
              {film.directors.length > 0 && <p>De {film.directors.map((d) => d.name).join(', ')}</p>}
              {film.overview && <p className="line-clamp-3">{film.overview}</p>}
            </div>
          </section>
          <CopyForm films={[{ ...film, ref: { tmdbId: film.tmdbId } }]} submitLabel="Ajouter à ma collection"
            save={api.addCopy} onSaved={(copy) => navigate('/', { state: { notice: addedNotice(copy) } })}
            footer={<Link to={back} className={textButton}>Ce n'est pas le bon film</Link>} />
        </>
      )}
    </div>
  );
}
