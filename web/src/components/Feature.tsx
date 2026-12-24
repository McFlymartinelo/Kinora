import type { FilmDetail } from '@kinora/shared';
import { type CSSProperties, useState } from 'react';
import { calm } from '../effects';
import { Show } from './Show';

/** Le résumé monté en bande-annonce, dans le thème Vidéoclub. */
export const Feature = ({ film }: { film: FilmDetail }) => (
  <Show start="Résumé en bande-annonce" align="self-center" name={`Résumé en bande-annonce : ${film.title}`} close="Fermer" className="feature">
    {() => (
      <>
        <div className="feature-text" tabIndex={0}>
          <h2 className="font-display">{film.title}</h2>
          {film.overview!.split(/\n+/).map((part, i) => <p key={i}>{part}</p>)}
        </div>
        <Cards text={film.overview!} />
      </>
    )}
  </Show>
);

/** Le résumé en cartons de trois ou quatre mots, sans enjamber une phrase ; un long résumé en met plus sur chacun. */
function cut(text: string) {
  const size = Math.max(3.4, text.split(/\s+/).length / 28);
  return text.replace(/([.!?…])\s+/g, '$1\n').split(/\n+/).filter(Boolean).flatMap((sentence) => {
    const words = sentence.trim().split(/\s+/);
    const count = Math.ceil(words.length / size);
    const at = (i: number) => Math.round((i * words.length) / count);
    return Array.from({ length: count }, (_, i) => words.slice(at(i), at(i + 1)).join(' '));
  });
}

/** Décompte puis cartons, devant le texte entier ; tout s'efface à la fin. */
function Cards({ text }: { text: string }) {
  const [cards] = useState(() => cut(text));
  const [at, setAt] = useState(calm() ? cards.length : -3);
  if (at >= cards.length) return null;
  const next = () => setAt(at + 1);
  return (
    <div aria-hidden="true" className="reel" style={{ '--cartons': cards.length } as CSSProperties}>
      {at < 0
        ? <div key={at} className="leader" onAnimationEnd={next}><span>{-at}</span></div>
        : <div key={at} className={`card card-${at % 5}`}><span className={`slam-${at % 4}`} onAnimationEnd={next}>{cards[at]}</span></div>}
      <i className="reel-time" />
    </div>
  );
}
