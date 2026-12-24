import { useState } from 'react';
import { calm, type Effect, isOn, useEffects } from '../effects';
import { shortDate } from '../labels';
import type { Theme } from '../theme';
import { Hologram, ignite } from './Galaxy';

/* Mise en scène des boîtiers, propre à chaque thème. */

type Slip = { borrower: string; loanedOn: string };
type Reveal = (cover: HTMLElement | null) => (() => void) | undefined;

/**
 * Joue l'arrivée d'un boîtier quand il atteint l'écran : `data-<effet>` vaut `attend`, puis `vient`, puis disparaît.
 * Les styles sont dans la feuille du thème.
 */
function reveal(effect: Effect & ('sable' | 'filet' | 'papier' | 'tampon' | 'rayon' | 'affiche' | 'accrochage'), end: 'transitionend' | 'animationend' = 'transitionend'): Reveal {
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
        el.addEventListener(end, () => delete el.dataset[effect], { once: true });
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
export const REVEAL: Partial<Record<Theme, Reveal>> = { salle: reveal('affiche', 'animationend'), videoclub: reveal('tampon'), galerie: reveal('accrochage', 'animationend'), bibliotheque: reveal('rayon', 'animationend'), galaxie: ignite, dune: reveal('sable'), terre: reveal('filet'), noel: reveal('papier') };

/** Ce qui recouvre l'affiche dans un `.cover` : projection, papier cadeau, tampon, ticket, cartel ou fantôme d'un film prêté, ou filet d'or. */
export function Dressing({ theme, loan }: { theme: Theme; loan?: Slip | null }) {
  const loaned = !!loan;
  if (theme === 'galaxie') return loaned && <Hologram />;
  if (theme === 'salle') return <Ticket loan={loan} />;
  if (theme === 'galerie') return <Hanging loan={loan} />;
  if (theme === 'videoclub') return <Stamp loaned={loaned} />;
  if (theme === 'bibliotheque') return <Ghost loan={loan} />;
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

/** Ticket d'un film prêté, au nom de l'emprunteur ; son talon se déchire au moment du prêt. */
function Ticket({ loan }: { loan?: Slip | null }) {
  const isOn = useEffects();
  const fresh = useFresh(!!loan);
  return loan && isOn('affiche') && (
    <span aria-hidden="true" className="ticket" data-neuf={fresh}>
      <span><small>Prêté</small><b>{loan.borrower}</b><u>{shortDate(loan.loanedOn)}</u><i /></span>
    </span>
  );
}

/** Fil qui tient une affiche ou un tableau au mur. */
export const Wire = ({ fresh }: { fresh?: '' }) => (
  <svg viewBox="0 0 100 23" preserveAspectRatio="none" aria-hidden="true" className="wire" data-neuf={fresh}>
    <path d="M14 23 50 2 86 23" vectorEffect="non-scaling-stroke" />
  </svg>
);

/** Affiche au mur ; prêtée, elle laisse son clou et un cartel au nom de l'emprunteur. */
function Hanging({ loan }: { loan?: Slip | null }) {
  const isOn = useEffects();
  const gone = useFresh(!!loan);
  const back = useFresh(!loan);
  if (!isOn('accrochage')) return null;
  if (!loan) return <Wire fresh={back} />;
  return (
    <span aria-hidden="true" className="cartel" data-neuf={gone}>
      <span><b>En prêt</b><u>{loan.borrower}</u><s>{shortDate(loan.loanedOn)}</s></span>
    </span>
  );
}

/** Fantôme d'un film prêté : le carton qui garde sa place en rayon, au nom de l'emprunteur. */
function Ghost({ loan }: { loan?: Slip | null }) {
  const isOn = useEffects();
  const fresh = useFresh(!!loan);
  return loan && isOn('rayon') && (
    <span aria-hidden="true" className="ghost" data-neuf={fresh}>
      <span><strong>SORTI</strong><b>{loan.borrower}</b><em>{shortDate(loan.loanedOn).toUpperCase()}</em></span>
    </span>
  );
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
