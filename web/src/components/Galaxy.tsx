import { useEffect, useRef } from 'react';
import { isOn, useEffects } from '../effects';
import { type Scene, wipe } from './Passage';

/* Le mouvement du thème Galaxie : ciel, saut en hyperespace, volet et allumage des sabres. */

/** Vitesse visée par les étoiles : 0 au repos, 1 pendant le saut, négative au retour. */
let throttle = 0;

/** Un saut sans changement de page ; rend de quoi l'interrompre. */
export function warp(arrive: () => void) {
  throttle = 1;
  const timer = setTimeout(() => {
    throttle = 0;
    arrive();
  }, 800);
  return () => {
    clearTimeout(timer);
    throttle = 0;
  };
}

const STARS = 170;
/** Au repos, une image sur deux suffit et ménage la batterie. */
const REST = 30;

export function GalaxySky() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const planet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const pen = el.getContext('2d')!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stars = Array.from({ length: STARS }, () => ({
      x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() * 0.95 + 0.05, phase: Math.random() * 6,
    }));
    let width = 0;
    let height = 0;
    let speed = 0;
    let last = 0;
    let frame = 0;
    let still = false;

    const draw = (time: number) => {
      const warping = Math.abs(speed) > 0.02;
      const scroll = motion.matches || !isOn('ciel') ? 0 : window.scrollY;
      planet.current!.style.transform = `translateY(${-scroll * 0.35}px)`;
      planet.current!.style.opacity = warping ? '0' : '';
      pen.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height * 0.45;
      for (const s of stars) {
        const near = 0.375 / s.z;
        const x = cx + s.x * near * width;
        let y = cy + s.y * near * height;
        // Les étoiles proches suivent plus vite le défilement.
        if (!warping) y = (((y - (scroll * 0.05) / s.z) % height) + height) % height;
        if (x < -50 || x > width + 50 || y < -50 || y > height + 50) continue;
        const alpha = Math.min(1, 0.25 + (1 - s.z) * 0.8) * (0.75 + 0.25 * Math.sin(time / 600 + s.phase));
        if (warping) {
          const far = 0.375 / (s.z + Math.abs(speed) * 0.16);
          pen.strokeStyle = `rgba(${s.phase > 4 ? '140,185,255' : '235,242,255'},${alpha})`;
          pen.lineWidth = 1 + (1 - s.z) * 1.4;
          pen.beginPath();
          pen.moveTo(x, y);
          pen.lineTo(cx + s.x * far * width, cy + s.y * far * height);
          pen.stroke();
        } else {
          pen.fillStyle = `rgba(240,244,255,${alpha})`;
          pen.beginPath();
          pen.arc(x, y, 0.4 + (1 - s.z) * 1.1, 0, 7);
          pen.fill();
        }
      }
    };
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      const resting = !throttle && Math.abs(speed) < 0.02;
      if (resting && time - last < REST) return;
      if (resting && !isOn('ciel')) {
        // Ciel coupé : une seule image, jusqu'au prochain saut.
        if (!still) draw(0);
        still = true;
        last = time;
        return;
      }
      still = false;
      const seconds = Math.min(50, time - last) / 1000;
      last = time;
      speed += (throttle - speed) * Math.min(1, seconds * 9);
      for (const s of stars) {
        s.z -= (0.006 + speed * 1.1) * seconds;
        if (s.z < 0.05) s.z += 0.95;
        if (s.z > 1) s.z -= 0.95;
      }
      draw(time);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      speed = 0;
      if (motion.matches) draw(0);
      else if (!document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    const size = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio);
      width = el.clientWidth;
      height = el.clientHeight;
      el.width = width * ratio;
      el.height = height * ratio;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(last);
    });
    size.observe(el);
    run();
    motion.addEventListener('change', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      motion.removeEventListener('change', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, []);
  return (
    <div aria-hidden="true" className="galaxy-sky pointer-events-none fixed inset-0 -z-1 overflow-hidden">
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <div ref={planet} className="planet absolute rounded-full" />
      <svg viewBox="0 0 92 40" className="fleet absolute top-0 left-0 w-23">
        <path fill="#c9d1e4" d="M92 14 58 8l-8 4v5l8 3zM48 30 26 26l-6 3v3l6 2zM38 6 20 2l-5 2v3l5 2z" />
        <path fill="#7fc4ff" d="M50 12v5L24 15zM20 29v3L2 31zM15 4v3L0 6z" />
      </svg>
    </div>
  );
}

/** Films ouverts d'un saut en hyperespace, onglets séparés par un volet. */
export const galaxyPassage: Scene = {
  allows: (move) => isOn(move === 'onglet' ? 'volet' : 'saut'),
  run(stage) {
    const { move, veil, copy, page, box, now, play, free } = stage;
    if (move === 'onglet') return { end: wipe(stage, { duration: 480, easing: 'cubic-bezier(.5,0,.3,1)' }) };
    const jump = move === 'fiche';
    const hidden = jump ? 540 : 200;
    const centre = (rect: DOMRect) => `50% ${window.innerHeight / 2 - rect.top}px`;
    throttle = jump ? 1 : -0.5;
    play(copy, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: jump ? 'scale(1.25)' : 'scale(.85)' }]
      .map((f) => ({ ...f, transformOrigin: centre(box) })), { duration: jump ? 260 : 180, easing: 'ease-in' });
    if (jump) {
      const flash = document.createElement('div');
      flash.className = 'flash';
      veil.append(flash);
      play(flash, [{ opacity: 0 }, { opacity: 0.5, offset: 0.3 }, { opacity: 0 }], { duration: 380, delay: 420 });
    }
    const timer = setTimeout(() => {
      throttle = 0;
      // Jusqu'ici, le voile évite un appui sur une page encore invisible.
      free();
    }, hidden);
    return {
      end: play(page, [{ opacity: 0, transform: jump ? 'scale(.85)' : 'scale(1.1)' }, { opacity: 1, transform: 'none' }]
        .map((f) => ({ ...f, transformOrigin: centre(now) })), { duration: 300, delay: hidden, easing: 'cubic-bezier(.1,.8,.2,1)' }),
      tidy: () => {
        clearTimeout(timer);
        throttle = 0;
      },
    };
  },
};

let watcher: IntersectionObserver | undefined;
/** Allume le sabre d'un boîtier quand il arrive à l'écran ; à poser en `ref`. Les styles sont dans univers.css. */
export function ignite(cover: HTMLElement | null) {
  if (!cover || !window.IntersectionObserver || !isOn('sabres')) return;
  watcher ??= new IntersectionObserver((entries) => {
    let rank = 0;
    for (const { target, isIntersecting } of entries) {
      const el = target as HTMLElement;
      if (isIntersecting && el.dataset.sabre === 'eteint') el.style.setProperty('--rang', String(Math.min(rank++, 12)));
      // Hors de l'écran, un sabre déjà allumé le reste, mais ne vibre plus.
      el.dataset.sabre = isIntersecting ? 'allume' : el.dataset.sabre === 'eteint' ? 'eteint' : 'repos';
    }
  }, { threshold: 0.6 });
  const observer = watcher;
  cover.dataset.sabre = 'eteint';
  observer.observe(cover);
  return () => observer.unobserve(cover);
}

/** Projection d'un boîtier prêté : cône de lumière et lignes de balayage. */
export function Hologram() {
  return useEffects()('holo') && <span aria-hidden="true" className="hologram pointer-events-none absolute inset-0" />;
}
