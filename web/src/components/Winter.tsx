import { isOn, useEffects } from '../effects';
import { interlude, type Play, type Scene, STILL } from './Passage';
import { type Pen, Taps, Weather } from './Weather';

/* Le mouvement du thème Noël : neige, cristaux, cadeau à ouvrir et passage du traîneau. */

export function Winter() {
  const on = useEffects();
  return (
    <>
      {/* Les guirlandes clignotent avec le même effet, dans noel.css. */}
      {on('neige') && <Weather className="snow" start={snow} />}
      {on('flocon') && <Taps mark={crystals} />}
    </>
  );
}

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Largeur d'une colonne du tas de neige. */
const COLUMN = 8;
/** Le traîneau souffle le tas en passant. */
let gust = false;

/** Neige à trois distances, poussée par le défilement ; elle s'entasse sur la navigation, ou au bas de la fenêtre. */
function snow() {
  const flakes = Array.from({ length: 190 }, (_, i) => ({ x: Math.random(), y: Math.random(), depth: 1 + (i % 3), phase: between(0, 6) }));
  let pile: number[] = [];
  let wind = 0;
  let scrolled = window.scrollY;
  let floor = 0;
  let frames = 0;
  return (pen: Pen, width: number, height: number, seconds: number, time: number) => {
    const columns = Math.ceil(width / COLUMN) + 2;
    if (pile.length !== columns) {
      pile = Array.from({ length: columns }, (_, i) => 5 + 3 * Math.sin(i / 2.3));
      frames = 0;
    }
    if (frames++ % 15 === 0) {
      const nav = document.querySelector('.app-nav nav')?.getBoundingClientRect();
      floor = nav?.height && nav.top > height / 2 ? nav.top : height;
    }
    wind = Math.max(-260, Math.min(260, wind * 0.92 + (scrolled - window.scrollY) * 2));
    scrolled = window.scrollY;
    pen.fillStyle = '#fff';
    // Autant de flocons à surface égale, du téléphone à l'ordinateur.
    for (const s of flakes.slice(0, Math.round((width * height) / 5500))) {
      s.y += ((16 * s.depth + (wind * s.depth) / 3) * seconds) / height;
      s.x += ((Math.sin(time / 1700 + s.phase) * 9 + 6) * s.depth * seconds) / width;
      if (s.x > 1.02) s.x = -0.02;
      const column = Math.max(0, Math.min(columns - 1, Math.floor((s.x * width) / COLUMN)));
      if (s.y < -0.03) s.y = 1;
      else if (s.y * height > floor - pile[column]!) {
        // Un défilement rapide ne fait pas monter le tas.
        if (wind < 40) pile[column]! += Math.max(0, 20 - 6 * Math.cos(column / 3.1) - pile[column]!) * 0.15 * s.depth;
        s.y = -0.02;
        s.x = Math.random();
      }
      pen.globalAlpha = 0.28 + s.depth * 0.18;
      pen.beginPath();
      pen.arc(s.x * width, s.y * height, s.depth * 0.95, 0, 7);
      pen.fill();
    }
    if (gust) {
      pile = pile.map((snowed) => snowed * 0.86);
      gust = Math.max(...pile) > 2;
    }
    pile = pile.map((snowed, i) => snowed * 0.8 + ((pile[i - 1] ?? snowed) + (pile[i + 1] ?? snowed)) * 0.1);
    pen.globalAlpha = 1;
    // Un liseré bleuté sous la neige.
    for (const [color, lift] of [['#c9dfe8', 0], ['#fff', 3]] as const) {
      pen.fillStyle = color;
      pen.beginPath();
      pen.moveTo(0, floor - lift);
      pile.forEach((snowed, i) => pen.lineTo(i * COLUMN, floor - Math.max(lift, snowed)));
      pen.lineTo(width, floor - lift);
      pen.fill();
    }
  };
}

/** Un grand cristal, et sept éclats qui retombent. */
const crystals: Parameters<typeof Taps>[0]['mark'] = (add) => {
  add('crystal', [
    { transform: 'scale(.1) rotate(-60deg)', opacity: 0 },
    { transform: 'scale(1.05)', opacity: 1, offset: 0.4 },
    { transform: 'scale(1.2) rotate(30deg)', opacity: 0 },
  ], { duration: 820, easing: 'cubic-bezier(.2,.7,.4,1)' });
  for (let i = 0; i < 7; i++) {
    const reach = 46 + (i % 3) * 16;
    const [x, y] = [Math.cos(i * 0.9) * reach, Math.sin(i * 0.9) * reach + 34];
    add('crystal', [
      { transform: 'scale(.08)', opacity: 0 },
      { opacity: 1, offset: 0.25 },
      { transform: `translate(${x}px, ${y}px) rotate(160deg) scale(.25)`, opacity: 0 },
    ], { duration: 1000, easing: 'cubic-bezier(.2,.7,.4,1)' });
  }
};

