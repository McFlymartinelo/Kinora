import type { FilmDetail } from '@kinora/shared';
import { useRef } from 'react';
import { Show } from './Show';
import { Told } from './Told';

/** Le résumé écrit à la plume sur un parchemin, dans le thème Terre du Milieu. */
export const Tale = ({ film }: { film: FilmDetail }) => (
  <Show start="Lire le Conte" align="self-start" name={`Le Conte : ${film.title}`} close="Fermer" className="tale">
    {() => <Parchment film={film} />}
  </Show>
);

function Parchment({ film }: { film: FilmDetail }) {
  const quill = useRef<SVGSVGElement>(null);
  const write = (word: Element) => {
    const { right, bottom } = word.getBoundingClientRect();
    const sheet = word.closest('.sheet')!.getBoundingClientRect();
    const { style } = quill.current!;
    // La pointe de la plume est en bas à gauche du dessin.
    style.transform = `translate(${right}px, ${bottom - 64}px)`;
    // Elle s'en va avec le dernier mot, ou quand le lecteur a fait défiler ailleurs.
    const last = word === [...word.closest('.sheet')!.querySelectorAll('.word')].at(-1);
    style.opacity = !last && bottom > sheet.top && bottom < sheet.bottom ? '1' : '0';
  };
  return (
    <>
      <div className="parchment">
        <span aria-hidden="true" className="rod" />
        <Told text={film.overview!} className="sheet" framed initial onWord={write}>
          <h2 className="font-display">{film.title}</h2>
        </Told>
        <span aria-hidden="true" className="rod" />
      </div>
      <svg ref={quill} viewBox="0 0 44 60" aria-hidden="true" className="quill">
        <path d="M3 58 16 34C16 14 30 4 42 1c1 16-6 32-22 36z" fill="#f4ead0" stroke="#5b3a1c" />
        <path d="M3 58 38 6" stroke="#5b3a1c" fill="none" />
      </svg>
    </>
  );
}
