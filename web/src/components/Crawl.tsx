import type { FilmDetail } from '@kinora/shared';
import type { CSSProperties } from 'react';
import { Show } from './Show';

/** Résumé du film en générique de début, dans le thème Galaxie. */
export function Crawl({ film }: { film: FilmDetail }) {
  // Un long résumé défile plus longtemps, pour garder la même vitesse de lecture.
  const seconds = Math.round(22 + film.overview!.length / 18);
  return (
    <Show start="Lancer le générique" align="self-center" name={`Générique de ${film.title}`} close="Passer" className="crawl">
      {(end) => (
        <>
          <p className="crawl-ago" aria-hidden="true">Il y a peu de temps, sur une étagère toute proche…</p>
          <div className="crawl-plane">
            <div className="crawl-text" style={{ '--duree': `${seconds}s` } as CSSProperties} onAnimationEnd={end}>
              <h2>{film.title}</h2>
              {film.overview!.split(/\n+/).map((text, i) => <p key={i}>{text}</p>)}
              {film.directors.length > 0 && <p className="text-center!">Un film de {film.directors.map((d) => d.name).join(', ')}</p>}
            </div>
          </div>
        </>
      )}
    </Show>
  );
}
