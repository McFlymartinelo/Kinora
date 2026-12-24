import type { FilmDetail } from '@kinora/shared';
import { type CSSProperties, Fragment, useRef } from 'react';
import { Show } from './Show';

/** Le résumé dit mot à mot, dans le thème Dune. */
export const Voice = ({ film }: { film: FilmDetail }) => (
  <Show start="Écouter la Voix" align="self-start" name={`La Voix : ${film.title}`} close="Fermer" className="voice">
    {() => <Words film={film} />}
  </Show>
);

function Words({ film }: { film: FilmDetail }) {
  // Le texte suit la Voix, jusqu'à ce qu'on le fasse défiler soi-même.
  const following = useRef(true);
  const release = () => {
    following.current = false;
  };
  let beat = 0;
  return (
    <div className="voice-text" onWheel={release} onTouchMove={release}
      onAnimationStart={(e) => following.current && (e.target as Element).scrollIntoView({ block: 'nearest', behavior: 'smooth' })}>
      <span aria-hidden="true" className="voice-rings"><i /><i /><i /></span>
      <h2 className="font-display">{film.title}</h2>
      {film.overview!.split(/\n+/).map((text, i) => {
        beat += 3;
        return (
          <p key={i}>
            {text.trim().split(/\s+/).map((word, j) => (
              <Fragment key={j}><span className="word" style={{ '--rang': beat++ } as CSSProperties}>{word}</span>{' '}</Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
