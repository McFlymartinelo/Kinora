import type { FilmRef, Wish } from '@kinora/shared';
import { manualFilmSchema } from '@kinora/shared';
import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useCallback, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api } from '../api';
import { CopyForm } from '../components/CopyForm';
import { type FieldErrors, focusFirstError, issuesByField, optional, TextField } from '../components/fields';
import { Poster } from '../components/Poster';
import { resultStyle, TmdbSearch } from '../components/TmdbSearch';
import { ErrorMessage, Loading, Notice, PageTitle, secondaryButton } from '../components/ui';
import { Visitors } from '../components/Visitors';
import { WishForm } from '../components/WishForm';
import { useAdded } from '../ean';
import { FORMAT_LABELS, PRIORITY_LABELS } from '../labels';

export const useWishlist = () => useQuery({ queryKey: ['wishlist'], queryFn: api.wishlist });

export function Wishlist() {
  const { data, error, refetch } = useWishlist();
  const [editing, setEditing] = useState<Wish>();
  const action = 'flex min-h-11 flex-1 items-center justify-center rounded-xl border border-control px-3 text-sm font-semibold hover:bg-raised';
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <PageTitle>Mes envies</PageTitle>
        <Link to="/envies/ajouter" className={`${secondaryButton} lg:w-auto!`}>Ajouter une envie</Link>
      </div>
      <Visitors />
      <Notice />
      {error && (
        <ErrorMessage error={error}>
          <button type="button" className={secondaryButton} onClick={() => refetch()}>Réessayer</button>
        </ErrorMessage>
      )}
      {!data && !error && <Loading />}
      {data?.length === 0 && <p className="py-6 text-center text-muted">Note ici les films que tu cherches, avec le format voulu.</p>}
      {data && data.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {data.map((wish) => (
            <li key={wish.id} className="flex flex-col justify-between gap-4 rounded-2xl bg-surface p-4">
              <div className="flex gap-3.5">
                <Poster title={wish.film.title} path={wish.film.posterPath} size="w185" decorative className="w-20 shrink-0 self-start" />
                <div className="flex min-w-0 flex-col gap-0.5 text-sm wrap-anywhere">
                  <Link to={`/films/${wish.film.id}`} className="font-display text-lg leading-tight font-bold">{wish.film.title}</Link>
                  <p className="text-muted">{[wish.film.year, wish.format ? FORMAT_LABELS[wish.format] : 'Tous formats'].filter(Boolean).join(' · ')}</p>
                  <p className="mt-1 font-semibold">{PRIORITY_LABELS[wish.priority]}</p>
                  {wish.owned.length > 0 && <p className="text-muted">Déjà en {wish.owned.map((f) => FORMAT_LABELS[f]).join(', ')}</p>}
                  {wish.notes && <p className="whitespace-pre-line text-muted">{wish.notes}</p>}
                </div>
              </div>
              <div className="flex gap-2">
                <button type="button" className={action} aria-label={`Modifier : ${wish.film.title}`} onClick={() => setEditing(wish)}>Modifier</button>
                <Link to={`/envies/${wish.id}/achete`} className={action} aria-label={`Je l'ai trouvé : ${wish.film.title}`}>Je l'ai trouvé</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <WishForm title={editing.film.title} wish={editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

export function AddWish() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const remember = useCallback((query: string) => setParams(query ? { q: query } : {}, { replace: true }), []);
  const [film, setFilm] = useState<{ title: string; ref: FilmRef }>();
  const [errors, setErrors] = useState<FieldErrors>({});
  function manual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const year = optional(data, 'year');
    const result = manualFilmSchema.safeParse({ title: optional(data, 'title') ?? '', year: year && Number(year) });
    const found = result.success ? {} : issuesByField(result.error.issues);
    setErrors(found);
    if (result.success) setFilm({ title: result.data.title, ref: { manual: result.data } });
    else focusFirstError(event.currentTarget, found);
  }
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back="/envies">Ajouter une envie</PageTitle>
      <TmdbSearch initial={q} onQuery={remember} renderResult={(r, content) => (
        <button type="button" className={resultStyle} onClick={() => setFilm({ title: r.title, ref: { tmdbId: r.tmdbId } })}>{content}</button>
      )} />
      <details className="rounded-2xl border border-line bg-surface p-4">
        <summary className="flex min-h-11 items-center font-semibold">Saisir le film à la main</summary>
        <form onSubmit={manual} noValidate className="mt-3 flex flex-col gap-4 [&_input]:bg-bg">
          <TextField name="title" label="Titre" errors={errors} />
          <TextField name="year" label="Année" inputMode="numeric" errors={errors} />
          <button type="submit" className={secondaryButton}>Continuer</button>
        </form>
      </details>
      {film && (
        <WishForm title={film.title} film={film.ref} onClose={() => setFilm(undefined)}
          onSaved={() => navigate('/envies', { state: { notice: `« ${film.title} » est dans tes envies.` } })} />
      )}
    </div>
  );
}

/** L'envie devient un exemplaire ; le serveur la retire alors de la liste. */
export function WishFound() {
  const { id = '' } = useParams();
  const { data, error } = useWishlist();
  const added = useAdded();
  // Gardée dès l'arrivée : elle disparaît de la liste au moment de l'ajout.
  const [kept, setKept] = useState<Wish>();
  const wish = kept ?? data?.find((w) => w.id === Number(id));
  if (wish && !kept) setKept(wish);
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back="/envies">{wish ? wish.film.title : 'Envie trouvée'}</PageTitle>
      {error && <ErrorMessage error={error} />}
      {!data && !error && <Loading />}
      {data && !wish && <p role="alert" className="text-muted">Cette envie n'existe plus.</p>}
      {wish && (
        <CopyForm films={[{ ...wish.film, filmId: wish.film.id, ref: { filmId: wish.film.id } }]} submitLabel="Ajouter à ma collection"
          copy={{ format: wish.format ?? undefined }} save={api.addCopy} onSaved={(copy) => added(copy, null)} />
      )}
    </div>
  );
}
