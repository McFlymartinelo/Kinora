import { type CSSProperties, useState } from 'react';
import { Link } from 'react-router';
import { plural } from '../labels';
import type { Theme } from '../theme';

interface Genre {
  id: number;
  label: string;
  count: number;
}
interface MapProps {
  /** Du plus fourni au moins fourni ; le serveur en donne au plus huit. */
  genres: Genre[];
  at: number;
  pick: (id: number) => void;
}

/** Fauteuils de la rangée la plus pleine. */
const SEATS = 13;
const perSeat = (genres: Genre[]) => Math.max(1, Math.ceil(genres[0]!.count / SEATS));

const MAPS = {
  salle: { Map: Stalls, note: 'Plus la rangée est pleine, plus tu as de films.' },
  videoclub: { Map: Pile, note: 'Plus la cassette est épaisse, plus tu as de films.' },
  galerie: { Map: Composition, note: 'Plus la surface est grande, plus tu as de films.' },
  bibliotheque: { Map: Books, note: 'Plus le livre est grand, plus tu as de films.' },
  galaxie: { Map: Worlds, note: 'Plus la planète est grosse, plus tu as de films.' },
  dune: { Map: Dunes, note: 'Plus la dune est haute, plus tu as de films.' },
  terre: { Map: Tree, note: 'Plus le feuillage est large, plus tu as de films.' },
  noel: { Map: Fir, note: 'Plus la boule est grosse, plus tu as de films.' },
};

