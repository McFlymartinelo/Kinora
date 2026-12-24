import { useEffect, useRef } from 'react';
import { calm } from '../effects';

/* Outils communs aux décors animés : toile d'écran, particules et marques sous les appuis. */

export type Pen = CanvasRenderingContext2D;

/** Toile à la taille de l'écran, dessinée en pixels de page. */
export function fit(canvas: HTMLCanvasElement) {
  const ratio = Math.min(2, window.devicePixelRatio);
  const { innerWidth: width, innerHeight: height } = window;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const pen = canvas.getContext('2d')!;
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { pen, width, height };
}

/** Une image sur deux suffit, et ménage la batterie. */
const REST = 30;
/** Défilement, en pixels, qui mène `light` de 0 à 1. */
const REACH = 110;

interface Props {
  className: string;
  /** Variable CSS donnée au décor du haut de page, de 0 (en haut) à 1 (après un peu de défilement). */
  light?: `--${string}`;
  /** Prépare les particules et rend de quoi dessiner une image ; à définir hors du composant. */
  start: () => (pen: Pen, width: number, height: number, seconds: number, time: number) => void;
}

/** Particules devant la page, en pause en arrière-plan et absentes si les animations sont réduites. */
export function Weather({ className, light, start }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const draw = start();
    let { pen, width, height } = fit(ref.current!);
    let frame = 0;
    let last = 0;

    let sky: HTMLElement | null = null;
    let shown = 0;
    const follow = () => {
      if (!light) return;
      const scene = document.querySelector<HTMLElement>('main :is(.page-head, .film-scene)');
      const level = motion.matches ? 0 : Math.min(1, Math.max(0, window.scrollY) / REACH);
      if (scene === sky && level === shown) return;
      sky = scene;
      shown = level;
      sky?.style.setProperty(light, level.toFixed(3));
    };
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      if (time - last < REST) return;
      const seconds = Math.min(100, time - last) / 1000;
      last = time;
      follow();
      pen.clearRect(0, 0, width, height);
      draw(pen, width, height, seconds, time);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      pen.clearRect(0, 0, width, height);
      follow();
      if (!motion.matches && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const resize = () => {
      ({ pen, width, height } = fit(ref.current!));
    };
    run();
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', resize);
    motion.addEventListener('change', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      cancelAnimationFrame(frame);
      if (light) sky?.style.removeProperty(light);
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', resize);
      motion.removeEventListener('change', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, [light, start]);
  return <canvas ref={ref} aria-hidden="true" className={`${className} pointer-events-none fixed inset-0 z-5 size-full`} />;
}

type Mark = (className: string, frames: Keyframe[], options: KeyframeAnimationOptions) => void;

/** Laisse une marque passagère là où l'on appuie ; `mark` est à définir hors du composant. */
export function Taps({ mark }: { mark: (add: Mark) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tap = (e: MouseEvent) => {
      // `detail` vaut 0 quand l'appui vient du clavier.
      if (!e.detail || calm()) return;
      mark((className, frames, options) => {
        const spot = document.createElement('i');
        spot.className = className;
        spot.style.left = `${e.clientX}px`;
        spot.style.top = `${e.clientY}px`;
        ref.current!.append(spot);
        spot.animate(frames, { fill: 'both', ...options }).finished.then(() => spot.remove(), () => {});
      });
    };
    // Dès la capture : un élément qui disparaît avec l'appui laisse quand même sa marque.
    window.addEventListener('click', tap, true);
    return () => window.removeEventListener('click', tap, true);
  }, [mark]);
  return <div ref={ref} aria-hidden="true" className="taps pointer-events-none fixed inset-0 z-5 overflow-hidden" />;
}
