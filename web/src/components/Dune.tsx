import { useEffect, useRef } from 'react';
import { calm, isOn, useEffects } from '../effects';
import { type Scene, wipe } from './Passage';

/* Le mouvement du thème Dune : vent, couchant, ondes, ver des sables, rafale et films qui émergent. */

const LIGHT = '#fff3d8';
const DARK = '#8a4a1c';
const between = (min: number, max: number) => min + Math.random() * (max - min);
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Toile à la taille de l'écran, dessinée en pixels de page. */
function fit(canvas: HTMLCanvasElement) {
  const ratio = Math.min(2, window.devicePixelRatio);
  const { innerWidth: width, innerHeight: height } = window;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const pen = canvas.getContext('2d')!;
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { pen, width, height };
}

export function Desert() {
  const on = useEffects();
  return (
    <>
      {on('vent') && <Wind />}
      {on('onde') && <Ripples />}
    </>
  );
}

/** Le vent se dessine une image sur deux, pour ménager la batterie. */
const REST = 30;
/** Défilement, en pixels, qui mène du plein jour au couchant. */
const DUSK = 110;

function Wind() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let { pen, width, height } = fit(ref.current!);
    let frame = 0;
    let last = 0;
    const grains = Array.from({ length: 110 }, () => ({
      x: Math.random(), y: Math.random(), speed: between(35, 120), length: between(4, 17), phase: between(0, 6), color: Math.random() < 0.35 ? DARK : LIGHT,
    }));

    // Le soleil descend quand on fait défiler ; le décor est dans dune.css.
    let sky: HTMLElement | null = null;
    let shown = 0;
    const dusk = () => {
      const scene = document.querySelector<HTMLElement>('main :is(.page-head, .film-scene)');
      const level = motion.matches ? 0 : Math.min(1, Math.max(0, window.scrollY) / DUSK);
      if (scene === sky && level === shown) return;
      sky = scene;
      shown = level;
      sky?.style.setProperty('--soir', level.toFixed(3));
    };
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      if (time - last < REST) return;
      const seconds = Math.min(100, time - last) / 1000;
      last = time;
      dusk();
      const gust = 1 + 0.7 * Math.sin(time / 2000);
      pen.clearRect(0, 0, width, height);
      pen.lineWidth = 1.3;
      pen.lineCap = 'round';
      pen.globalAlpha = 0.42;
      // Autant de sable à surface égale, du téléphone à l'ordinateur.
      for (const s of grains.slice(0, Math.round((width * height) / 7600))) {
        s.x += (s.speed * gust * seconds) / width;
        if (s.x > 1.05) {
          s.x = -0.05;
          s.y = Math.random();
        }
        const x = s.x * width;
        const y = s.y * height + Math.sin(time / 700 + s.phase + x / 80) * 12;
        pen.strokeStyle = s.color;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x - s.length * gust, y + 1.5);
        pen.stroke();
      }
    };
    const run = () => {
      cancelAnimationFrame(frame);
      pen.clearRect(0, 0, width, height);
      dusk();
      if (!motion.matches && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const resize = () => {
      ({ pen, width, height } = fit(ref.current!));
    };
    run();
    window.addEventListener('scroll', dusk, { passive: true });
    window.addEventListener('resize', resize);
    motion.addEventListener('change', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      cancelAnimationFrame(frame);
      sky?.style.removeProperty('--soir');
      window.removeEventListener('scroll', dusk);
      window.removeEventListener('resize', resize);
      motion.removeEventListener('change', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="wind pointer-events-none fixed inset-0 z-5 size-full" />;
}

/** Trois ondes dans le sable, là où l'on appuie. */
function Ripples() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tap = (e: MouseEvent) => {
      // `detail` vaut 0 quand l'appui vient du clavier.
      if (!e.detail || calm()) return;
      for (const rank of [0, 1, 2]) {
        const ring = document.createElement('i');
        ring.className = 'ripple';
        ring.style.left = `${e.clientX}px`;
        ring.style.top = `${e.clientY}px`;
        ref.current!.append(ring);
        ring.animate(
          [{ transform: 'scale(.4, .3)', opacity: 0 }, { opacity: 0.75 - rank * 0.18, offset: 0.15 }, { transform: 'scale(7, 4.6)', opacity: 0 }],
          { duration: 850, delay: rank * 130, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'both' },
        ).finished.then(() => ring.remove(), () => {});
      }
    };
    // Dès la capture : un élément qui disparaît avec l'appui laisse quand même son onde.
    window.addEventListener('click', tap, true);
    return () => window.removeEventListener('click', tap, true);
  }, []);
  return <div ref={ref} aria-hidden="true" className="ripples pointer-events-none fixed inset-0 z-5 overflow-hidden" />;
}

