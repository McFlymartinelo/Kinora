import type { ComponentType } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { Advent } from '../components/Advent';
import { Cabinet } from '../components/Cabinet';
import { Channels } from '../components/Channels';
import { Cockpit, Plans } from '../components/Cockpit';
import { EffectsPanel } from '../components/EffectsPanel';
import { TmdbLogo } from '../components/icons';
import { Floorplan } from '../components/Floorplan';
import { Journey } from '../components/Journey';
import { Seating } from '../components/Seating';
import { Sietch } from '../components/Sietch';
import { Transfer } from '../components/Transfer';
import { PageTitle } from '../components/ui';
import { type Theme, useTheme } from '../theme';

/** Chaque thème a sa façon de choisir le suivant. */
const PICKERS: Record<Theme, ComponentType> = { salle: Seating, videoclub: Channels, galerie: Floorplan, bibliotheque: Cabinet, galaxie: Cockpit, dune: Sietch, terre: Journey, noel: Advent };

export function Settings() {
  const me = useQuery({ queryKey: ['me'], queryFn: api.me });
  const theme = useTheme();
  const Picker = PICKERS[theme];
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageTitle>Réglages</PageTitle>
      <Picker />
      <EffectsPanel theme={theme} />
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
