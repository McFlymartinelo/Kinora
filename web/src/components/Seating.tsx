import { type CSSProperties, useState } from 'react';
import { type Theme, THEMES } from '../theme';
import { WINDOWS } from './Advent';
import { useDeparture } from './Passage';
import { raise } from './Theater';
import { primaryButton } from './ui';

/** Lumière que chaque thème, à l'écran, renvoie sur la salle. */
const GLOWS: Record<Theme, string> = {
  salle: '#8f9bb8', videoclub: '#ffcf33', galerie: '#dfe6ee', bibliotheque: '#c98b50', galaxie: '#5a78ff', noel: '#e2384a', dune: '#f0a24a', terre: '#8fae5a',
};

/** Choix du thème dans Salle obscure : un plan de salle, l'écran montre le thème du fauteuil choisi. */
export function Seating() {
  const [picked, setPicked] = useState<Theme>('salle');
  const [moved, setMoved] = useState(false);
  const { label, hint } = THEMES.find((t) => t.id === picked)!;
  const { leaving, depart } = useDeparture('rideau', (arrive) => raise(label, arrive));
  return (
    <section aria-label="Affichage" className="mx-auto w-full max-w-md" style={{ '--lueur': GLOWS[picked] } as CSSProperties}>
      <div className="screen">
        <div key={picked} aria-hidden="true" className={moved ? 'projected' : ''}>
          <svg viewBox="0 0 80 58" preserveAspectRatio="xMidYMid slice">{WINDOWS[picked].scene}</svg>
        </div>
        <p><b>{label}</b><span>{hint}</span></p>
      </div>
      <div role="radiogroup" aria-label="Thème" className="seats">
        {THEMES.map((t) => (
          <label key={t.id} className="seat">
            <i aria-hidden="true" />
            <input type="radio" name="theme" value={t.id} aria-label={t.label} checked={t.id === picked} disabled={leaving}
              onChange={() => {
                setPicked(t.id);
                setMoved(true);
              }}
              className="absolute top-10 left-1/2 size-1 opacity-0" />
            <span aria-hidden="true">{t.label}</span>
          </label>
        ))}
      </div>
      {picked === 'salle' ? (
        <p className="flex min-h-13 items-center justify-center rounded-xl bg-raised font-semibold text-muted">Ton thème actuel</p>
      ) : (
        <button type="button" className={primaryButton} disabled={leaving} onClick={() => depart(picked)}>
          Prendre cette place<span className="sr-only"> : {label}</span>
        </button>
      )}
    </section>
  );
}
