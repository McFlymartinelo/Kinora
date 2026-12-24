import { Component, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { calm, type Effect, isOn } from '../effects';
import { setTheme, type Theme } from '../theme';

/* Passage animé d'une page à l'autre ; chaque thème qui en a un décrit le sien (Theater.tsx, Museum.tsx, Club.tsx, Library.tsx, Galaxy.tsx, Dune.tsx, Middle.tsx, Winter.tsx). */

/** Les pages reliées par la navigation principale. */
const TABS = ['/', '/etageres', '/envies', '/prets', '/statistiques', '/reglages'];
const isFilm = (path: string) => /^\/films\/\d+$/.test(path);

export type Move = 'fiche' | 'retour' | 'onglet';
function moveBetween(from: string, to: string, type: string): Move | null {
  if (from === to) return null;
  if (type === 'PUSH' && isFilm(to) && (TABS.includes(from) || isFilm(from))) return 'fiche';
  if (type === 'POP' && isFilm(from) && TABS.includes(to)) return 'retour';
  return TABS.includes(to) && (TABS.includes(from) || isFilm(from)) ? 'onglet' : null;
}

export type Play = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => Animation;
/** Une animation qui ne bouge rien : elle donne l'heure. */
export const STILL: Keyframe[] = [{ outlineOffset: '0px' }, { outlineOffset: '0px' }];

export interface Stage {
  move: Move;
  /** Chemin de la page quittée. */
  from: string;
  /** Couvre l'écran jusqu'à la fin, et reçoit les appuis tant que `free` n'est pas appelé. */
  veil: HTMLElement;
  /** Copie inerte de la page quittée. */
  copy: HTMLElement;
  page: HTMLElement;
  box: DOMRect;
  now: DOMRect;
  play: Play;
  free: () => void;
}
export interface Scene {
  allows: (move: Move) => boolean;
  /** Rend l'animation qui finit la dernière, et de quoi tout remettre en ordre, même en cas d'interruption. */
  run: (stage: Stage) => { end: Animation; tidy?: () => void };
}

/** Une diagonale traverse l'écran et découvre la nouvelle page. */
export function wipe({ copy, page, box, now, play }: Stage, options: KeyframeAnimationOptions) {
  // `edge` va de 0 (à gauche) à 1 (à droite).
  const clip = (rect: DOMRect, edge: number, side: 'left' | 'right') => {
    const slant = window.innerWidth * 0.25;
    const top = -rect.top;
    const bottom = top + window.innerHeight;
    const x = edge * (window.innerWidth + slant) - slant - rect.left;
    const out = side === 'left' ? -2 * window.innerWidth : 3 * window.innerWidth;
    return { clipPath: `polygon(${out}px ${top}px, ${x}px ${top}px, ${x + slant}px ${bottom}px, ${out}px ${bottom}px)` };
  };
  play(copy, [clip(box, 0, 'right'), clip(box, 1, 'right')], options);
  return play(page, [clip(now, 0, 'left'), clip(now, 1, 'left')], options);
}

/** Un voile sur la page, avec les animations qui s'y jouent ; `clear` retire tout. */
function curtain() {
  const veil = document.createElement('div');
  veil.className = 'passage';
  veil.ariaHidden = 'true';
  document.body.append(veil);
  const running: Animation[] = [];
  const play: Play = (el, frames, options) => {
    const animation = el.animate(frames, { fill: 'both', ...options });
    // Une animation interrompue n'est pas une erreur.
    animation.finished.catch(() => {});
    running.push(animation);
    return animation;
  };
  const clear = () => {
    for (const animation of running) animation.cancel();
    veil.remove();
  };
  return { veil, play, clear };
}

/** Copie inerte de la page affichée, à la même place, pour un mouvement où la page elle-même reste cachée. */
export function twin(page: HTMLElement, { left, top, width }: DOMRect) {
  const copy = page.cloneNode(true) as HTMLElement;
  copy.inert = true;
  // Un bouton radio du même nom décocherait celui de la page.
  copy.querySelectorAll('input').forEach((el) => el.removeAttribute('name'));
  Object.assign(copy.style, { position: 'absolute', zIndex: '0', margin: '0', left: `${left}px`, top: `${top}px`, width: `${width}px` });
  return copy;
}

/** Titre du film ouvert, lu sur le lien suivi : la fiche charge peut-être encore. */
export function titleOf(page: HTMLElement, copy: HTMLElement, path: string) {
  const link = copy.querySelector(`a[href="${path}"]`);
  const poster = link?.querySelector('.cover > :first-child');
  return poster?.getAttribute('alt') || (poster ?? link)?.textContent || page.querySelector('h1')?.textContent || 'Kinora';
}

/** Une transition sans changement de page ; rend de quoi l'interrompre avant `arrive`, appelé une fois l'écran couvert. */
export function interlude(stage: (veil: HTMLElement, play: Play, covered: () => void) => Animation, arrive: () => void) {
  const { veil, play, clear } = curtain();
  veil.classList.add('overall');
  // Le voile garde son décor quand la page change de thème.
  veil.dataset.theme = document.documentElement.dataset.theme;
  let arrived = false;
  stage(veil, play, () => {
    arrived = true;
    veil.style.pointerEvents = 'none';
    arrive();
  }).finished.then(clear, () => {});
  return () => {
    if (!arrived) clear();
  };
}

/** Départ vers un autre thème, derrière la transition `cross` si `effect` est allumé. */
export function useDeparture(effect: Effect, cross: (arrive: () => void) => () => void) {
  const [leaving, setLeaving] = useState(false);
  const cancel = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => cancel.current?.(), []);
  const depart = (theme: Theme) => {
    const arrive = () => {
      window.scrollTo(0, 0);
      setTheme(theme);
      // Le bouton de départ disparaît avec la page de l'ancien thème.
      requestAnimationFrame(() => document.querySelector('h1')?.focus());
    };
    if (calm() || !isOn(effect)) return arrive();
    setLeaving(true);
    cancel.current = cross(arrive);
  };
  return { leaving, depart };
}

