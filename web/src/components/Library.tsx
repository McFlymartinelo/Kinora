import { useEffect } from 'react';
import { isOn, useEffects } from '../effects';
import { interlude, type Play, type Scene, STILL, titleOf } from './Passage';
import { type Pen, Taps, Weather } from './Weather';

/* Le mouvement du thème Bibliothèque : poussière sous la lampe, cachets, passage secret et fiches du catalogue. */

export function Library() {
  const on = useEffects();
  useEffect(() => {
    // Lue par les cachets, dans bibliotheque.css.
    const day = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '').toUpperCase();
    document.documentElement.style.setProperty('--jour', `'${day}'`);
  }, []);
  return (
    <>
      {on('lampe') && <Weather className="dust" start={dust} />}
      {on('cachet') && <Taps mark={seal} />}
    </>
  );
}

/** Un grain lumineux, dessiné une fois. */
function mote() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const pen = canvas.getContext('2d')!;
  const light = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  light.addColorStop(0, '#fffbe8');
  light.addColorStop(0.28, '#ffeeb0');
  light.addColorStop(0.5, '#ffd97a66');
  light.addColorStop(1, '#ffc85000');
  pen.fillStyle = light;
  pen.fillRect(0, 0, 32, 32);
  return canvas;
}

/** Poussière plus dense sous la lampe ; le défilement la soulève, balance la lampe et réveille le chat. */
function dust() {
  // Un grain sur six est gros et flou, tout près de l'œil.
  const grains = Array.from({ length: 400 }, (_, i) =>
    ({ x: Math.random(), y: Math.random(), size: i % 6 ? 1 + Math.random() * 1.5 : 3 + Math.random() * 2.5, phase: Math.random() * 6 }));
  const image = mote();
  let scrolled = window.scrollY;
  let moved = -Infinity;
  let sway = 0;
  let speed = 0;
  let shown = '';
  return (pen: Pen, width: number, height: number, _seconds: number, time: number) => {
    const push = Math.max(-30, Math.min(30, window.scrollY - scrolled));
    scrolled = window.scrollY;
    if (push) moved = time;
    speed = (speed + push * 0.06 - sway * 0.02) * 0.965;
    sway += speed * 0.5;
    const turn = `${sway.toFixed(1)}deg`;
    if (turn !== shown) document.querySelector<HTMLElement>('main .lamp')?.style.setProperty('rotate', (shown = turn));
    document.querySelector('main .cat')?.classList.toggle('awake', time - moved < 1600);
    // Autant de grains à surface égale, du téléphone à l'ordinateur.
    for (const g of grains.slice(0, Math.round((width * height) / 2200))) {
      g.x = (g.x + (Math.sin(time / 1700 + g.phase) * 0.5 + 0.12) / width + 1) % 1;
      g.y = (g.y + (0.12 + 0.05 * g.size) / height - speed * 0.0011 + 1) % 1;
      const [x, y] = [g.x * width, g.y * height];
      const far = Math.hypot((x - width * 0.6) / Math.max(250, width * 0.4), (y + scrolled * 0.5 - 150) / 520);
      const radius = g.size * 2.3;
      pen.globalAlpha = Math.max(0.12, 1 - far * 0.85) * (0.72 + 0.28 * Math.sin(time / 480 + g.phase * 3)) * (g.size > 2.6 ? 0.6 : 1);
      pen.drawImage(image, x - radius, y - radius, radius * 2, radius * 2);
    }
    pen.globalAlpha = 1;
  };
}

let seals = 0;
/** Le cachet de la bibliothèque, à la date du jour. */
const seal: Parameters<typeof Taps>[0]['mark'] = (add) => {
  const turn = `rotate(${[-14, 9, -5, 16][seals++ % 4]}deg)`;
  add('seal', [
    { transform: `${turn} scale(1.9)`, opacity: 0 },
    { transform: `${turn} scale(.94)`, opacity: 1, offset: 0.16 },
    { transform: turn, opacity: 1, offset: 0.6 },
    { transform: turn, opacity: 0 },
  ], { duration: 850 });
};

