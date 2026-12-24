import { useQuery } from '@tanstack/react-query';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { FORMAT_COLORS } from '../components/CopyTile';
import { GenreMap } from '../components/GenreMap';
import { ErrorMessage, Loading, PageTitle, primaryButton, secondaryButton } from '../components/ui';
import { isLively, type LivelyTheme } from '../effects';
import { FORMAT_LABELS } from '../labels';
import { useTheme } from '../theme';

const FORMAT_FILTERS = { uhd4k: '4k', bluray: 'bluray', dvd: 'dvd' } as const;

function watchTime(minutes: number): string {
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h` : `${Math.floor(hours / 24)} j ${hours % 24} h`;
}

export function StatsPage() {
  const { data, error, refetch } = useQuery({ queryKey: ['stats'], queryFn: api.stats });
  const theme = useTheme();
  return (
    <div className="flex flex-col gap-8">
      <PageTitle>Statistiques</PageTitle>
      {error && (
        <ErrorMessage error={error}>
          <button type="button" className={secondaryButton} onClick={() => refetch()}>Réessayer</button>
        </ErrorMessage>
      )}
      {!data && !error && <Loading />}
      {data && data.copies === 0 && (
        <div className="flex flex-col gap-5 py-10 text-center">
          <p className="text-muted">Les chiffres apparaîtront avec ton premier film.</p>
          <Link to="/scanner" className={primaryButton}>Ajouter un film</Link>
        </div>
      )}
      {data && data.copies > 0 && (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-12">
            <Tile label={data.copies > 1 ? 'Exemplaires' : 'Exemplaire'}>{data.copies.toLocaleString('fr-FR')}</Tile>
            <Tile label={data.films > 1 ? 'Films différents' : 'Film'}>{data.films.toLocaleString('fr-FR')}</Tile>
            {data.minutes > 0 && <Tile label="Pour tout regarder">{watchTime(data.minutes)}</Tile>}
            {data.averageRating !== null && (
              <Tile label="Note TMDB moyenne">{data.averageRating.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</Tile>
            )}
            <Tile label={data.steelbooks > 1 ? 'Steelbooks' : 'Steelbook'}>{data.steelbooks.toLocaleString('fr-FR')}</Tile>
          </dl>
          <div className="gap-10 lg:columns-2">
          <Bars title="Formats" unit="exemplaire" rows={data.formats.map((f) => ({ label: FORMAT_LABELS[f.format], count: f.count, format: f.format, color: FORMAT_COLORS[f.format], to: `/?filtre=${FORMAT_FILTERS[f.format]}` }))} />
          {isLively(theme) && data.genres.length > 0
            ? <GenreMap theme={theme} genres={data.genres} films={data.films} />
            : <Bars title="Genres" note="Un film peut en avoir plusieurs." unit="film" rows={data.genres.map((g) => ({ ...g, to: `/?genre=${g.id}` }))} />}
          <Bars title="Décennies" unit="film" rows={data.decades} />
          <Bars title="Réalisation" unit="film" rows={data.directors.map((d) => ({ ...d, to: `/?${new URLSearchParams({ q: d.label })}` }))} />
          </div>
        </>
      )}
    </div>
  );
}

const Tile = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col-reverse justify-end">
    <dt className="mt-0.5 text-sm text-muted">{label}</dt>
    <dd className="font-display text-3xl font-bold lg:text-4xl">{children}</dd>
  </div>
);

/** Forme des barres dans les thèmes animés : faisceaux, pellicules, crayons, sabres, canaux, flèches ou sucres d'orge. */
const DRAWN: Record<LivelyTheme, string> = { salle: 'stat-ray', videoclub: 'stat-film', bibliotheque: 'stat-pencil', galaxie: 'stat-blade', dune: 'stat-canal', terre: 'stat-arrow', noel: 'stat-cane' };

/** Une couleur neutre, sauf pour les formats, qui gardent celle de leur bandeau ; chaque barre porte son nom et sa valeur en toutes lettres. */
function Bars({ title, note, unit, rows }: {
  title: string; note?: string; unit: string; rows: { label: string; count: number; to?: string; color?: string; format?: string }[];
}) {
  const theme = useTheme();
  const drawn = isLively(theme) ? DRAWN[theme] : null;
  if (rows.length === 0) return null;
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <section className="mb-9 break-inside-avoid">
      <h2 className="font-display text-lg font-bold">{title}</h2>
      {note && <p className="text-sm text-muted">{note}</p>}
      <ul className="mt-1.5">
        {rows.map(({ label, count, to, format, color = 'bg-control group-hover:bg-accent' }, i) => {
          const content = (
            <>
              <span className="flex justify-between gap-3 text-sm">
                <span className="min-w-0 wrap-anywhere">{label}</span>
                <span className="shrink-0 font-semibold tabular-nums">{count.toLocaleString('fr-FR')}<span className="sr-only"> {unit}{count > 1 && 's'}</span></span>
              </span>
              {drawn
                ? <span aria-hidden="true" data-format={format} className={drawn} style={{ '--part': count / max, '--rang': i } as CSSProperties} />
                : <span aria-hidden="true" className={`h-2.5 rounded-xs ${color}`} style={{ width: `max(4px, ${(count / max) * 100}%)` }} />}
            </>
          );
          const box = 'group flex min-h-11 flex-col justify-center gap-1.5 py-1';
          return <li key={label}>{to ? <Link to={to} className={box}>{content}</Link> : <div className={box}>{content}</div>}</li>;
        })}
      </ul>
    </section>
  );
}