type Pen = CanvasRenderingContext2D;

/** Le sable couvre l'écran à partir de `top`, avec ses rides. */
function sand(pen: Pen, width: number, height: number, top: number, time: number) {
  const crest = (x: number) => top + Math.sin(x * 0.016 + time * 5) * 15 + Math.sin(x * 0.041 - time * 3) * 6;
  for (const [lift, color] of [[-16, '#c98445'], [0, '#e3a868']] as const) {
    pen.fillStyle = color;
    pen.beginPath();
    pen.moveTo(0, height);
    for (let x = 0; x <= width + 8; x += 8) pen.lineTo(x, crest(x) + lift);
    pen.lineTo(width, height);
    pen.fill();
  }
  pen.strokeStyle = '#cf8d4d';
  pen.lineWidth = 2;
  for (let k = 1; ; k++) {
    const depth = k * k * 1.1 + k * 14;
    if (top + depth > height + 20) break;
    pen.beginPath();
    for (let x = 0; x <= width + 10; x += 10) pen.lineTo(x, crest(x) + depth + Math.sin(x * 0.03 + k) * 4);
    pen.stroke();
  }
}

/** Le dos du ver, devant la crête qui monte. */
function back(pen: Pen, x: number, y: number) {
  for (const [w, h, color] of [[120, 78, '#b9602a'], [96, 64, '#d58445']] as const) {
    pen.fillStyle = color;
    pen.beginPath();
    pen.ellipse(x - (120 - w) / 2, y, w, h, 0, 0, 7);
    pen.fill();
  }
}

/** La gueule : un trou dans la toile, par où l'on voit la page suivante. */
function maw(pen: Pen, cx: number, cy: number, r: number) {
  const circle = (radius: number) => {
    pen.beginPath();
    pen.arc(cx, cy, radius, 0, 7);
  };
  pen.globalCompositeOperation = 'destination-out';
  circle(r);
  pen.fill();
  pen.globalCompositeOperation = 'source-over';
  const lip = Math.min(34, r * 0.34);
  pen.lineWidth = lip;
  pen.strokeStyle = '#5e2b10';
  circle(r + lip / 2);
  pen.stroke();
  pen.lineWidth = 5;
  pen.strokeStyle = DARK;
  for (const k of [1.18, 1.32]) {
    circle(r * k + 14);
    pen.stroke();
  }
  pen.fillStyle = '#fff0d6';
  const point = (angle: number, radius: number) => [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius] as const;
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2;
    pen.beginPath();
    pen.moveTo(...point(angle - 0.065, r + 3));
    pen.lineTo(...point(angle, r - (i % 2 ? 0.3 : 0.2) * Math.min(r, 130)));
    pen.lineTo(...point(angle + 0.065, r + 3));
    pen.fill();
  }
}

/** Le ver : `total` millisecondes, dont `shut` avant que la gueule s'ouvre. */
const WORM = { rise: 480, shut: 560, total: 1250 };
const DIVE = { shut: 260, total: 620 };

type Draw = (pen: Pen, width: number, height: number, ms: number) => void;
const worm: Draw = (pen, width, height, ms) => {
  const top = height - (height + 50) * ease(ms / WORM.rise);
  if (ms < WORM.rise) back(pen, width * (-0.2 + (1.3 * ms) / WORM.rise), top + 14);
  sand(pen, width, height, top, ms / 1000);
  const open = (ms - WORM.shut) / (WORM.total - WORM.shut);
  // À la fin, la gueule et ses dents ont dépassé les coins de l'écran.
  if (open > 0) maw(pen, width / 2, height * 0.42, 8 + open ** 2.1 * (Math.hypot(width / 2, height * 0.58) + 60));
};
const dive: Draw = (pen, width, height, ms) => {
  const cover = ms < DIVE.shut ? ease(ms / DIVE.shut) : 1 - ease((ms - DIVE.shut) / (DIVE.total - DIVE.shut));
  sand(pen, width, height, height - (height + 50) * cover, ms / 1000);
};
/** La nappe de sable qui accompagne la diagonale de `wipe`. */
const gust = (total: number): Draw => {
  const dust = Array.from({ length: 260 }, () => ({
    across: Math.random(), down: Math.random(), size: between(0.6, 2.8), color: ['#fff0d0', '#c98445', DARK][Math.floor(Math.random() * 3)]!,
  }));
  return (pen, width, height, ms) => {
    const slant = width * 0.25;
    const edge = (ms / total) * (width + slant) - slant;
    for (const s of dust) {
      pen.globalAlpha = 0.85 * (1 - Math.abs(s.across - 0.5) * 1.3);
      pen.fillStyle = s.color;
      pen.beginPath();
      pen.ellipse(edge + s.down * slant + (s.across - 0.5) * width * 0.6, s.down * height + Math.sin(ms / 110 + s.across * 20) * 5, s.size * 7, s.size, 0, 0, 7);
      pen.fill();
    }
    for (let k = -4; k <= 4; k++) {
      const x = edge + k * width * 0.045;
      pen.globalAlpha = 0.42 - Math.abs(k) * 0.08;
      pen.fillStyle = k % 2 ? '#e3a868' : '#f7d6a8';
      pen.beginPath();
      pen.moveTo(x - width * 0.1, 0);
      pen.lineTo(x + width * 0.1, 0);
      pen.lineTo(x + slant + width * 0.1, height);
      pen.lineTo(x + slant - width * 0.1, height);
      pen.fill();
    }
    pen.globalAlpha = 1;
  };
};

