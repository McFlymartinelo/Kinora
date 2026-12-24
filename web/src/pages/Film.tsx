import type { Copy, FilmDetail, Wish } from '@kinora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api';
import { FORMAT_COLORS, Sticker } from '../components/CopyTile';
import { Crawl } from '../components/Crawl';
import { Dressing, REVEAL } from '../components/Cover';
import { Feature } from '../components/Feature';
import { EditIcon, PlayIcon } from '../components/icons';
import { Beam, Crowd } from '../components/Audience';
import { Cat, Lamp } from '../components/Lamp';
import { LoanPanel } from '../components/LoanPanel';
import { Poster } from '../components/Poster';
import { BackLink, ErrorMessage, Loading, PageTitle, secondaryButton, textButton } from '../components/ui';
import { Sign } from '../components/Sign';
import { Tale } from '../components/Tale';
import { Silent } from '../components/Silent';
import { Typist } from '../components/Typist';
import { Vigil } from '../components/Vigil';
import { Voice } from '../components/Voice';
import { AudioGuide } from '../components/AudioGuide';
import { Skylight, Visitors } from '../components/Visitors';
import { WishForm } from '../components/WishForm';
import { useEffects } from '../effects';
import { useTheme } from '../theme';
import { forgetCollection } from '../shelves';
import { ageLabel, CONDITION_LABELS, duration, FORMAT_LABELS, languageName, PRIORITY_LABELS, REGIONS } from '../labels';

