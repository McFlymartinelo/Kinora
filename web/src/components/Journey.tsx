import type { CSSProperties, ReactNode } from 'react';
import { useState } from 'react';
import { type Theme, THEMES } from '../theme';
import { passGate } from './Middle';
import { useDeparture } from './Passage';
import { primaryButton } from './ui';

/** Lieu de chaque thème, sur une carte de 352 × 392. `f` : ocre, `w` : clair. */
const PLACES: Record<Theme, { x: number; y: number; icon: ReactNode }> = {
  salle: { x: 62, y: 62, icon: <><path className="f" d="M4 46 16 18 30 8l18 12 10 26z" /><path d="M22 46c0-22 18-22 18 0z" fill="#2b1c0a" /></> },
  videoclub: { x: 178, y: 58, icon: <><path className="w" d="M6 46 14 22 31 8l17 14 8 24z" /><path className="f" d="M22 46l9-38 9 38z" /><path d="M31 8V0l10 4-10 4" /></> },
  galerie: { x: 292, y: 64, icon: <><path className="w" d="M22 46V14h18v32zM18 14h26l-4-8h-4v4h-3V6h-4v4h-3V6h-4zM10 46h42" /><path d="M31 22v7" /></> },
  bibliotheque: { x: 60, y: 186, icon: <><path className="f" d="M8 46V24h46v22z" /><path className="w" d="M4 24 31 6l27 18z" /><path d="M16 30v16M22 30v16M29 30v16M38 46V32h9v14" /></> },
  galaxie: { x: 294, y: 194, icon: <><path className="f" d="M12 46 31 20l19 26z" /><path className="w" d="M31 0l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" /><path d="M10 14v4M8 16h4M52 10v4M50 12h4" /></> },
  noel: { x: 178, y: 180, icon: <><path className="f" d="M31 4 42 22h-5l9 14H16l9-14h-5zM12 24l7 14H5zM50 24l7 14H43z" /><path d="M31 36v10M12 38v8M50 38v8" /></> },
  dune: { x: 88, y: 314, icon: <><circle className="w" cx="44" cy="14" r="7" /><path className="f" d="M2 46c10-22 20-22 30-6 8-12 18-10 26 6z" /><path d="M14 30c6 4 8 10 8 16M44 36c4 3 5 6 5 10" /></> },
  terre: { x: 242, y: 318, icon: <><path className="f" d="M2 46 18 16l10 17L41 4l19 42z" /><path className="w" d="M18 16l-6 11 6-3 6 2zM41 4l-7 14 7-4 7 3z" /></> },
};

/** Choix du thème dans Terre du Milieu : chaque thème est un lieu sur une vieille carte. */
export function Journey() {
  const [picked, setPicked] = useState<Theme>('terre');
  const { leaving, depart } = useDeparture('porte', passGate);
  const { label, hint } = THEMES.find((t) => t.id === picked)!;
  return (
    <section aria-label="Affichage" className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Thème" className="old-map @container relative mx-auto aspect-352/392 w-full max-w-md">
        <svg viewBox="0 0 352 392" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full">
          <path fill="none" stroke="#7a5a2c" strokeWidth="1.3" opacity=".75"
            d="M12 14h328v364H12zM0 118c40 14 62-8 96 6s60 24 84 4 60-20 88-6 60 4 84-6M120 128c-8 40 14 60 0 100s-50 40-60 70 4 60-10 94M124 128c-6 40 18 60 4 102s-50 40-60 70 4 60-10 92M150 262l7-12 7 12M166 268l7-14 7 14M156 280l6-10 6 10M318 262l6-12 6 12M330 274l6-12 6 12" />
          <g transform="translate(314 352) scale(.85)" stroke="#7a5a2c" fill="#cda85c">
            <circle r="16" fill="none" />
            <path d="M0-22 4-4 22 0 4 4 0 22-4 4-22 0-4-4z" />
          </g>
          {picked !== 'terre' && <Route key={picked} to={picked} />}
        </svg>
        {THEMES.map((t) => (
          <label key={t.id} className="place" style={{ left: `${PLACES[t.id].x / 3.52}%`, top: `${PLACES[t.id].y / 3.92}%` } as CSSProperties}>
            <input type="radio" name="theme" value={t.id} aria-label={t.label} checked={t.id === picked} disabled={leaving} onChange={() => setPicked(t.id)}
              className="absolute top-7.5 left-1/2 size-1 opacity-0" />
            <svg viewBox="0 0 62 54" aria-hidden="true">
              {PLACES[t.id].icon}
              <ellipse className="here" cx="31" cy="28" rx="37" ry="28" />
            </svg>
            <span aria-hidden="true">{t.label}</span>
          </label>
        ))}
      </div>
      <p className="text-center text-sm text-muted">{hint}</p>
      {picked === 'terre' ? (
        <p className="flex min-h-13 items-center justify-center rounded-xl bg-raised font-semibold text-muted">Tu es ici</p>
      ) : (
        <button type="button" className={primaryButton} disabled={leaving} onClick={() => depart(picked)}>
          Prendre la route<span className="sr-only"> : {label}</span>
        </button>
      )}
    </section>
  );
}

/** La route en pointillé se dévoile sous un masque qui avance. */
function Route({ to }: { to: Theme }) {
  const from = PLACES.terre;
  const { x, y } = PLACES[to];
  // Elle s'arrête sous le nom du lieu, qui tient parfois sur deux lignes.
  const end = y + (to === 'galaxie' ? 56 : 42);
  // Le virage évite les lieux en chemin : Noël est juste entre Terre du Milieu et Salle obscure.
  const [dx, dy] = to === 'salle' ? [-48, 52] : [x < 200 ? 30 : -34, 8];
  const d = `M${from.x - 14} ${from.y - 26}Q${(from.x + x) / 2 + dx} ${(from.y + y) / 2 + dy} ${x} ${end}`;
  return (
    <>
      <mask id="route" maskUnits="userSpaceOnUse" x="0" y="0" width="352" height="392"><path className="route-reveal" d={d} pathLength="1" /></mask>
      <path className="route" d={d} mask="url(#route)" />
    </>
  );
}