/** Les genres en paysage : rangées de fauteuils, tableau abstrait, cassettes, livres, planètes, dunes, arbre ou sapin, selon le thème. */
export function GenreMap({ theme, genres, films }: { theme: Theme; genres: Genre[]; films: number }) {
  const shown = genres.slice(0, 8);
  const [picked, setPicked] = useState(shown[0]!.id);
  const at = Math.max(0, shown.findIndex((g) => g.id === picked));
  const genre = shown[at]!;
  const { Map, note } = MAPS[theme];
  const heading = (
    <>
      <h2 className="font-display text-lg font-bold">Genres</h2>
      <p className="text-sm text-muted">{note} Un film peut avoir plusieurs genres.</p>
    </>
  );
  // Dans la salle, le genre choisi est à l'écran, devant les fauteuils.
  if (theme === 'salle')
    return (
      <section className="mb-9 max-w-md break-inside-avoid">
        {heading}
        <div className="genre-screen">
          <p role="status"><span className="genre-name">{genre.label}</span> {plural(genre.count, 'film')} sur {films.toLocaleString('fr-FR')}</p>
          <Link to={`/?genre=${genre.id}`}>Voir les films</Link>
        </div>
        <Map genres={shown} at={at} pick={setPicked} />
      </section>
    );
  return (
    <section className="mb-9 max-w-md break-inside-avoid">
      {heading}
      <Map genres={shown} at={at} pick={setPicked} />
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

const button = (g: Genre, pressed: boolean, pick: MapProps['pick']) => ({
  type: 'button' as const, 'aria-label': `${g.label}, ${plural(g.count, 'film')}`, 'aria-pressed': pressed, onClick: () => pick(g.id),
});

/** Une rangée par genre, la plus pleine au premier plan. */
function Stalls({ genres, at, pick }: MapProps) {
  const films = perSeat(genres);
  return (
    <div className="stalls">
      {genres.map((g, i) => ({ g, i })).reverse().map(({ g, i }, row) => (
        <button key={g.id} {...button(g, i === at, pick)} className="stall text-muted"
          style={{ '--rang': row, '--large': `${97.6 - i * 4.8}%` } as CSSProperties}>
          <span>{Array.from({ length: Math.max(1, Math.round(g.count / films)) }, (_, k) => <i key={k} style={{ '--place': k } as CSSProperties} />)}</span>
          <span className="stall-name" data-nombre={g.count.toLocaleString('fr-FR')}>{g.label}</span>
        </button>
      ))}
    </div>
  );
}

const PAINTS = [['#d92b2b', '#fff'], ['#1f4fa8', '#fff'], ['#f2c230', '#14171c'], ['#fff', '#14171c'], ['#14171c', '#fff'], ['#d5dae1', '#14171c'], ['#0b6b4b', '#fff'], ['#fff', '#14171c']] as const;
/** Hauteur du tableau pour une largeur de 100, comme dans galerie.css. */
const CANVAS = 124;
interface Patch {
  rank: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Partage le cadre en deux parts égales, puis chaque part de même, jusqu'à un genre par rectangle. */
function split(sizes: number[], ranks: number[], left: number, top: number, width: number, height: number): Patch[] {
  if (ranks.length < 2) return ranks.map((rank) => ({ rank, left, top, width, height }));
  const sum = (part: number[]) => part.reduce((total, rank) => total + sizes[rank]!, 0);
  const half = sum(ranks) / 2;
  let cut = 1;
  while (cut < ranks.length - 1 && Math.abs(sum(ranks.slice(0, cut + 1)) - half) < Math.abs(sum(ranks.slice(0, cut)) - half)) cut++;
  const [first, second] = [ranks.slice(0, cut), ranks.slice(cut)];
  const share = sum(first) / (2 * half);
  // Des rectangles un peu larges : les noms y tiennent mieux.
  return width * 0.75 > height
    ? [...split(sizes, first, left, top, width * share, height), ...split(sizes, second, left + width * share, top, width * (1 - share), height)]
    : [...split(sizes, first, left, top, width, height * share), ...split(sizes, second, left, top + height * share, width, height * (1 - share))];
}

/** Un tableau abstrait, un rectangle par genre. */
function Composition({ genres, at, pick }: MapProps) {
  // Une part fixe garde assez de place au nom des genres peu fournis.
  const sizes = genres.map((g) => genres[0]!.count * 0.4 + g.count);
  return (
    <div className="composition">
      {split(sizes, genres.map((_, i) => i), 0, 0, 100, CANVAS).map(({ rank, left, top, width, height }) => {
        const g = genres[rank]!;
        return (
          <button key={g.id} {...button(g, rank === at, pick)} className="patch"
            style={{ left: `${left}%`, top: `${top / (CANVAS / 100)}%`, width: `${width}%`, height: `${height / (CANVAS / 100)}%`, '--rang': rank, '--teinte': PAINTS[rank]![0], '--encre': PAINTS[rank]![1] } as CSSProperties}>
            <span className="patch-name" data-nombre={g.count.toLocaleString('fr-FR')}>{g.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Couleur de chaque cassette, et décalage dans la pile en pour cent. */
const SPINES = [['#e0254b', 3], ['#ff7a59', 0], ['#1268d4', 6], ['#7b2ff2', 2], ['#0b8a5f', 7], ['#ffb300', 1], ['#e85fae', 5], ['#5a6b8a', 3]] as const;

/** Une pile de cassettes, la plus épaisse en bas. */
function Pile({ genres, at, pick }: MapProps) {
  const largest = Math.max(...genres.map((g) => g.count));
  return (
    <div className="pile mt-4">
      {genres.map((g, i) => (
        <button key={g.id} {...button(g, i === at, pick)} className="spine"
          style={{ '--rang': i, '--epaisseur': `${44 + (28 * g.count) / largest}px`, '--rayure': SPINES[i]![0], '--ecart': `${SPINES[i]![1]}%` } as CSSProperties}>
          <span className="spine-label" data-nombre={g.count.toLocaleString('fr-FR')}><span>{g.label}</span></span>
        </button>
      )).reverse()}
    </div>
  );
}

const CLOTHS = ['#8e2c1c', '#1f5a4a', '#27406e', '#7a5a16', '#5b2f66', '#a3552a', '#2f6b78', '#4a4f2a'];

/** Des livres sur deux étagères, les plus grands au milieu. */
function Books({ genres, at, pick }: MapProps) {
  const largest = Math.max(...genres.map((g) => g.count));
  const rows = [genres.slice(0, 4), genres.slice(4)].filter((r) => r.length > 0);
  return (
    <div className="mt-3 max-lg:-mx-5">
      {rows.map((row, r) => (
        <div key={r} className="book-row">
          {row.map((g, i) => ({ g, rank: r * 4 + i, column: COLUMNS[row.length - 1]![i]! })).sort((a, b) => a.column - b.column).map(({ g, rank }) => (
            <button key={g.id} {...button(g, rank === at, pick)} className="book"
              style={{ '--rang': rank, '--toile': CLOTHS[rank], '--hauteur': `${138 + (66 * g.count) / largest}px`, '--epaisseur': `${46 + (30 * g.count) / largest}px` } as CSSProperties}>
              <span className="book-title"><span>{g.label}</span></span>
              <span className="book-count" data-nombre={g.count.toLocaleString('fr-FR')} />
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Places sur les orbites, dans un cadre de 332 × 340 : ni planètes ni noms ne se touchent. */
const PLACES = [[78, 216], [232, 87], [282, 212], [97, 45], [182, 226], [142, 298], [112, 122], [32, 141]] as const;
const COLORS = ['#3f6fd0', '#d9532f', '#7d5bd6', '#2f8f83', '#d9a13a', '#e58bb0', '#6fc0e8', '#8a8f73'];

function Worlds({ genres, at, pick }: MapProps) {
  const largest = Math.max(...genres.map((g) => g.count));
  const size = (g: Genre) => 13 + 35 * Math.sqrt(g.count / largest);
  const spot = (i: number, g: Genre) =>
    ({ left: `${PLACES[i]![0] / 3.32}%`, top: `${PLACES[i]![1] / 3.4}%`, '--taille': `${size(g) / 3.32}cqw`, '--sol': COLORS[i] }) as CSSProperties;
  return (
    <div className="genre-map @container relative mx-auto mt-3 aspect-332/340 max-w-96">
      <svg viewBox="0 0 332 340" aria-hidden="true" className="absolute inset-0">
        {[62, 102, 138].map((r) => <circle key={r} cx="166" cy="165" r={r} fill="none" stroke="#3a445e" strokeDasharray="3 5" />)}
        <circle cx="166" cy="165" r="30" fill="#ffe81f22" />
        <circle cx="166" cy="165" r="19" fill="#ffe81f" />
      </svg>
      <svg viewBox="0 0 66 66" aria-hidden="true" className="sight" style={spot(at, genres[at]!)}>
        <path d="M2 16V2h14M50 2h14v14M64 50v14H50M16 64H2V50" vectorEffect="non-scaling-stroke" />
      </svg>
      {genres.map((g, i) => (
        <button key={g.id} {...button(g, i === at, pick)} className="world" style={spot(i, g)}>
          <span className="world-ball" />
          <span className="world-name">{g.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Colonnes d'une rangée de dunes, du genre le plus fourni au moins fourni : les plus hautes au milieu. */
const COLUMNS = [[0], [0, 1], [1, 0, 2], [1, 2, 0, 3]];
const SUNNY = ['#d58445', '#dc9150', '#cf7b3c', '#e09a59'];
const SHADY = ['#b9602a', '#c06a30', '#b45c28', '#c67637'];

function Dunes({ genres, at, pick }: MapProps) {
  const largest = Math.max(...genres.map((g) => g.count));
  const rows = [genres.slice(0, 4), genres.slice(4)].filter((r) => r.length > 0);
  const frame = rows.length > 1 ? 348 : 186;
  // Un cadre large de 352 ; le nom et le drapeau tiennent au-dessus de chaque crête.
  const dunes = rows.map((row, r) =>
    row.map((g, i) => {
      const height = 12 + (92 * g.count) / largest;
      return { g, rank: r * 4 + i, x: ((COLUMNS[row.length - 1]![i]! + 0.5) * 352) / row.length, foot: 160 + r * 170 + 22, top: 160 + r * 170 - height, height };
    }));
  return (
    <div className="erg relative mt-3 overflow-hidden max-lg:-mx-5" style={{ aspectRatio: `352 / ${frame}` }}>
      <svg viewBox={`0 0 352 ${frame}`} aria-hidden="true" className="absolute inset-0 size-full">
        {dunes.map((row, r) => (
          <g key={r}>
            {row.map(({ g, rank, x, foot, top, height }) => {
              const slope = `M${x} ${top}C${x + 20} ${top + height * 0.4} ${x + 48} ${foot - 16} ${x + 90} ${foot}`;
              return (
                <g key={g.id}>
                  <path fill={SUNNY[rank % 4]} d={`${slope}V${frame}H${x - 86}V${foot}C${x - 50} ${foot - 22} ${x - 24} ${top} ${x} ${top}z`} />
                  <path fill={SHADY[rank % 4]} d={`${slope}H${x - 8}C${x + 14} ${foot - 22 - height * 0.3} ${x + 4} ${top + height * 0.3} ${x} ${top}z`} />
                </g>
              );
            })}
            <path fill="#e3a868" d={`M0 ${172 + r * 170}q90 -10 180 0t172 -3v180H0z`} />
          </g>
        ))}
      </svg>
      {dunes.flat().map(({ g, rank, x, top }) => (
        <button key={g.id} {...button(g, rank === at, pick)} className="dune" style={{ left: `${x / 3.52}%`, top: `${(top / frame) * 100}%` }}>
          <span className="dune-name">{g.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Feuillages dans un cadre de 332 × 420, et la branche qui porte chacun : ni feuilles ni noms ne se touchent. */
const BOUGHS = [
  { x: 166, y: 46, leaf: '#5f8a4e', wood: 'M166 200V60', width: 13 },
  { x: 58, y: 100, leaf: '#7d9a4a', wood: 'M165 262C150 190 106 160 58 104', width: 9 },
  { x: 274, y: 100, leaf: '#4f7f58', wood: 'M167 262C184 190 226 160 274 104', width: 9 },
  { x: 166, y: 160, leaf: '#8aa354', wood: 'M166 220V170', width: 13 },
  { x: 58, y: 214, leaf: '#6b9150', wood: 'M165 336C150 280 104 252 58 218', width: 8 },
  { x: 274, y: 214, leaf: '#a59a45', wood: 'M167 336C184 280 230 252 274 218', width: 8 },
  { x: 104, y: 324, leaf: '#547a4c', wood: 'M165 386C156 350 130 338 104 326', width: 6 },
  { x: 228, y: 324, leaf: '#b98f3c', wood: 'M167 386C178 350 204 338 228 326', width: 6 },
] as const;

function Tree({ genres, at, pick }: MapProps) {
  const largest = Math.max(...genres.map((g) => g.count));
  const size = (g: Genre) => 10 + 26 * Math.sqrt(g.count / largest);
  return (
    <div className="@container relative mx-auto mt-3 aspect-332/420 max-w-96">
      <svg viewBox="0 0 332 420" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
        <g fill="none" stroke="#6b5234" strokeLinecap="round">
          <path d="M166 418C160 350 170 290 166 210" strokeWidth="17" />
          <path d="M160 404C140 408 128 413 112 415M172 404C192 408 206 413 220 415" strokeWidth="9" />
          {genres.map((g, i) => <path key={g.id} d={BOUGHS[i]!.wood} strokeWidth={BOUGHS[i]!.width} />)}
        </g>
        {genres.map((g, i) => {
          const { x, y, leaf } = BOUGHS[i]!;
          const r = size(g);
          return (
            <g key={g.id} className="crown" fill={leaf} style={{ '--rang': i } as CSSProperties}>
              <circle cx={x} cy={y} r={r * 0.7} />
              {Array.from({ length: 7 }, (_, k) => {
                const [dx, dy] = [Math.cos(k * 0.898 + i) * r, Math.sin(k * 0.898 + i) * r];
                return (
                  <g key={k}>
                    <circle cx={x + dx * 0.48} cy={y + dy * 0.48} r={r * (k % 2 ? 0.46 : 0.52)} />
                    <circle cx={x + dx * 0.43 - r * 0.1} cy={y + dy * 0.43 - r * 0.14} r={r * 0.23} fill="#fff" opacity=".13" />
                  </g>
                );
              })}
            </g>
          );
        })}
        <circle cx={BOUGHS[at]!.x} cy={BOUGHS[at]!.y} r={size(genres[at]!) + 5} fill="none" stroke="#ecbf55" strokeWidth="3" />
      </svg>
      {genres.map((g, i) => (
        <button key={g.id} {...button(g, i === at, pick)} className="bough"
          style={{ left: `${BOUGHS[i]!.x / 3.32}%`, top: `${BOUGHS[i]!.y / 4.2}%`, '--rayon': `${size(g) / 3.32}cqw` } as CSSProperties}>
          <span className="bough-name">{g.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Boules dans un cadre de 332 × 440, la plus grosse en bas : ni boules ni noms ne se touchent. */
const BAUBLES = [
  { x: 166, y: 338, color: '#e2384a' }, { x: 60, y: 314, color: '#ffd166' }, { x: 272, y: 314, color: '#7fd0ff' }, { x: 84, y: 232, color: '#f4f7fb' },
  { x: 248, y: 232, color: '#ff8b5e' }, { x: 100, y: 150, color: '#d98cff' }, { x: 232, y: 150, color: '#ffd166' }, { x: 166, y: 70, color: '#e2384a' },
] as const;
const LAMPS = [[166, 126], [166, 160], [140, 196], [196, 190], [166, 218], [124, 280], [166, 262], [208, 276], [166, 296], [112, 330], [222, 326]] as const;
const LIGHTS = ['#ffd166', '#ff6b5e', '#7fd0ff', '#8be28b'];

function Fir({ genres, at, pick }: MapProps) {
  const largest = Math.max(...genres.map((g) => g.count));
  const size = (g: Genre) => 8 + 18 * Math.sqrt(g.count / largest);
  return (
    <div className="@container relative mx-auto mt-3 aspect-332/440 max-w-96">
      <svg viewBox="0 0 332 440" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
        <path d="M144 390h44v30h-44z" fill="#5a3520" />
        <path d="M112 414h108l-10 26h-88z" fill="#a31a2a" />
        <path d="M166 230 8 380q22 24 46 8 22 20 46 6 22 16 44 4 22 12 44 0 22 12 44-4 24 14 46-6 22 14 46-8z" fill="#17674a" />
        <path d="M166 140 30 278q22 20 46 6 22 18 46 4 20 14 44 2 24 12 44-2 24 14 46-4 24 14 46-6z" fill="#1d7a57" />
        <path d="M166 20 62 188q18 18 38 6 20 14 38 2 14 10 28 0 14 10 28 0 18 12 38-2 20 12 38-6z" fill="#249166" />
        <g fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round">
          <path d="M12 379q20 20 42 6 22 20 46 6 22 16 44 4 22 12 44 0 22 12 44-4 24 14 46-6 22 14 42-6" />
          <path d="M34 277q20 18 42 4 22 18 46 4 20 14 44 2 24 12 44-2 24 14 46-4 22 14 42-4" />
        </g>
        <path d="M108 128q58 16 134 6M76 204q90 26 192-10M44 290q116 34 250-4" fill="none" stroke="#08251c" strokeWidth="2" />
        {LAMPS.map(([x, y], i) => (
          <circle key={i} className="lamp" cx={x} cy={y} r="4.5" fill={LIGHTS[i % 4]} style={{ '--rang': i % 4 } as CSSProperties} />
        ))}
        <path d="M166 0l6 14 15 1-11 10 3 15-13-8-13 8 3-15-11-10 15-1z" fill="#ffd166" stroke="#fff3c9" strokeWidth="1.5" />
        {genres.map((g, i) => {
          const { x, y, color } = BAUBLES[i]!;
          const r = size(g);
          return (
            <g key={g.id} className="bauble" style={{ '--rang': i } as CSSProperties}>
              <path d={`M${x} ${y - r - 11}v8`} stroke="#ffe6a6" strokeWidth="2" />
              <path d={`M${x - 5} ${y - r - 5}h10v7h-10z`} fill="#e8b445" />
              <circle cx={x} cy={y} r={r} fill={color} />
              <path d={`M${x - r * 0.97} ${y + r * 0.1}Q${x} ${y + r * 0.55} ${x + r * 0.97} ${y + r * 0.1}`} fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth={r * 0.16} />
              <path d={`M${x - r * 0.7} ${y + r * 0.7}A${r} ${r} 0 0 0 ${x + r} ${y}Q${x + r * 0.5} ${y + r * 0.6} ${x - r * 0.7} ${y + r * 0.7}`} opacity=".2" />
              <ellipse cx={x - r * 0.36} cy={y - r * 0.42} rx={r * 0.24} ry={r * 0.16} fill="#fff" opacity=".8" transform={`rotate(-35 ${x - r * 0.36} ${y - r * 0.42})`} />
            </g>
          );
        })}
        <circle cx={BAUBLES[at]!.x} cy={BAUBLES[at]!.y} r={size(genres[at]!) + 5} fill="none" stroke="#fff" strokeWidth="3" />
      </svg>
      {genres.map((g, i) => (
        <button key={g.id} {...button(g, i === at, pick)} className="bauble-spot"
          style={{ left: `${BAUBLES[i]!.x / 3.32}%`, top: `${BAUBLES[i]!.y / 4.4}%`, '--rayon': `${size(g) / 3.32}cqw` } as CSSProperties}>
          <span className="bauble-name">{g.label}</span>
        </button>
      ))}
    </div>
  );
}
