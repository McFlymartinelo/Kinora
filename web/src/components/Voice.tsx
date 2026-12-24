import type { FilmDetail } from '@kinora/shared';
import { Show } from './Show';
import { Told } from './Told';

/** Le résumé dit mot à mot, dans le thème Dune. */
export const Voice = ({ film }: { film: FilmDetail }) => (
  <Show start="Écouter la Voix" align="self-start" name={`La Voix : ${film.title}`} close="Fermer" className="voice">
    {() => (
      <Told text={film.overview!} className="voice-text">
        <span aria-hidden="true" className="voice-rings"><i /><i /><i /></span>
        <h2 className="font-display">{film.title}</h2>
      </Told>
    )}
  </Show>
);