const CLOTHS = ['#7a2a1c', '#1f4d42', '#27406e', '#6b4a16', '#4a2a56', '#8a4a24', '#2f5a66', '#5a2f1c'];
let shelves = '';
/** Cinq rangées de livres sur 600 × 820, à répéter en largeur ; tirées une fois, toujours les mêmes. */
function bookcase() {
  if (shelves) return shelves;
  let seed = 41;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let drawing = '<path d="M0 0h600v820H0z" fill="#1c0d05"/>';
  for (let row = 1; row <= 5; row++) {
    const floor = 164 * row - 14;
    for (let x = 0; x < 600;) {
      // Le dernier livre de la rangée comble ce qui reste.
      const width = 600 - x < 52 ? 600 - x : Math.round(15 + random() * 19);
      const top = floor - Math.round(88 + random() * 46);
      const w = width - 1;
      drawing += `<path d="M${x} ${top}h${w}V${floor}h-${w}z" fill="${CLOTHS[Math.floor(random() * 8)]}"/>`
        + `<path d="M${x} ${top}h3V${floor}h-3z" fill="#0005"/><path d="M${x + Math.round(w * 0.4)} ${top}h3V${floor}h-3z" fill="#fff2"/>`
        + `<path d="M${x} ${top + 14}h${w}M${x} ${floor - 16}h${w}" stroke="#d9b45a" stroke-width="2" opacity=".7"/>`;
      x += width;
    }
    drawing += `<path d="M0 ${floor}h600v14H0z" fill="#a9683a"/><path d="M0 ${floor}h600v3H0z" fill="#d49a5e"/>`;
  }
  return (shelves = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 820" width="600" height="820">${drawing}</svg>`)}")`);
}

/** Millisecondes : les rayonnages se ferment en `SHUT`, le livre est tiré à `PULLED`, puis ils s'ouvrent en `OPEN`. */
const SHUT = 330;
const PULLED = 690;
const OPEN = 620;
/** Au retour, le livre est rentré à `PUSHED`. */
const PUSHED = 570;

const AJAR = [{ transform: 'rotateY(-103deg)' }, { transform: 'rotateY(103deg)' }];
const REST = { transform: 'none' };
const TILTED = { transform: 'translateY(6px) rotateX(-26deg) scale(1.16)' };

/**
 * Ferme deux rayonnages sur l'écran, appelle `covered`, puis les ouvre : le livre `title` est tiré,
 * ou rentre dans le rang avant de rejoindre la place rendue par `place`.
 */
function passageway(veil: HTMLElement, play: Play, covered: () => void, title: string, place?: () => DOMRect | undefined) {
  const box = document.createElement('div');
  box.className = 'secret';
  box.style.setProperty('--rayons', bookcase());
  box.innerHTML = '<div class="leaf"></div><div class="leaf"></div><div class="tome"><b></b></div><i class="ray"></i>';
  box.querySelector('b')!.textContent = title;
  veil.append(box);
  const leaves = box.querySelectorAll('.leaf');
  const tome = box.querySelector<HTMLElement>('.tome')!;
  leaves.forEach((leaf, i) => play(leaf, [AJAR[i]!, REST], { duration: SHUT, easing: 'cubic-bezier(.3,0,.3,1)' }));
  play(tome, [{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], { duration: SHUT });
  // `forwards` : l'ouverture ne remplace pas la fermeture avant l'heure.
  const open = (delay: number) => {
    play(box.querySelector('.ray')!, [{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'none', opacity: 1, offset: 0.25 }, { transform: 'scaleX(5)', opacity: 0 }],
      { duration: OPEN - 60, delay });
    return [...leaves].map((leaf, i) => play(leaf, [REST, AJAR[i]!], { duration: OPEN, delay, easing: 'cubic-bezier(.6,0,.25,1)', fill: 'forwards' }))[0]!;
  };
  play(box, STILL, { duration: SHUT }).finished.then(covered, () => {});

  if (place) {
    play(tome, [TILTED, REST], { duration: PUSHED - SHUT, delay: SHUT, easing: 'cubic-bezier(.6,0,.8,.6)' });
    play(box, STILL, { duration: PUSHED }).finished.then(() => {
      const from = tome.getBoundingClientRect();
      const spot = place();
      tome.style.transformOrigin = '0 0';
      const to = spot
        ? `translate(${spot.left - from.left}px, ${spot.top - from.top}px) scale(${spot.width / from.width}, ${spot.height / from.height})`
        : 'scale(.6)';
      play(tome, [{ transform: 'none', opacity: 1 }, { transform: to, opacity: 1, offset: 0.75 }, { transform: to, opacity: 0 }],
        { duration: OPEN, easing: 'cubic-bezier(.5,0,.2,1)' });
    }, () => {});
    return open(PUSHED);
  }
  play(tome, [REST, TILTED], { duration: 300, delay: SHUT, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'forwards' });
  play(tome, [{ ...TILTED, opacity: 1 }, { transform: 'translateY(6px) rotateX(-26deg) scale(1.5)', opacity: 0 }], { duration: 240, delay: PULLED, fill: 'forwards' });
  return open(PULLED);
}

/** Les fiches du catalogue, dans l'ordre de la navigation. */
const CARDS = [
  ['/', 'Ma collection'], ['/etageres', 'Étagères'], ['/envies', 'Mes envies'], ['/prets', 'Mes prêts'], ['/statistiques', 'Statistiques'], ['/reglages', 'Réglages'],
] as const;
const rank = (path: string) => Math.max(0, CARDS.findIndex(([to]) => to === path));
const UPRIGHT = { transform: 'none' };
const FALLEN = { transform: 'rotateX(-98deg)' };

/** Films derrière un passage secret, onglets feuilletés comme des fiches. */
export const libraryPassage: Scene = {
  allows: (move) => isOn(move === 'onglet' ? 'fichier' : 'passage'),
  run({ move, from, veil, copy, page, now, play, free }) {
    if (move === 'onglet') {
      const [a, b] = [rank(from), rank(window.location.pathname)];
      const forward = b > a;
      const drawer = document.createElement('div');
      drawer.className = 'drawer-cards';
      const card = (content: HTMLElement | string) => {
        const el = document.createElement('div');
        el.className = typeof content === 'string' ? 'index-card blank' : 'index-card';
        el.append(content);
        return el;
      };
      const between = CARDS.slice(Math.min(a, b) + 1, Math.max(a, b)).slice(0, 3).map(([, title]) => card(title));
      let front = copy;
      if (!forward) {
        // La page qui revient se relève devant l'ancienne : une copie, le temps du mouvement.
        front = page.cloneNode(true) as HTMLElement;
        front.inert = true;
        front.querySelectorAll('[data-rayon]').forEach((el) => el.removeAttribute('data-rayon'));
        Object.assign(front.style, { position: 'absolute', margin: '0', left: `${now.left}px`, top: `${now.top}px`, width: `${now.width}px` });
      }
      const falling = [card(front), ...between];
      const stack = forward ? falling : [...falling, card(copy)];
      stack.forEach((el, i) => {
        el.style.zIndex = String(9 - i);
      });
      drawer.append(...stack);
      veil.append(drawer);
      const turns = falling.map((el, i) => play(el, forward ? [UPRIGHT, FALLEN] : [FALLEN, UPRIGHT], {
        duration: 460, delay: (forward ? i : falling.length - 1 - i) * 120, easing: forward ? 'cubic-bezier(.6,0,.8,.5)' : 'cubic-bezier(.2,.5,.4,1)',
      }));
      return { end: forward ? turns.at(-1)! : turns[0]! };
    }
    veil.classList.add('overall');
    const back = move === 'retour';
    // La copie est transparente par endroits : la nouvelle page attend que les rayonnages la cachent.
    play(page, [{ opacity: 0 }, { opacity: 0 }], { duration: SHUT, fill: 'none' });
    const covered = () => {
      copy.style.visibility = 'hidden';
      free();
    };
    /** Le boîtier du film quitté, s'il est à l'écran. */
    const place = () => {
      const spot = page.querySelector(`a[href="${from}"] .cover`)?.getBoundingClientRect();
      return spot && spot.bottom > 0 && spot.top < window.innerHeight ? spot : undefined;
    };
    const title = back ? copy.querySelector('h1')?.textContent ?? 'Kinora' : titleOf(page, copy, window.location.pathname);
    return { end: passageway(veil, play, covered, title, back ? place : undefined) };
  },
};

/** Le livre `title` ouvre le passage vers un autre thème, sans changer de page. */
export const pull = (title: string, arrive: () => void) => interlude((veil, play, covered) => passageway(veil, play, covered, title), arrive);
