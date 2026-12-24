import { type CSSProperties, useRef, useState } from 'react';
import { calm } from '../effects';
import { type Theme, THEMES } from '../theme';
import { WINDOWS } from './Advent';
import { Wire } from './Cover';
import { enter } from './Museum';
import { useDeparture } from './Passage';
import { primaryButton } from './ui';

/** Sol et encre de chaque salle, une fois choisie. */
const ROOMS: Record<Theme, [string, string]> = {
  salle: ['#000', '#fff'], videoclub: ['#ffcf33', '#14171c'], galerie: ['#0b6b4b', '#fff'], bibliotheque: ['#4a2913', '#fff'],
  galaxie: ['#05060b', '#ffe81f'], noel: ['#a31a2a', '#fff'], dune: ['#f4c07a', '#14171c'], terre: ['#111a1d', '#ecbf55'],
};
const rank = (theme: Theme) => THEMES.findIndex((t) => t.id === theme);
/** Repère « vous êtes ici », en pour cent du plan ; `corridor` : au milieu du couloir, devant la salle. */
const spot = (theme: Theme, corridor = false) => {
  const i = rank(theme);
  return `translate(${((i % 4) + 0.5) * 25}%, ${corridor ? 50 : i < 4 ? 32 : 68}%)`;
};

/** Choix du thème dans Galerie claire : un plan de musée ; le tableau montre la salle choisie. */
export function Floorplan() {
  const [picked, setPicked] = useState<Theme>('galerie');
  const [moved, setMoved] = useState(false);
  const here = useRef<HTMLSpanElement>(null);
  const { label, hint } = THEMES.find((t) => t.id === picked)!;
  const { leaving, depart } = useDeparture('salles', (arrive) => enter(label, arrive));
  const walk = (to: Theme) => {
    if (!calm()) {
      here.current?.animate([{ transform: spot(picked) }, { transform: spot(picked, true), offset: 0.25 }, { transform: spot(to, true), offset: 0.75 }, { transform: spot(to) }],
        { duration: 640, easing: 'ease-in-out' });
      setMoved(true);
    }
    setPicked(to);
  };
  return (
    <section aria-label="Affichage" className="mx-auto w-full max-w-md">
      <div className="painting">
        <div key={picked} aria-hidden="true" className={moved ? 'rehung' : ''}>
          <Wire />
          <svg viewBox="0 4 80 54" preserveAspectRatio="xMidYMid slice">{WINDOWS[picked].scene}</svg>
        </div>
        <p><b>{label}</b><span className="block text-sm text-muted">{hint}</span></p>
      </div>
      <div role="radiogroup" aria-label="Thème" className="floorplan">
        {THEMES.map((t) => (
          <label key={t.id} className="room-spot" style={{ '--sol': ROOMS[t.id][0], '--encre': ROOMS[t.id][1] } as CSSProperties}>
            <input type="radio" name="theme" value={t.id} aria-label={t.label} checked={t.id === picked} disabled={leaving}
              onChange={() => walk(t.id)} className="absolute top-1/2 left-1/2 size-1 opacity-0" />
            <span aria-hidden="true">{t.label}</span>
          </label>
        ))}
        <span ref={here} aria-hidden="true" className="here" style={{ transform: spot(picked) }}><i /></span>
      </div>
      {picked === 'galerie' ? (
        <p className="flex min-h-13 items-center justify-center rounded-xl bg-raised font-semibold text-muted">Ton thème actuel</p>
      ) : (
        <button type="button" className={primaryButton} disabled={leaving} onClick={() => depart(picked)}>
          Entrer dans cette salle<span className="sr-only"> : {label}</span>
        </button>
      )}
    </section>
  );
}