const card = 'rounded-2xl bg-surface p-4';
const heading = 'font-display text-lg font-bold';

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
    <article className="mx-auto max-w-5xl">
      <Head film={film} only={only} />

      {/* Ce que l'on vient chercher d'abord : son propre boîtier, puis le film. */}
      <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10">
        <div className="flex flex-col gap-3 lg:col-start-2">
          {film.copies.map((copy, i) => (
            <CopyCard key={copy.id} copy={copy} film={film}
              title={only ? 'Mon exemplaire' : `Exemplaire ${i + 1}`} />
          ))}
          <Wishes film={film} />
        </div>
        <div className="flex min-w-0 flex-col gap-7 lg:col-start-1 lg:row-start-1">
          {(film.overview || film.genres.length > 0) && (
            <section aria-label="Le film" className="flex flex-col gap-4">
              {film.overview && <p className="max-w-[65ch] leading-relaxed">{film.overview}</p>}
              {film.genres.length > 0 && (
                <ul aria-label="Genres" className="flex flex-wrap gap-2">
                  {film.genres.map((g) => (
                    <li key={g.id}>
                      <Link to={`/?genre=${g.id}`} className="flex min-h-11 items-center rounded-xl bg-surface px-4 text-sm font-medium hover:bg-raised">{g.name}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {film.trailerYoutubeKey && <Trailer youtubeKey={film.trailerYoutubeKey} title={film.title} />}
          {film.cast.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className={heading}>Casting</h2>
              <ul className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3">
                {film.cast.map((p) => (
                  <li key={`${p.id}-${p.character}`} className="text-sm font-medium wrap-anywhere">
                    {p.name}{p.character && <span className="block font-normal text-muted">{p.character}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {film.sameDirector.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className={heading}>
                {film.directors.length > 1 ? 'Des mêmes réalisateurs' : 'De la même réalisation'}, dans ma collection
              </h2>
              <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5">
                {film.sameDirector.map((f) => (
                  <li key={f.id}>
                    <Link to={`/films/${f.id}`} className="block rounded-lg text-sm leading-snug">
                      <Poster title={f.title} path={f.posterPath} size="w342" decorative className="mb-2 w-full" />
                      <span className="font-semibold wrap-anywhere">{f.title}</span> <span className="block text-muted">{f.year}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Source film={film} />
        </div>
      </div>
    </article>
  );
}

const tool = 'grid size-11 place-items-center rounded-full';

/** Haut de la fiche, propre à chaque thème : l'image en grand, ou le boîtier mis en scène. */
function Head({ film, only }: { film: FilmDetail; only?: Copy }) {
  const theme = useTheme();
  const isOn = useEffects();
  const image = theme === 'salle' ? film.backdropPath ?? film.posterPath : null;
  const skin = image ? 'bg-black/60 text-white' : theme === 'videoclub' ? 'hover:bg-white/40' : 'bg-surface hover:bg-raised';
  const tools = (
    <div className="relative z-1 flex items-start justify-between">
      <BackLink to className={`${tool} ${skin}`} />
      {only && (
        <Link to={`/exemplaires/${only.id}`} state={{ filmId: film.id }} aria-label="Modifier l'exemplaire" className={`${tool} ${skin}`}>
          <EditIcon size={20} />
        </Link>
      )}
    </div>
  );
  if (image)
    return (
      <>
      <header className="flex min-h-[58svh] flex-col justify-between lg:min-h-[60svh]">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[calc(58svh+1.25rem)] overflow-hidden lg:h-[calc(60svh+2.5rem)]">
          <img src={`/api/images/${film.backdropPath ? 'w1280' : 'w780'}${image}`} alt="" className="size-full object-cover object-top" />
          <div className="absolute inset-0 bg-linear-to-b from-black/20 via-black/30 via-40% to-black" />
        </div>
        <Beam />
        {tools}
        <div className="flex flex-col gap-1.5 text-muted">
          <PageTitle size="text-4xl lg:text-6xl">{film.title}</PageTitle>
          <Facts film={film} />
        </div>
      </header>
      <Crowd />
      <div className="flex items-center gap-5">
        <div ref={REVEAL.salle} data-loan={only?.loan ? '' : undefined} className="cover film-cover relative w-28 shrink-0">
          <Poster title={film.title} path={film.posterPath} size="w342" decorative className="w-full" />
          <Dressing theme={theme} loan={only?.loan} />
        </div>
        {isOn('muet') && film.overview && <Silent film={film} align="self-center" />}
      </div>
      </>
    );
  const place = only?.place;
  return (
    // La lumière de la Salle obscure et de Galerie claire passe derrière toute la page.
    <header className={theme === 'salle' || theme === 'galerie' ? '' : 'relative isolate'}>
      {theme === 'salle' && <Beam />}
      <Skylight />
      {theme === 'videoclub' && (
        <div aria-hidden="true" className="absolute -top-[calc(1.25rem+env(safe-area-inset-top))] -z-10 h-[calc(14rem+env(safe-area-inset-top))] inset-x-[calc(50%-50vw)] rounded-b-[2rem] bg-(--band) lg:-top-10 lg:h-64">
          <Sign />
        </div>
      )}
      {(theme === 'noel' || theme === 'dune' || theme === 'terre') && (
        <div aria-hidden="true" className="film-scene absolute inset-x-[calc(50%-50vw)] -top-[calc(1.25rem+env(safe-area-inset-top))] -z-10 lg:-top-10" />
      )}
      {theme === 'bibliotheque' && <Lamp />}
      {tools}
      <div className="flex flex-col galerie:sm:flex-row galerie:sm:flex-wrap galerie:sm:items-end galerie:sm:gap-x-10">
        <div ref={REVEAL[theme]} data-format={only?.format} data-loan={only?.loan ? '' : undefined}
          className="cover film-cover relative mx-auto -mt-8 w-44 shrink-0 terre:mt-2 terre:mb-3 terre:w-40 videoclub:-rotate-3 galerie:sm:mx-0 galerie:sm:mt-5 sm:w-52">
          <Poster title={film.title} path={film.posterPath} size="w500" decorative
            className="w-full galerie:shadow-xl bibliotheque:shadow-xl bibliotheque:shadow-black/50" />
          <Dressing theme={theme} loan={only?.loan} />
          {theme === 'videoclub' && only && <Sticker format={only.format} className="-right-4 -bottom-4 size-16 text-xl" />}
        </div>
        {theme === 'salle' && <Crowd />}
        <Visitors />
        {theme === 'bibliotheque' && (
          <div className="bleed flex h-8 items-center justify-center bg-(image:--plank) shadow-lg shadow-black/40">
            {place && <span aria-hidden="true" className="max-w-[80%] truncate rounded-xs brass px-3 text-sm leading-6 font-semibold">{place.shelf}, rangée {place.row}</span>}
            <Cat />
          </div>
        )}
        <div className={`film-title mt-7 flex min-w-0 flex-col gap-1.5 text-muted galerie:sm:flex-1 videoclub:items-center videoclub:text-center ${theme === 'bibliotheque' ? 'rounded-2xl bg-surface p-5' : ''}`}>
          <PageTitle size="text-3xl sm:text-4xl">{film.title}</PageTitle>
          <Facts film={film} />
          {theme === 'galerie' && isOn('guide') && film.overview && <AudioGuide film={film} />}
        </div>
        {theme === 'salle' && isOn('muet') && film.overview && <Silent film={film} align="self-start" />}
        {theme === 'videoclub' && isOn('annonce') && film.overview && <Feature film={film} />}
        {theme === 'bibliotheque' && isOn('machine') && film.overview && <Typist film={film} />}
        {theme === 'galaxie' && isOn('generique') && film.overview && <Crawl film={film} />}
        {theme === 'dune' && isOn('voix') && film.overview && <Voice film={film} />}
        {theme === 'terre' && isOn('conte') && film.overview && <Tale film={film} />}
        {theme === 'noel' && isOn('veillee') && film.overview && <Vigil film={film} />}
      </div>
    </header>
  );
}

const Facts = ({ film }: { film: FilmDetail }) => (
  <>
    <p>{[film.year, film.runtimeMinutes && duration(film.runtimeMinutes)].filter(Boolean).join(' · ')}</p>
    {film.directors.length > 0 && <p>De {film.directors.map((d) => d.name).join(', ')}</p>}
    {film.originalTitle && film.originalTitle !== film.title && <p className="text-sm">Titre original : {film.originalTitle}</p>}
    {(film.rating !== null || film.certification) && (
      <dl className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {film.rating !== null && (
          <div className="flex items-baseline gap-1.5">
            <dt>Note TMDB</dt>
            <dd className="font-semibold text-text">
              {film.rating.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} /10
            </dd>
          </div>
        )}
        {film.certification && (
          <div>
            <dt className="sr-only">Âge conseillé</dt>
            <dd className="rounded-md border border-control px-1.5 font-semibold text-text">{ageLabel(film.certification)}</dd>
          </div>
        )}
      </dl>
    )}
  </>
);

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
      className="flex min-h-12 items-center gap-2.5 self-start rounded-xl bg-raised pr-5 pl-4 font-semibold hover:brightness-125">
      <PlayIcon size={22} />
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
    <section aria-label={title} className={`${card} relative flex flex-col gap-4 overflow-hidden pt-6`}>
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-2 ${FORMAT_COLORS[copy.format]}`} />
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
          <h3 className={`${heading} mt-1 border-t border-line pt-4 text-base!`}>Détails du disque</h3>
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
      <section aria-label="Fiche saisie à la main" className="flex max-w-md flex-col gap-1 text-center">
        <Link to={`/films/${film.id}/modifier`} className={secondaryButton}>Modifier la fiche du film</Link>
        <Link to={`/films/${film.id}/relier`} className={textButton}>Relier à TMDB</Link>
      </section>
    );
  return (
    <section aria-label="Source de la fiche" className="flex flex-wrap items-center gap-x-4 border-t border-line pt-4 text-sm text-muted">
      {film.refreshedAt && <p>Fiche TMDB du {new Date(film.refreshedAt).toLocaleDateString('fr-FR', { dateStyle: 'long' })}</p>}
      {refresh.isError && <ErrorMessage error={refresh.error} />}
      <button type="button" className={`${textButton} w-auto!`} disabled={refresh.isPending} onClick={() => refresh.mutate()}>
        {refresh.isPending ? 'Actualisation…' : 'Actualiser depuis TMDB'}
      </button>
    </section>
  );
}