interface PassageProps {
  scene?: Scene;
  path: string;
  type: string;
  page: RefObject<HTMLElement | null>;
  children: ReactNode;
}
type Leaving = Pick<Stage, 'move' | 'from' | 'copy' | 'box'>;

/**
 * Anime le passage d'une page à l'autre sans retarder la navigation : la nouvelle page est déjà là,
 * une copie inerte de l'ancienne s'efface par-dessus. Seule une classe peut lire la page juste avant son remplacement.
 */
export class Passage extends Component<PassageProps> {
  private stop?: () => void;

  override getSnapshotBeforeUpdate(prev: PassageProps): Leaving | null {
    const { scene, path, type, page } = this.props;
    if (!scene || prev.scene !== scene || !page.current || calm()) return null;
    const move = moveBetween(prev.path, path, type);
    if (!move || !scene.allows(move)) return null;
    return { move, from: prev.path, box: page.current.getBoundingClientRect(), copy: page.current.cloneNode(true) as HTMLElement };
  }

  override componentDidUpdate(prev: PassageProps, _state: unknown, leaving: Leaving | null) {
    if (prev.path !== this.props.path) this.stop?.();
    // Juste après ce rendu : la position de défilement de la nouvelle page est alors fixée.
    if (leaving) queueMicrotask(() => this.start(leaving));
  }

  override componentWillUnmount() {
    this.stop?.();
  }

  private start({ move, from, copy, box }: Leaving) {
    const { scene, page: { current: page } } = this.props;
    if (!page || !scene) return;
    const { veil, play, clear } = curtain();
    copy.inert = true;
    // `zIndex` : rien de la copie ne dépasse de ce qui la recouvre.
    Object.assign(copy.style, { position: 'absolute', zIndex: '0', margin: '0', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px` });
    veil.append(copy);
    const free = () => {
      veil.style.pointerEvents = 'none';
    };
    const { end, tidy } = scene.run({ move, from, veil, copy, page, box, now: page.getBoundingClientRect(), play, free });
    const stop = () => {
      tidy?.();
      clear();
      if (this.stop === stop) this.stop = undefined;
    };
    this.stop = stop;
    end.finished.then(stop, () => {});
  }

  override render() {
    return this.props.children;
  }
}
