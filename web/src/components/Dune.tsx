import { isOn, useEffects } from '../effects';
import { interlude, type Play, type Scene, STILL, wipe } from './Passage';
import { fit, type Pen, Taps, Weather } from './Weather';

/* Le mouvement du thème Dune : vent, couchant, ondes, ver des sables et rafale. */

const LIGHT = '#fff3d8';
const DARK = '#8a4a1c';
const between = (min: number, max: number) => min + Math.random() * (max - min);
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function Desert() {
  const on = useEffects();
  return (
    <>
      {/* Le soleil descend quand on fait défiler ; le ciel est dans dune.css. */}
      {on('vent') && <Weather className="wind" light="--soir" start={wind} />}
      {on('onde') && <Taps mark={ripples} />}
    </>
  );
}

function wind() {
  const grains = Array.from({ length: 110 }, () => ({
    x: Math.random(), y: Math.random(), speed: between(35, 120), length: between(4, 17), phase: between(0, 6), color: Math.random() < 0.35 ? DARK : LIGHT,
  }));
  return (pen: Pen, width: number, height: number, seconds: number, time: number) => {
    const gust = 1 + 0.7 * Math.sin(time / 2000);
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
}

/** Trois ondes dans le sable. */
const ripples: Parameters<typeof Taps>[0]['mark'] = (add) => {
  for (const rank of [0, 1, 2])
    add('ripple', [{ transform: 'scale(.4, .3)', opacity: 0 }, { opacity: 0.75 - rank * 0.18, offset: 0.15 }, { transform: 'scale(7, 4.6)', opacity: 0 }],
      { duration: 850, delay: rank * 130, easing: 'cubic-bezier(.2,.6,.4,1)' });
};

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

/** Dessine `total` millisecondes sur une toile posée dans `veil` ; `shut` est appelé une fois l'écran couvert. */
function perform(veil: HTMLElement, play: Play, draw: Draw, total: number, covered = 0, shut?: () => void) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
  veil.append(canvas);
  const { pen, width, height } = fit(canvas);
  const end = play(canvas, STILL, { duration: total });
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

/** Films ouverts par le ver, refermés par le sable, onglets balayés par une rafale. */
export const dunePassage: Scene = {
  allows: (move) => isOn(move === 'onglet' ? 'rafale' : 'ver'),
  run(stage) {
    const { move, veil, copy, page, play, free } = stage;
    if (move === 'onglet') {
      const options = { duration: 720 };
      perform(veil, play, gust(options.duration), options.duration);
      return { end: wipe(stage, options) };
    }
    veil.classList.add('overall');
    const opening = move === 'fiche';
    const { shut, total } = opening ? WORM : DIVE;
    // La copie est transparente par endroits : la nouvelle page attend que le sable la couvre.
    play(page, [{ opacity: 0 }, { opacity: 0 }], { duration: shut, fill: 'none' });
    if (opening) play(copy, [{ translate: '-2px 1px' }, { translate: '2px -1px' }], { duration: 90, iterations: 6, direction: 'alternate' });
    return {
      end: perform(veil, play, opening ? worm : dive, total, shut, () => {
        copy.style.visibility = 'hidden';
        // Jusqu'ici, le voile évite un appui sur une page encore cachée.
        free();
      }),
    };
  },
};

/** Le ver avale l'écran et le rend dans un autre thème, sans changer de page. */
export const swallow = (arrive: () => void) =>
  interlude((veil, play, covered) => perform(veil, play, worm, WORM.total, WORM.shut, covered), arrive);
