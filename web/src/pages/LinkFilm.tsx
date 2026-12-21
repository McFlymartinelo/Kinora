import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { api } from '../api';
import { resultStyle, TmdbSearch } from '../components/TmdbSearch';
import { ErrorMessage, Loading, PageTitle } from '../components/ui';

/** Remplace une fiche saisie à la main par celle de TMDB, sans toucher aux exemplaires. */
export function LinkFilm() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { data: film, error } = useQuery({ queryKey: ['film', id], queryFn: () => api.film(id) });
  const link = useMutation({
    mutationFn: (tmdbId: number) => api.refreshFilm(film!.id, tmdbId),
    onSuccess: async (saved) => {
      client.removeQueries({ queryKey: ['copies'] });
      await client.invalidateQueries({ queryKey: ['film'], refetchType: 'none' });
      client.setQueryData(['film', id], saved);
      navigate(-1);
    },
  });
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back>Relier à TMDB</PageTitle>
      {error ? <ErrorMessage error={error} /> : !film && <Loading />}
      {film && (
        <>
          <p className="text-muted">
            Choisis la fiche de « {film.title} ». Elle remplacera les informations saisies ; tes exemplaires ne changent pas.
          </p>
          {link.isError && <ErrorMessage error={link.error} />}
          <TmdbSearch initial={film.title} renderResult={(r, content) => (
            <button type="button" className={`${resultStyle} disabled:opacity-60`} disabled={link.isPending} onClick={() => link.mutate(r.tmdbId)}>
              {content}
            </button>
          )} />
        </>
      )}
    </div>
  );
}