/** Dessine sur une toile posée dans `veil` tant que `clock` avance ; `shut` est appelé une fois l'écran couvert. */
function perform(veil: HTMLElement, clock: (canvas: HTMLElement) => Animation, draw: Draw, covered = 0, shut?: () => void) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
  veil.append(canvas);
  const { pen, width, height } = fit(canvas);
  const end = clock(canvas);
  let waiting = shut;
  const tick = () => {
    if (end.playState !== 'running') return;
    const ms = Number(end.currentTime ?? 0);
    pen.clearRect(0, 0, width, height);
    draw(pen, width, height, ms);
    if (ms >= covered) {
      waiting?.();
      waiting = undefined;
    }
    requestAnimationFrame(tick);
  };
  tick();
  return end;
}
/** Une animation qui ne bouge rien : elle donne l'heure. */
const STILL: Keyframe[] = [{ opacity: 1 }, { opacity: 1 }];

/** Films ouverts par le ver, refermés par le sable, onglets balayés par une rafale. */
export const dunePassage: Scene = {
  allows: (move) => isOn(move === 'onglet' ? 'rafale' : 'ver'),
  run(stage) {
    const { move, veil, copy, page, play, free } = stage;
    if (move === 'onglet') {
      const options = { duration: 720 };
      perform(veil, (canvas) => play(canvas, STILL, options), gust(options.duration));
      return { end: wipe(stage, options) };
    }
    veil.classList.add('swallow');
    const opening = move === 'fiche';
    const { shut, total } = opening ? WORM : DIVE;
    // La copie est transparente par endroits : la nouvelle page attend que le sable la couvre.
    play(page, [{ opacity: 0 }, { opacity: 0 }], { duration: shut, fill: 'none' });
    if (opening) play(copy, [{ translate: '-2px 1px' }, { translate: '2px -1px' }], { duration: 90, iterations: 6, direction: 'alternate' });
    return {
      end: perform(veil, (canvas) => play(canvas, STILL, { duration: total }), opening ? worm : dive, shut, () => {
        copy.style.visibility = 'hidden';
        // Jusqu'ici, le voile évite un appui sur une page encore cachée.
        free();
      }),
    };
  },
};

/** Le ver avale l'écran sans changer de page ; rend de quoi l'interrompre avant `arrive`. */
export function swallow(arrive: () => void) {
  const veil = document.createElement('div');
  veil.className = 'passage swallow';
  veil.ariaHidden = 'true';
  document.body.append(veil);
  let arrived = false;
  const end = perform(veil, (canvas) => canvas.animate(STILL, { duration: WORM.total }), worm, WORM.shut, () => {
    arrived = true;
    veil.style.pointerEvents = 'none';
    arrive();
  });
  const done = () => veil.remove();
  end.finished.then(done, done);
  return () => {
    if (!arrived) end.cancel();
  };
}

let watcher: IntersectionObserver | undefined;
/** Fait sortir un boîtier du sable quand il arrive à l'écran ; à poser en `ref`. Les styles sont dans dune.css. */
export function emerge(cover: HTMLElement | null) {
  if (!cover || !window.IntersectionObserver || !isOn('sable') || calm()) return;
  watcher ??= new IntersectionObserver((entries, observer) => {
    let rank = 0;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      const el = target as HTMLElement;
      observer.unobserve(el);
      el.style.setProperty('--rang', String(Math.min(rank++, 8)));
      // Une fois sorti, un film prêté puis rendu bouge sans attendre son tour.
      el.addEventListener('transitionend', () => delete el.dataset.sable, { once: true });
      el.dataset.sable = 'sort';
    }
  }, { threshold: 0.1 });
  const observer = watcher;
  cover.dataset.sable = 'enfoui';
  observer.observe(cover);
  return () => observer.unobserve(cover);
}