/** Déchirure au milieu de l'écran, de haut en bas : écart en pixels, assez petit pour rester sous le ruban, et hauteur en pour cent. */
const TEAR = Array.from({ length: 27 }, (_, i) => [(i % 2 ? 10 : -10) + Math.sin(i * 2.7) * 9, (i / 26) * 100] as const);
/** Contour d'une moitié, large de 56 % de l'écran ; `lip` laisse voir l'envers blanc du papier. */
const half = (right: boolean, lip: number) => {
  const edge = TEAR.map(([x, y]) => `calc(${(right ? 6 : 50) / 0.56}% + ${right ? x - lip : x + lip}px) ${y}%`);
  return `polygon(${right ? '100% 0' : '0 0'}, ${edge.join()}, ${right ? '100%' : '0'} 100%)`;
};
const PARCEL = [false, true].map((right) =>
  `<div class="half"><b style="clip-path:${half(right, 6)}"></b><b style="clip-path:${half(right, 0)}"></b></div>`).join('')
  + '<div class="ribbon"></div><div class="ribbon"></div><div class="bow"></div>';

/** Millisecondes : le paquet se ferme en `WRAP`, puis se déchire en `OPEN`, ou rapetisse en `SHRINK`. */
const WRAP = 560;
const OPEN = 880;
const SHRINK = 560;
const DROP = 'cubic-bezier(.5,0,.7,.4)';

/** Emballe l'écran dans `veil`, appelle `covered`, puis ouvre le paquet ou le pose à la place rendue par `place`. */
function parcel(veil: HTMLElement, play: Play, covered: () => void, place?: () => DOMRect | undefined) {
  const gift = document.createElement('div');
  gift.className = 'gift';
  gift.innerHTML = PARCEL;
  veil.append(gift);
  const [left, right, across, down, bow] = gift.children as unknown as [Element, Element, Element, Element, Element];
  const slide = { duration: 300, easing: 'cubic-bezier(.3,0,.3,1)' };
  play(left, [{ transform: 'translateX(-104%)' }, { transform: 'none' }], slide);
  play(right, [{ transform: 'translateX(104%)' }, { transform: 'none' }], slide);
  play(across, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 200, delay: 200 });
  play(down, [{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 200, delay: 240 });
  play(bow, [{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'scale(1.12)', offset: 0.7 }, { transform: 'none' }], { duration: 250, delay: 310 });

  if (place) {
    play(gift, STILL, { duration: WRAP }).finished.then(() => {
      covered();
      const spot = place();
      const to = spot
        ? `translate(${spot.left}px, ${spot.top}px) scale(${spot.width / window.innerWidth}, ${spot.height / window.innerHeight})`
        : 'translate(50%, 50%) scale(0)';
      play(gift, [{ transform: 'none', opacity: 1 }, { transform: to, opacity: 1, offset: 0.8, easing: 'linear' }, { transform: to, opacity: 0 }],
        { duration: SHRINK, easing: 'cubic-bezier(.5,0,.2,1)' });
    }, () => {});
    return play(veil, STILL, { duration: WRAP + SHRINK });
  }

  play(gift, STILL, { duration: WRAP }).finished.then(covered, () => {});
  // `composite` : l'ouverture s'ajoute à la fermeture au lieu de la remplacer avant l'heure.
  const open = (el: Element, frames: Keyframe[], delay: number, duration: number, easing = DROP) =>
    play(el, frames, { duration, delay: WRAP + delay, easing, fill: 'forwards' });
  open(bow, [{ transform: 'none' }, { transform: 'scale(1.25, .7)', offset: 0.3 }, { transform: 'translateY(130vh) rotate(60deg)' }], 0, 620);
  open(across, [{ transform: 'none' }, { transform: 'translateX(-105%)' }], 90, 280);
  open(down, [{ transform: 'none' }, { transform: 'translateY(-105%)' }], 140, 280);
  for (let i = 0; i < 20; i++) {
    const scrap = document.createElement('i');
    scrap.className = 'scrap';
    scrap.style.top = `${8 + i * 4.4}%`;
    gift.append(scrap);
    const side = i % 2 ? 1 : -1;
    play(scrap, [
      { transform: 'none', opacity: 0 }, { opacity: 1, offset: 0.1 },
      { transform: `translate(${side * between(40, 190)}px, ${between(60, 280)}px) rotate(${side * 400}deg)`, opacity: 0 },
    ], { duration: 620, delay: WRAP + 260, easing: 'cubic-bezier(.1,.6,.5,1)' });
  }
  const rip = (el: Element, side: number) =>
    open(el, [{ transform: 'none' }, { transform: `translateX(${side * 6}%) rotate(${side * 3}deg)`, offset: 0.3 }, { transform: `translateX(${side * 116}%) rotate(${side * 16}deg)` }],
      260, OPEN - 260, 'cubic-bezier(.55,0,.35,1)');
  rip(left, -1);
  return rip(right, 1);
}

