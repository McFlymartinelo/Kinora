import { type CSSProperties, useState } from 'react';
import { Link } from 'react-router';
import { plural } from '../labels';

interface Genre {
  id: number;
  label: string;
  count: number;
}

/** Le serveur donne au plus huit genres. Places sur les orbites, du genre le plus fourni au moins fourni, dans un cadre de 332 × 340 : ni planètes ni noms ne se touchent. */
const PLACES = [[78, 216], [232, 87], [282, 212], [97, 45], [182, 226], [142, 298], [112, 122], [32, 141]] as const;
const COLORS = ['#3f6fd0', '#d9532f', '#7d5bd6', '#2f8f83', '#d9a13a', '#e58bb0', '#6fc0e8', '#8a8f73'];

/** Les genres en planètes, d'autant plus grosses qu'ils comptent de films. */
export function GenreMap({ genres, films }: { genres: Genre[]; films: number }) {
  const worlds = genres.slice(0, PLACES.length);
  const [picked, setPicked] = useState(worlds[0]!.id);
  const at = Math.max(0, worlds.findIndex((g) => g.id === picked));
  const genre = worlds[at]!;
  const largest = Math.max(...worlds.map((g) => g.count));
  const size = (g: Genre) => 13 + 35 * Math.sqrt(g.count / largest);
  const spot = (i: number, g: Genre) =>
    ({ left: `${PLACES[i]![0] / 3.32}%`, top: `${PLACES[i]![1] / 3.4}%`, '--taille': `${size(g) / 3.32}cqw`, '--sol': COLORS[i] }) as CSSProperties;
  return (
    <section className="mb-9 max-w-md break-inside-avoid">
      <h2 className="font-display text-lg font-bold">Genres</h2>
      <p className="text-sm text-muted">Plus la planète est grosse, plus tu as de films. Un film peut avoir plusieurs genres.</p>
      <div className="genre-map @container relative mx-auto mt-3 aspect-332/340 max-w-96">
        <svg viewBox="0 0 332 340" aria-hidden="true" className="absolute inset-0">
          {[62, 102, 138].map((r) => <circle key={r} cx="166" cy="165" r={r} fill="none" stroke="#3a445e" strokeDasharray="3 5" />)}
          <circle cx="166" cy="165" r="30" fill="#ffe81f22" />
          <circle cx="166" cy="165" r="19" fill="#ffe81f" />
        </svg>
        <svg viewBox="0 0 66 66" aria-hidden="true" className="sight" style={spot(at, genre)}>
          <path d="M2 16V2h14M50 2h14v14M64 50v14H50M16 64H2V50" vectorEffect="non-scaling-stroke" />
        </svg>
        {worlds.map((g, i) => (
          <button key={g.id} type="button" aria-label={`${g.label}, ${plural(g.count, 'film')}`} aria-pressed={i === at} onClick={() => setPicked(g.id)}
            className="world" style={spot(i, g)}>
            <span className="world-ball" />
            <span className="world-name">{g.label}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-surface px-4 py-3">
        <p role="status" className="min-w-0 wrap-anywhere">
          <span className="block font-display text-lg leading-tight font-bold">{genre.label}</span>
          <span className="text-sm text-muted">{plural(genre.count, 'film')} sur {films.toLocaleString('fr-FR')}</span>
        </p>
        <Link to={`/?genre=${genre.id}`} className="flex min-h-11 shrink-0 items-center rounded-xl bg-raised px-4 text-sm font-semibold">Voir les films</Link>
      </div>
    </section>
  );
}
