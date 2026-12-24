import type { CSSProperties } from 'react';
import { useEffects } from '../effects';

/** Faisceau du projecteur, derrière les textes de la Salle obscure ; `Theater.tsx` le balance. */
export const Beam = () => useEffects()('public') && <span aria-hidden="true" className="beam"><i /><b /></span>;

/** Coiffures vues de dos : chignon, casquette, cheveux longs, courts ou bouclés. */
const HEADS = {
  bun: 'M24 26a16 18 0 0 1 32 0v8a16 16 0 0 1-32 0zM31 6a9 9 0 0 1 18 0 9 9 0 0 1-18 0z',
  short: 'M23 27a17 19 0 0 1 34 0v7a17 16 0 0 1-34 0z',
  long: 'M22 24q0-18 18-18t18 18l4 26H18z',
  cap: 'M24 26a16 18 0 0 1 32 0v8a16 16 0 0 1-32 0zM20 20Q22 4 40 4t20 16l6 3-6 2H20z',
  curly: 'M20 24q-3-10 5-13 4-9 14-8 12-3 17 7 8 4 4 14l-3 12a17 14 0 0 1-34 0z',
};
const ROW = ['curly', 'short', 'cap', 'long', 'short', 'bun', 'curly', 'long', 'cap', 'short', 'bun', 'long', 'curly', 'short', 'cap'] as const;
/** Celui qui tient le pop-corn. */
const HUNGRY = 6;

/** Le public, au pied de l'image. Chaque tête est un dessin à part, déplacé d'un bloc. */
export function Crowd() {
  return useEffects()('public') && (
    <div aria-hidden="true" className="crowd bleed">
      {ROW.map((head, i) => (
        <span key={i} style={{ '--allure': `${2.6 + (i % 3) * 0.7}s`, '--avance': `${i * -0.8}s` } as CSSProperties}>
          <svg viewBox="0 0 80 72">
            <path d={HEADS[head]} />
            <path d="M4 74Q6 48 30 46h20q24 2 26 28z" />
            {i === HUNGRY && <path d="M56 22h24l-4 30H60z" fill="#b3152a" />}
          </svg>
          {i === HUNGRY && <><i /><i /><i /></>}
        </span>
      ))}
    </div>
  );
}
