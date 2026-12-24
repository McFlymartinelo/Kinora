import { useState } from 'react';
import { calm, type Effect, isOn, useEffects } from '../effects';
import type { Theme } from '../theme';
import { Hologram, ignite } from './Galaxy';

/* Mise en scène des boîtiers dans les thèmes animés. */

type Reveal = (cover: HTMLElement | null) => (() => void) | undefined;

/**
 * Joue l'arrivée d'un boîtier quand il atteint l'écran : `data-<effet>` vaut `attend`, puis `vient`, puis disparaît.
 * Les styles sont dans la feuille du thème.
 */
function reveal(effect: Effect & ('sable' | 'filet' | 'papier' | 'tampon')): Reveal {
  let watcher: IntersectionObserver | undefined;
  return (cover) => {
    if (!cover || !window.IntersectionObserver || !isOn(effect) || calm()) return;
    watcher ??= new IntersectionObserver((entries, observer) => {
      let rank = 0;
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        const el = target as HTMLElement;
        observer.unobserve(el);
        el.style.setProperty('--rang', String(Math.min(rank++, 8)));
        // Une fois arrivé, un film prêté puis rendu change sans attendre son tour.
        el.addEventListener('transitionend', () => delete el.dataset[effect], { once: true });
        el.dataset[effect] = 'vient';
      }
    }, { threshold: 0.1 });
    const observer = watcher;
    cover.dataset[effect] = 'attend';
    observer.observe(cover);
    return () => observer.unobserve(cover);
  };
}

/** À poser en `ref` sur un `.cover`. */
export const REVEAL: Partial<Record<Theme, Reveal>> = { videoclub: reveal('tampon'), galaxie: ignite, dune: reveal('sable'), terre: reveal('filet'), noel: reveal('papier') };

/** Ce qui recouvre l'affiche dans un `.cover` : projection, papier cadeau ou tampon d'un film prêté, ou filet d'or. */
export function Dressing({ theme, loaned }: { theme: Theme; loaned: boolean }) {
  if (theme === 'galaxie') return loaned && <Hologram />;
  if (theme === 'videoclub') return <Stamp loaned={loaned} />;
  if (theme === 'noel') return <Wrapping loaned={loaned} />;
  return theme === 'terre' && <Fillet />;
}

/** Double filet d'or qui se trace ; sans cet effet, univers.css le dessine d'un trait. */
function Fillet() {
  return useEffects()('filet') && (
    <svg viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true" className="fillet pointer-events-none absolute inset-0 size-full">
      <rect x=".5" y=".5" width="99" height="149" rx="2" pathLength="1" strokeWidth="1.4" />
      <rect x="5" y="5" width="90" height="140" pathLength="1" strokeWidth=".9" />
    </svg>
  );
}

/** Pour `data-neuf`, posé quand le prêt vient d'être noté : la mise en scène se joue sous les yeux. */
function useFresh(loaned: boolean) {
  const [already, setAlready] = useState(loaned);
  if (already && !loaned) setAlready(false);
  return already ? undefined : '';
}

/** Tampon sur l'affiche d'un film prêté. */
function Stamp({ loaned }: { loaned: boolean }) {
  const isOn = useEffects();
  const fresh = useFresh(loaned);
  return loaned && isOn('tampon') && <span aria-hidden="true" className="stamped" data-neuf={fresh}><b>LOUÉ</b></span>;
}

/** Papier cadeau d'un film prêté. */
function Wrapping({ loaned }: { loaned: boolean }) {
  const isOn = useEffects();
  const fresh = useFresh(loaned);
  return loaned && isOn('papier') && (
    <span aria-hidden="true" className="pack" data-neuf={fresh}>
      <span className="flap" /><span className="flap" /><i className="tie" /><i className="tie" /><b className="knot" />
    </span>
  );
}
