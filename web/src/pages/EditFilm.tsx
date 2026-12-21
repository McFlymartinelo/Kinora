import { fieldIssues, type FilmPatch, filmPatchSchema } from '@kinora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { api } from '../api';
import { type FieldErrors, focusFirstError, manualFilmFrom, ManualFilmFields } from '../components/fields';
import { ErrorMessage, Loading, PageTitle, primaryButton } from '../components/ui';

/** Réservé aux films saisis à la main : les autres suivent TMDB. */
export function EditFilm() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [errors, setErrors] = useState<FieldErrors>({});
  const { data: film, error } = useQuery({ queryKey: ['film', id], queryFn: () => api.film(id) });
  const saving = useMutation({
    mutationFn: (patch: FilmPatch) => api.updateFilm(film!.id, patch),
    onSuccess: async (saved) => {
      client.removeQueries({ queryKey: ['copies'] });
      await client.invalidateQueries({ queryKey: ['film'], refetchType: 'none' });
      client.setQueryData(['film', id], saved);
      navigate(-1);
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.isPending) return;
    const result = filmPatchSchema.safeParse(manualFilmFrom(new FormData(event.currentTarget)));
    if (result.success) {
      setErrors({});
      saving.mutate(result.data);
      return;
    }
    const found: FieldErrors = {};
    for (const { path, message } of fieldIssues(result.error.issues)) {
      if (path[0] === 'title') found.filmTitle = 'Indique le titre du film.';
      else found[String(path[0])] ??= message;
    }
    setErrors(found);
    focusFirstError(event.currentTarget, found);
  }
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back>Modifier la fiche</PageTitle>
      {error ? <ErrorMessage error={error} /> : !film && <Loading />}
      {film?.tmdbId && <p>Cette fiche vient de TMDB et ne peut pas être modifiée.</p>}
      {film && !film.tmdbId && (
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <ManualFilmFields errors={errors}
            film={{ ...film, directors: film.directors.map((d) => d.name), genres: film.genres.map((g) => g.name) }} />
          {saving.isError && <ErrorMessage error={saving.error} />}
          <button type="submit" aria-disabled={saving.isPending} className={primaryButton}>Enregistrer</button>
        </form>
      )}
    </div>
  );
}
