import type { Copy, FilmDetail, Wish } from '@kinora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api';
import { EditIcon, PlayIcon } from '../components/icons';
import { LoanPanel } from '../components/LoanPanel';
import { Poster, tint } from '../components/Poster';
import { BackLink, ErrorMessage, Loading, PageTitle, secondaryButton, textButton } from '../components/ui';
import { WishForm } from '../components/WishForm';
import { forgetCollection } from '../shelves';
import { ageLabel, CONDITION_LABELS, duration, FORMAT_LABELS, languageName, PRIORITY_LABELS, REGIONS } from '../labels';

const card = 'rounded-2xl border border-line bg-surface p-4';
const heading = 'font-display text-base font-bold';
const overlay = 'absolute top-[calc(1.75rem+env(safe-area-inset-top))] grid size-11 place-items-center rounded-full bg-black/60 text-white';

export function Film() {
  const { id = '' } = useParams();
  const { data: film, error, refetch } = useQuery({ queryKey: ['film', id], queryFn: () => api.film(id) });
  if (!film)
    return (
      <div className="flex flex-col gap-5">
        <PageTitle back>Fiche du film</PageTitle>
        {error ? (
          <ErrorMessage error={error}>
            <button type="button" className={secondaryButton} onClick={() => refetch()}>Réessayer</button>
          </ErrorMessage>
        ) : <Loading />}
      </div>
    );
  // La clé remet la page à zéro (bande-annonce, titre annoncé) d'un film à l'autre.
  return <Sheet key={film.id} film={film} />;
}

