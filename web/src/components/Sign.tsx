import type { CSSProperties } from 'react';
import { useEffects } from '../effects';

/** Formes des années 90 : place en pour cent, puis en pixels depuis le haut, et vitesse au défilement. */
const SHAPES = [
  { x: 64, y: 20, speed: 0.35, shape: <circle r="15" fill="#ff7a59" /> },
  { x: 44, y: 108, speed: 0.6, shape: <path d="M-24 0q6-12 12 0t12 0 12 0 12 0" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" /> },
  { x: 93, y: 98, speed: 0.5, shape: <path d="M0-18 17 13h-34z" fill="none" stroke="#7b2ff2" strokeWidth="6" strokeLinejoin="round" /> },
  { x: 78, y: 134, speed: 0.8, shape: <><path d="M-13-13h26v26h-26z" fill="#fff" /><path d="M-13-5h26M-13 4h26" stroke="#ff7a59" strokeWidth="4" /></> },
  { x: 36, y: 8, speed: 0.45, shape: <path d="M-13 0h26M0-13v26" stroke="#fff" strokeWidth="7" strokeLinecap="round" /> },
  { x: 12, y: 142, speed: 0.7, shape: <path d="M-16 0a16 16 0 0 1 32 0z" fill="#ff7a59" /> },
];

/** Ampoules le long d'un bandeau jaune du Vidéoclub, dont elles suivent l'arrondi ; `line` : sans les formes. */
export function Sign({ line }: { line?: boolean }) {
  if (!useEffects()('enseigne')) return null;
  const edge = { width: '100%', height: '200%', y: '-100%', rx: line ? 0 : 32, fill: 'none', strokeLinecap: 'round' } as const;
  // Chaque dessin bouge d'un bloc : animer l'intérieur d'un SVG le ferait recalculer à chaque image.
  return (
    <span aria-hidden="true" className={`sign ${line ? 'sign-line' : ''}`}>
      {!line && (
        <span className="shapes">
          {SHAPES.map(({ x, y, speed, shape }, i) => (
            <span key={i} className="drift" style={{ left: `${x}%`, top: y, '--vitesse': speed } as CSSProperties}>
              <svg viewBox="-28 -28 56 56" className="bob" style={{ '--rang': i } as CSSProperties}>{shape}</svg>
            </span>
          ))}
        </span>
      )}
      {/* Des tirets de longueur nulle aux bouts ronds : une ampoule tous les 27 pixels, une sur trois allumée. */}
      <svg className="lamps">
        <rect {...edge} stroke="#23124f" strokeWidth="14" strokeDasharray="0 27" />
        <rect {...edge} stroke="#fff" strokeWidth="10" strokeDasharray="0 27" />
      </svg>
      {[0, 1, 2].map((i) => (
        <svg key={i} className="lamps lit" style={{ '--rang': i } as CSSProperties}>
          <rect {...edge} stroke="#ff5a7866" strokeWidth="22" strokeDasharray="0 81" strokeDashoffset={-27 * i} />
          <rect {...edge} stroke="#d2203c" strokeWidth="10" strokeDasharray="0 81" strokeDashoffset={-27 * i} />
        </svg>
      ))}
    </span>
  );
}
