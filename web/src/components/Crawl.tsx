import type { FilmDetail } from '@kinora/shared';
import { type CSSProperties, type RefObject, useEffect, useRef, useState } from 'react';

/** Résumé du film en générique de début, dans le thème Galaxie. */
export function Crawl({ film }: { film: FilmDetail }) {
  const [playing, setPlaying] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={opener} type="button" onClick={() => setPlaying(true)}
        className="mx-auto mt-5 flex min-h-12 items-center rounded-xl bg-accent px-6 font-semibold text-on-accent hover:brightness-110">
        Lancer le générique
      </button>
      {playing && <Show film={film} opener={opener} onClose={() => setPlaying(false)} />}
    </>
  );
}

function Show({ film, opener, onClose }: { film: FilmDetail; opener: RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => {
      dialog.close();
      // Le navigateur ne peut pas rendre le focus à un bouton encore masqué par le générique.
      opener.current?.focus({ preventScroll: true });
    };
  }, [opener]);
  // Un long résumé défile plus longtemps, pour garder la même vitesse de lecture.
  const seconds = Math.round(22 + film.overview!.length / 18);
  return (
    <dialog ref={ref} aria-label={`Générique de ${film.title}`} className="crawl" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <button type="button" onClick={onClose}
        className="absolute top-[calc(1rem+env(safe-area-inset-top))] right-4 z-1 min-h-11 rounded-xl bg-raised px-4 text-sm font-semibold">Passer</button>
      <p className="crawl-ago" aria-hidden="true">Il y a peu de temps, sur une étagère toute proche…</p>
      <div className="crawl-plane">
        <div className="crawl-text" style={{ '--duree': `${seconds}s` } as CSSProperties} onAnimationEnd={onClose}>
          <h2>{film.title}</h2>
          {film.overview!.split(/\n+/).map((text, i) => <p key={i}>{text}</p>)}
          {film.directors.length > 0 && <p className="text-center!">Un film de {film.directors.map((d) => d.name).join(', ')}</p>}
        </div>
      </div>
    </dialog>
  );
}
