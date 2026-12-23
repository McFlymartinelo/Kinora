import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { TmdbLogo } from '../components/icons';
import { Transfer } from '../components/Transfer';
import { PageTitle } from '../components/ui';

export function Settings() {
  const me = useQuery({ queryKey: ['me'], queryFn: api.me });
  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <PageTitle>Réglages</PageTitle>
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
      <Transfer />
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