function Sheet({ film }: { film: FilmDetail }) {
  const only = film.copies.length === 1 ? film.copies[0] : undefined;
  return (
    <article className="mx-auto max-w-2xl">
      <div className="relative -mx-5 -mt-[calc(1.75rem+env(safe-area-inset-top))] h-70 bg-raised sm:rounded-b-2xl"
        style={film.backdropPath ? undefined : { backgroundColor: tint(film.title) }}>
        {film.backdropPath && (
          <img src={`/api/images/w780${film.backdropPath}`} alt="" className="size-full object-cover sm:rounded-b-2xl" />
        )}
        <div className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-bg to-transparent" />
        <BackLink to className={`${overlay} left-5`} />
        {only && (
          <Link to={`/exemplaires/${only.id}`} state={{ filmId: film.id }} aria-label="Modifier l'exemplaire" className={`${overlay} right-5`}>
            <EditIcon size={20} />
          </Link>
        )}
      </div>
      <div className="relative flex gap-5">
        <Poster title={film.title} path={film.posterPath} size="w342" decorative
          className="-mt-26 w-28 shrink-0 self-start border-2 border-accent" />
        <div className="min-w-0 pt-3 text-sm text-muted">
          <PageTitle size="text-2xl">{film.title}</PageTitle>
          <p className="mt-1.5">
            {[film.year, film.runtimeMinutes && duration(film.runtimeMinutes), film.genres[0]?.name].filter(Boolean).join(' · ')}
          </p>
          {film.directors.length > 0 && <p className="mt-1">De {film.directors.map((d) => d.name).join(', ')}</p>}
          {film.originalTitle && film.originalTitle !== film.title && <p className="mt-1">Titre original : {film.originalTitle}</p>}
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-5">
        {(film.rating !== null || film.certification) && (
          <dl className="grid grid-cols-2 gap-2.5">
            {film.rating !== null && (
              <Stat label="Note TMDB">
                {film.rating.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                <span className="font-sans text-sm font-medium text-muted"> /10</span>
              </Stat>
            )}
            {film.certification && <Stat label="Âge conseillé">{ageLabel(film.certification)}</Stat>}
          </dl>
        )}
        {film.genres.length > 0 && (
          <ul aria-label="Genres" className="flex flex-wrap gap-2">
            {film.genres.map((g) => (
              <li key={g.id}>
                <Link to={`/?genre=${g.id}`} className="flex min-h-11 items-center rounded-full border border-control bg-surface px-4 text-sm">{g.name}</Link>
              </li>
            ))}
          </ul>
        )}
        {film.overview && <p className="leading-normal">{film.overview}</p>}
        {film.trailerYoutubeKey && <Trailer youtubeKey={film.trailerYoutubeKey} title={film.title} />}
        {film.copies.map((copy, i) => (
          <CopyCard key={copy.id} copy={copy} film={film}
            title={only ? 'Mon exemplaire' : `Exemplaire ${i + 1}`} />
        ))}
        <Wishes film={film} />
        {film.cast.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className={heading}>Casting</h2>
            <ul className="flex flex-wrap gap-2">
              {film.cast.map((p) => (
                <li key={`${p.id}-${p.character}`} className="rounded-2xl border border-line bg-surface px-3 py-2 text-sm">
                  {p.name}{p.character && <span className="block text-xs text-muted">{p.character}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {film.sameDirector.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className={heading}>
              {film.directors.length > 1 ? 'Des mêmes réalisateurs' : 'De la même réalisation'}, dans ma collection
            </h2>
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {film.sameDirector.map((f) => (
                <li key={f.id}>
                  <Link to={`/films/${f.id}`} className="relative block rounded-lg">
                    <Poster title={f.title} year={f.year} path={f.posterPath} size="w342" className="w-full" />
                    <span className="sr-only">{f.year}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Source film={film} />
      </div>
    </article>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse rounded-xl border border-line bg-surface p-3">
      <dt className="mt-0.5 text-xs text-muted">{label}</dt>
      <dd className="font-display text-xl font-bold">{children}</dd>
    </div>
  );
}

/** Films cherchés, y compris dans un meilleur format que celui possédé. */
function Wishes({ film }: { film: FilmDetail }) {
  const [form, setForm] = useState<Wish | 'new'>();
  return (
    <section aria-label="Mes envies" className="flex flex-col gap-2.5">
      {film.wishes.map((w) => (
        <div key={w.id} className={`${card} flex items-center justify-between gap-3`}>
          <p className="min-w-0 text-sm wrap-anywhere">
            <span className="block font-semibold">Dans mes envies</span>
            <span className="text-muted">{w.format ? FORMAT_LABELS[w.format] : 'Tous formats'} · {PRIORITY_LABELS[w.priority]}</span>
          </p>
          <button type="button" aria-label="Modifier l'envie" className="min-h-11 font-semibold text-accent" onClick={() => setForm(w)}>Modifier</button>
        </div>
      ))}
      {film.wishes.length === 0 && (
        <button type="button" className={secondaryButton} onClick={() => setForm('new')}>
          {film.copies.length ? 'Chercher une autre édition' : 'Ajouter à mes envies'}
        </button>
      )}
      {form && (
        <WishForm title={film.title} onClose={() => setForm(undefined)} {...(form === 'new' ? { film: { filmId: film.id } } : { wish: form })}
          format={film.copies.some((c) => c.format === 'uhd4k') ? undefined : film.copies.length ? 'uhd4k' : undefined} />
      )}
    </section>
  );
}

/** Rien n'est chargé depuis YouTube avant l'appui sur le bouton. */
function Trailer({ youtubeKey, title }: { youtubeKey: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  if (playing)
    return (
      <iframe src={`https://www.youtube-nocookie.com/embed/${youtubeKey}?autoplay=1&playsinline=1&hl=fr`}
        title={`Bande-annonce de ${title}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
        className="aspect-video w-full rounded-2xl border border-line bg-black" />
    );
  return (
    <button type="button" onClick={() => setPlaying(true)}
      className="flex h-48 flex-col items-center justify-center gap-3 rounded-2xl border border-control bg-raised font-semibold">
      <span className="grid size-15 place-items-center rounded-full bg-accent text-on-accent"><PlayIcon size={28} /></span>
      Bande-annonce
    </button>
  );
}

function CopyCard({ copy, film, title }: { copy: Copy; film: FilmDetail; title: string }) {
  const main: [string, string | null | undefined][] = [
    ['Format', FORMAT_LABELS[copy.format] + (copy.isSteelbook ? ' · Steelbook' : '')],
    ['Édition', copy.edition],
    ['Zone', copy.region && (REGIONS[copy.format].find(([v]) => v === copy.region)?.[1] ?? copy.region)],
    ['État', copy.condition && CONDITION_LABELS[copy.condition]],
  ];
  const names = (codes: string[]) => codes.map(languageName).join(', ');
  const disc: [string, string | null | undefined][] = [
    ['Image', copy.video],
    ['Langues', names(copy.audio)],
    ['Formats audio', copy.audioDetails],
    ['Sous-titres', names(copy.subtitles)],
    ['Bonus', copy.extras],
    ['Contenu du boîtier', copy.contents],
    ['Code-barres', copy.ean],
    ['Notes', copy.notes],
  ];
  const others = copy.films.filter((f) => f.id !== film.id);
  const details = disc.filter(([, value]) => value);
  return (
    <section aria-label={title} className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={heading}>{title}</h2>
        <Link to={`/exemplaires/${copy.id}`} state={{ filmId: film.id }} aria-label={`Modifier : ${title}`}
          className="flex min-h-11 items-center font-semibold text-accent">Modifier</Link>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">{main.filter(([, v]) => v).map(row)}</dl>
      {copy.place && (
        <div className="flex items-center justify-between gap-3">
          <dl>{row(['Rangement', `${copy.place.shelf} · Rangée ${copy.place.row} · Position ${copy.place.position}`])}</dl>
          <Link to={`/etageres?boitier=${copy.id}`} aria-label={`Voir sur l'étagère : ${title}`} className="flex min-h-11 items-center font-semibold text-accent">Voir</Link>
        </div>
      )}
      {others.length > 0 && (
        <div>
          <p className="text-xs text-muted">Coffret{copy.title && ` « ${copy.title} »`}, avec aussi</p>
          <ul>
            {others.map((f) => (
              <li key={f.id}><Link to={`/films/${f.id}`} className="flex min-h-11 items-center font-medium text-accent">{f.title}</Link></li>
            ))}
          </ul>
        </div>
      )}
      <LoanPanel copy={copy} title={copy.displayTitle} />
      {details.length > 0 && (
        <>
          <h3 className={`${heading} mt-1 border-t border-line pt-4`}>Détails du disque</h3>
          <dl className="flex flex-col gap-3">{details.map(row)}</dl>
        </>
      )}
    </section>
  );
}

const row = ([label, value]: [string, string | null | undefined]) => (
  <div key={label} className="min-w-0">
    <dt className="text-xs text-muted">{label}</dt>
    <dd className="text-sm font-semibold wrap-anywhere whitespace-pre-line">{value}</dd>
  </div>
);

function Source({ film }: { film: FilmDetail }) {
  const client = useQueryClient();
  const refresh = useMutation({
    mutationFn: () => api.refreshFilm(film.id),
    onSuccess: async (saved) => {
      await forgetCollection(client);
      client.setQueryData(['film', String(film.id)], saved);
    },
  });
  if (film.tmdbId === null)
    return (
      <section aria-label="Fiche saisie à la main" className="flex flex-col gap-1 text-center">
        <Link to={`/films/${film.id}/modifier`} className={secondaryButton}>Modifier la fiche du film</Link>
        <Link to={`/films/${film.id}/relier`} className={textButton}>Relier à TMDB</Link>
      </section>
    );
  return (
    <section aria-label="Source de la fiche" className="flex flex-col gap-2 text-center text-sm text-muted">
      {film.refreshedAt && <p>Fiche TMDB du {new Date(film.refreshedAt).toLocaleDateString('fr-FR', { dateStyle: 'long' })}</p>}
      {refresh.isError && <ErrorMessage error={refresh.error} />}
      <button type="button" className={textButton} disabled={refresh.isPending} onClick={() => refresh.mutate()}>
        {refresh.isPending ? 'Actualisation…' : 'Actualiser depuis TMDB'}
      </button>
    </section>
  );
}
