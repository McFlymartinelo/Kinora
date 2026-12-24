import type { FilmDetail } from '@kinora/shared';
import { type CSSProperties, useState } from 'react';
import { calm } from '../effects';
import { Show } from './Show';

/** Le résumé en cartons de film muet, dans le thème Salle obscure. */
export const Silent = ({ film, align }: { film: FilmDetail; align: 'self-start' | 'self-center' }) => (
  <Show start="Résumé en film muet" align={align} name={`Film muet : ${film.title}`} close="Fermer" className="silent">
    {() => (
      <>
        <div className="silent-text" tabIndex={0}>
          <h2>{film.title}</h2>
          {film.overview!.split(/\n+/).map((part, i) => <p key={i}>{part}</p>)}
        </div>
        <Intertitles title={film.title} text={film.overview!} />
      </>
    )}
  </Show>
);

/** Une phrase par carton ; une phrase trop longue pour un petit écran en prend plusieurs. */
function cut(text: string) {
  return text.replace(/([.!?…])\s+/g, '$1\n').split(/\n+/).map((s) => s.trim()).filter(Boolean).flatMap((sentence) => {
    const words = sentence.split(/\s+/);
    const count = Math.ceil(sentence.length / 90);
    const at = (i: number) => Math.round((i * words.length) / count);
    return Array.from({ length: count }, (_, i) => words.slice(at(i), at(i + 1)).join(' '));
  });
}

/** Décompte puis cartons, devant le texte entier ; tout s'efface à la fin. */
function Intertitles({ title, text }: { title: string; text: string }) {
  const [cards] = useState(() => [title, ...cut(text), 'Fin']);
  const [at, setAt] = useState(calm() ? cards.length : -3);
  if (at >= cards.length) return null;
  const next = () => setAt(at + 1);
  // Un long résumé passe plus vite.
  const pace = Math.min(36, 15_000 / text.length);
  return (
    <div aria-hidden="true" className="silent-reel">
      {at < 0 ? (
        <div key={at} className="countdown" onAnimationEnd={next}><span>{-at}</span></div>
      ) : (
        <div key={at} className="intertitle" onAnimationEnd={next}
          style={{ '--duree': `${Math.round(1100 + cards[at]!.length * pace)}ms`, '--corps': at === 0 || at === cards.length - 1 ? '2.5rem' : undefined } as CSSProperties}>
          <Flourish />
          <p>{cards[at]}</p>
          <Flourish />
        </div>
      )}
      <span className="scratches"><i /><i /><i /></span>
    </div>
  );
}

const Flourish = () => (
  <svg viewBox="0 0 150 34">
    <path d="M75 30C60 4 34 2 30 16s16 14 14 2M75 30c15-26 41-28 45-14s-16 14-14 2M2 30h40M108 30h40" />
    <circle cx="75" cy="12" r="4" />
  </svg>
);
