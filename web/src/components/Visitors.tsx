import { type CSSProperties, useState } from 'react';
import { useEffects } from '../effects';
import { useTheme } from '../theme';

/** Heure de la page : le décor reprend là où il en était quand on change de page, ou sur une copie. */
export const clock = () => `${-Math.round(performance.now())}ms`;

function useScenery() {
  const shown = useTheme() === 'galerie';
  const isOn = useEffects();
  const [since] = useState(clock);
  return { shown: shown && isOn('verriere'), since };
}

/** Lumière de la verrière sur le mur de Galerie claire, derrière les textes ; `Museum.tsx` la déplace. */
export function Skylight() {
  const { shown, since } = useScenery();
  return shown && <span aria-hidden="true" className="skylight" style={{ '--heure': since } as CSSProperties}><i><b /></i></span>;
}

/** Tenue de chaque visiteur : manteau, cheveux, peau, jambes ; `--pas` et `--avance` règlent la promenade, `left` la place. */
const CROWD = [
  { coat: '#d92b2b', hair: '#2b2320', skin: '#f0c8a4', legs: '#2c3440', at: '9%' },
  { coat: '#f2c230', hair: '#14171c', skin: '#8a5a3a', legs: '#4d5663', pace: 17, ahead: 5 },
  { coat: '#2456a8', hair: '#6b3f22', skin: '#c98f64', legs: '#14171c', at: '62%', bag: true },
  { coat: '#0b6b4b', hair: '#c9ced6', skin: '#f0c8a4', legs: '#14171c', pace: 25, ahead: 15, back: true },
] as const;

/** Des visiteurs au pied du mur. Chaque membre est un dessin à part, déplacé d'un bloc. */
export function Visitors() {
  const { shown, since } = useScenery();
  return shown && (
    <div aria-hidden="true" className="visitors" style={{ '--heure': since } as CSSProperties}>
      {CROWD.map((v, i) => (
        <span key={i} className={'at' in v ? 'idle' : 'back' in v ? 'walk back' : 'walk'}
          style={('at' in v ? { left: v.at } : { '--pas': `${v.pace}s`, '--avance': `${-v.ahead}s` }) as CSSProperties}>
          <span className="body">
            <svg viewBox="0 0 8 27" className="leg" fill={v.legs}><path d="M1 0h6L6 26H-1z" /></svg>
            <svg viewBox="0 0 8 27" className="leg" fill={v.legs}><path d="M1 0h6l2 26H2z" /></svg>
            <svg viewBox="0 0 44 80" className="coat">
              <path d="M12 56 15 27q7-6 14 0l3 29q-10 4-20 0z" fill={v.coat} />
              {'bag' in v && <path d="M27 38h9v11h-9z" fill="#f2c230" />}
            </svg>
            <svg viewBox="0 0 18 22" className="face">
              <path d="M6 13h6v9H6z" fill={v.skin} />
              <circle cx="9" cy="9" r="7.5" fill={v.skin} />
              <path d="M1 10Q0 0 9 0t8 10q-5-5-8-4-4 1-5 8z" fill={v.hair} />
            </svg>
          </span>
        </span>
      ))}
    </div>
  );
}
