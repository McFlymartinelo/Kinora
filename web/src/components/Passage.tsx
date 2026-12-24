import { Component, type ReactNode, type RefObject } from 'react';
import { calm } from '../effects';

/* Passage animé d'une page à l'autre ; chaque thème qui en a un décrit le sien (Galaxy.tsx, Dune.tsx). */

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

export interface Stage {
  move: Move;
  /** Couvre l'écran jusqu'à la fin, et reçoit les appuis tant que `free` n'est pas appelé. */
  veil: HTMLElement;
  /** Copie inerte de la page quittée. */
  copy: HTMLElement;
  page: HTMLElement;
  box: DOMRect;
  now: DOMRect;
  play: (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => Animation;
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

interface PassageProps {
  scene?: Scene;
  path: string;
  type: string;
  page: RefObject<HTMLElement | null>;
  children: ReactNode;
}
type Leaving = Pick<Stage, 'move' | 'copy' | 'box'>;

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
    return { move, box: page.current.getBoundingClientRect(), copy: page.current.cloneNode(true) as HTMLElement };
  }

  override componentDidUpdate(prev: PassageProps, _state: unknown, leaving: Leaving | null) {
    if (prev.path !== this.props.path) this.stop?.();
    // Juste après ce rendu : la position de défilement de la nouvelle page est alors fixée.
    if (leaving) queueMicrotask(() => this.start(leaving));
  }

  override componentWillUnmount() {
    this.stop?.();
  }

  private start({ move, copy, box }: Leaving) {
    const { scene, page: { current: page } } = this.props;
    if (!page || !scene) return;
    const veil = document.createElement('div');
    veil.className = 'passage';
    veil.ariaHidden = 'true';
    copy.inert = true;
    Object.assign(copy.style, { position: 'absolute', margin: '0', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px` });
    veil.append(copy);
    document.body.append(veil);

    const running: Animation[] = [];
    const play: Stage['play'] = (el, frames, options) => {
      const animation = el.animate(frames, { fill: 'both', ...options });
      running.push(animation);
      return animation;
    };
    const free = () => {
      veil.style.pointerEvents = 'none';
    };
    const { end, tidy } = scene.run({ move, veil, copy, page, box, now: page.getBoundingClientRect(), play, free });
    const stop = () => {
      tidy?.();
      for (const animation of running) animation.cancel();
      veil.remove();
      if (this.stop === stop) this.stop = undefined;
    };
    this.stop = stop;
    end.finished.then(stop, () => {});
  }

  override render() {
    return this.props.children;
  }
}