const deer = (x: number) =>
  `<g transform="translate(${x} 0)"><g fill="#5a3018"><path d="M8 62q22-10 44 0l8-20q2-10 10-10l12 8-4 6-9-1-5 24-4 10H14z"/><path class="leg" d="M16 74 4 98M22 76l4 24M48 76l14 18M54 72l22 10" stroke="#5a3018" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M68 33C62 20 66 12 62 4M66 20l-9-4M71 32c0-12 8-16 8-26M76 18l9-4" stroke="#caa06a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M6 60l-6-6 9 1z" fill="#fff"/></g><circle cx="83" cy="42" r="3.500" fill="${x>150?'#ff3b3b':'#241008'}"/><path d="M56 46l14 9" stroke="#e2384a" stroke-width="4"/></g>`;
const SLED = `<svg class="sled" viewBox="0 0 330 116" aria-hidden="true"><path d="M92 62Q150 50 180 56M92 62q90 4 176-12" stroke="#ffe6a6" stroke-width="2" fill="none"/><path d="M12 34q-8 40 20 46h48q18 0 20-24l-14 4q-6 8-22 6-20 0-24-32z" fill="#e2384a" stroke="#ffd166" stroke-width="3" stroke-linejoin="round"/><path d="M8 98h86q16 0 14-16M28 82v16M74 82v16" stroke="#ffd166" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M14 36C2 26 10 6 24 14q12 6 12 26l-4 14H20z" fill="#8a5a2c"/><path d="M44 66q-2-30 14-32 18 0 18 32z" fill="#c22a3a"/><circle cx="60" cy="27" r="9" fill="#ffd9b8"/><path d="M51 28q9 8 20 0 0 16-9 17-10-1-11-17z" fill="#fff"/><path d="M50 21q2-16 14-14l-20-4q-10 4-10 12" fill="#c22a3a"/><path d="M50 19h20v5H50z" fill="#fff"/><circle cx="35" cy="15" r="4" fill="#fff"/><path d="M68 46l22 12" stroke="#c22a3a" stroke-width="8" stroke-linecap="round"/><circle cx="92" cy="60" r="5" fill="#fff"/>${deer(140)}${deer(232)}</svg>`;
const PUFFS = Array.from({ length: 34 }, (_, i) => `<circle cx="${70 + Math.sin(i * 4.1) * 34}" cy="${i * 27 - 20}" r="${30 + ((i * 7) % 18)}"/>`).join('');
const CLOUD = `<svg class="snow-cloud" viewBox="0 0 170 860" preserveAspectRatio="none"><g fill="#d5e8ee" transform="translate(-24 8)">${PUFFS}</g><g fill="#fff">${PUFFS}</g></svg>`;
/** Demi-largeur du nuage, qui cache la limite entre les deux pages. */
const MARGIN = 110;

/** Films emballés et déballés, onglets apportés par le traîneau. */
export const winterPassage: Scene = {
  allows: (move) => isOn(move === 'onglet' ? 'traineau' : 'cadeau'),
  run({ move, from, veil, copy, page, play, free }) {
    if (move === 'onglet') {
      gust = true;
      const width = window.innerWidth;
      const sheet = document.createElement('div');
      sheet.className = 'snow-sheet';
      sheet.style.right = `${-MARGIN}px`;
      const inner = document.createElement('div');
      inner.append(copy);
      sheet.append(inner);
      veil.append(sheet);
      veil.insertAdjacentHTML('beforeend', CLOUD + SLED);
      const [cloud, sled] = [veil.querySelector('.snow-cloud')!, veil.querySelector('.sled')!];
      const options = { duration: 1050, easing: 'cubic-bezier(.45,.1,.55,.9)' };
      // Le cadre avance et son contenu recule d'autant : l'ancienne page reste en place, sans découpe à recalculer.
      const slide = (el: Element, a: number, b: number) => play(el, [{ transform: `translateX(${a}px)` }, { transform: `translateX(${b}px)` }], options);
      slide(sheet, -MARGIN, width + MARGIN);
      slide(inner, MARGIN, -width - MARGIN);
      slide(cloud, -MARGIN - 85, width + MARGIN - 85);
      return {
        end: play(sled, [
          { transform: 'translate(-280px, 60px) rotate(-7deg)' },
          { transform: `translate(${width / 2 - 95}px, -14px) rotate(-2deg)`, offset: 0.5 },
          { transform: `translate(${width + 90}px, -90px) rotate(-10deg)` },
        ], options),
      };
    }
    veil.classList.add('overall');
    // La copie est transparente par endroits : la nouvelle page attend que le papier la cache.
    play(page, [{ opacity: 0 }, { opacity: 0 }], { duration: WRAP, fill: 'none' });
    const covered = () => {
      copy.style.visibility = 'hidden';
      free();
    };
    /** Le boîtier du film quitté, s'il est à l'écran. */
    const place = () => {
      const spot = page.querySelector(`a[href="${from}"] .cover`)?.getBoundingClientRect();
      return spot && spot.bottom > 0 && spot.top < window.innerHeight ? spot : undefined;
    };
    return { end: parcel(veil, play, covered, move === 'retour' ? place : undefined) };
  },
};

/** Le papier se déchire sur un autre thème, sans changer de page. */
export const unwrap = (arrive: () => void) => interlude((veil, play, covered) => parcel(veil, play, covered), arrive);
