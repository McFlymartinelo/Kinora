import type { ComponentType, CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { Advent } from '../components/Advent';
import { Cabinet } from '../components/Cabinet';
import { Channels } from '../components/Channels';
import { Cockpit, Plans } from '../components/Cockpit';
import { EffectsPanel } from '../components/EffectsPanel';
import { TmdbLogo } from '../components/icons';
import { Journey } from '../components/Journey';
import { Seating } from '../components/Seating';
import { Sietch } from '../components/Sietch';
import { Transfer } from '../components/Transfer';
import { PageTitle } from '../components/ui';
import { isLively, type LivelyTheme } from '../effects';
import { setTheme, type Theme, THEMES, useTheme } from '../theme';

/** Choix du thème propre aux thèmes animés. */
const PICKERS: Record<LivelyTheme, ComponentType> = { salle: Seating, videoclub: Channels, bibliotheque: Cabinet, galaxie: Cockpit, dune: Sietch, terre: Journey, noel: Advent };

export function Settings() {
  const me = useQuery({ queryKey: ['me'], queryFn: api.me });
  const theme = useTheme();
  const Picker = isLively(theme) ? PICKERS[theme] : undefined;
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageTitle>Réglages</PageTitle>
      {Picker && <Picker />}
      {isLively(theme) && <EffectsPanel theme={theme} />}
      {me.data?.email && (
        <p className="flex flex-wrap items-center justify-between gap-x-4 rounded-2xl bg-surface px-5 py-3 text-muted">
          Connecté avec {me.data.email}
          {me.data.account ? (
            <button type="button" className="flex min-h-11 items-center font-semibold text-accent"
              onClick={() => api.logout().then(() => window.location.replace('/se-connecter'))}>
              Se déconnecter
            </button>
          ) : (
            <a href="/cdn-cgi/access/logout" className="flex min-h-11 items-center font-semibold text-accent">Se déconnecter</a>
          )}
        </p>
      )}
      {!Picker && <ThemePicker />}
      <Transfer picture={theme === 'galaxie' && <Plans />} />
      <section className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
        <h2 className="font-display text-lg font-bold">À propos</h2>
        <p>Kinora, catalogue personnel de films physiques.</p>
        <p>
          Les fiches et les affiches viennent de TMDB.
        </p>
        <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" className="self-start">
          <TmdbLogo />
        </a>
        <p lang="en" className="text-sm text-muted">
          This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.
        </p>
      </section>
    </div>
  );
}

function ThemePicker() {
  const current = useTheme();
  return (
    <fieldset className="rounded-2xl bg-surface p-5">
      <legend className="float-left mb-1 w-full font-display text-lg font-bold">Affichage</legend>
      <p className="clear-both text-sm text-muted">Choisis ton thème. Il s'applique tout de suite, sur cet appareil seulement.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {THEMES.map((t) => (
          <label key={t.id}
            className="flex cursor-pointer flex-col gap-2 rounded-xl border-2 border-line p-2.5 has-checked:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <Preview theme={t.id} />
            <span className="flex items-start gap-2">
              <input type="radio" name="theme" value={t.id} checked={t.id === current} onChange={() => setTheme(t.id)}
                aria-describedby={`theme-${t.id}`} className="mt-1 size-4 shrink-0 accent-accent outline-none" />
              <span className="min-w-0 text-sm leading-snug font-semibold">{t.label}</span>
            </span>
            <span id={`theme-${t.id}`} className="text-xs text-muted">{t.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const COVERS = ['#f0744a', '#2f7f98', '#5b3aa0', '#d8a52e', '#b5304a', '#2f6b52'];
const FORMATS = ['bluray', 'uhd4k', 'dvd'];

/** Petit écran dessiné avec les vraies couleurs du thème. */
function Preview({ theme }: { theme: Theme }) {
  const covers = theme === 'salle' ? COVERS.slice(0, 3) : COVERS;
  return (
    // Le décor de `--band` se réduit à la taille de l'aperçu.
    <span data-theme={theme} aria-hidden="true" style={{ '--relief': '1rem', '--astre': '0.75rem', '--garde': '0.5rem' } as CSSProperties}
      className="flex aspect-2/3 flex-col overflow-hidden rounded-md bg-bg ring-1 ring-black/15">
      <span className="h-[15%] shrink-0" style={{ background: 'var(--band)' }} />
      {theme === 'salle' && <span className="-mt-[22%] flex-1 bg-linear-to-b from-[#f0744a] to-black" />}
      <span className="grid grid-cols-3 gap-x-1.5 gap-y-2 p-2">
        {covers.map((color, i) => (
          <span key={color} className={theme === 'bibliotheque' ? '-mx-1 border-b-4 border-[#c98b50] px-1' : ''}>
            <span data-format={FORMATS[i % 3]} className={`cover relative block aspect-2/3 ${theme === 'videoclub' ? 'rounded-md' : 'rounded-xs'}`} style={{ background: color }} />
          </span>
        ))}
      </span>
      <span className="mx-auto mt-auto mb-2 h-1.5 w-8 shrink-0 rounded-full bg-accent" />
    </span>
  );
}
