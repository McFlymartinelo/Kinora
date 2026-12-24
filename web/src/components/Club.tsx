import { useEffect } from 'react';
import { useWide } from '../hooks';
import { isOn, useEffects } from '../effects';
import { interlude, type Play, type Scene, STILL } from './Passage';
import { Sign } from './Sign';
import { Taps } from './Weather';

/* Le mouvement du thème Vidéoclub : enseigne, bulles de BD, magnétoscope et rembobinage. */

export function Club() {
  const on = useEffects();
  // Tirée d'avance, pour ne pas retarder le premier rembobinage.
  useEffect(() => {
    const timer = setTimeout(noise, 800);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      {/* Sur téléphone, l'enseigne est dans le haut de page ; sur ordinateur, sous le menu. */}
      {useWide() && <Sign line />}
      {on('pop') && <Taps mark={pop} />}
    </>
  );
}

let pops = 0;
/** Une bulle « Pop ! », et sept confettis ; mots et couleurs sont dans videoclub.css. */
const pop: Parameters<typeof Taps>[0]['mark'] = (add) => {
  const turn = pops % 2 ? 9 : -9;
  add(`pop pop-${pops++ % 5}`, [
    { transform: `scale(.1) rotate(${-4 * turn}deg)`, opacity: 1 },
    { transform: `scale(1.12) rotate(${turn}deg)`, opacity: 1, offset: 0.35 },
    { transform: `rotate(${turn}deg)`, opacity: 1, offset: 0.75 },
    { transform: `scale(.7) rotate(${turn}deg)`, opacity: 0 },
  ], { duration: 680, easing: 'cubic-bezier(.2,.8,.4,1)' });
  for (let i = 0; i < 7; i++) {
    const [x, y] = [Math.cos(i * 0.9 + 0.3), Math.sin(i * 0.9 + 0.3)];
    add(`confetti confetti-${i % 4}`, [
      { transform: 'scale(0)' },
      { transform: `translate(${x * 66}px, ${y * 66}px)`, offset: 0.6 },
      { transform: `translate(${x * 80}px, ${y * 80 + 14}px) scale(0)` },
    ], { duration: 620, easing: 'cubic-bezier(.2,.8,.4,1)' });
  }
};

let grain = '';
/** Neige de télévision : une petite image de bruit, tirée une fois. */
export function noise() {
  if (grain) return grain;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 90;
  const pen = canvas.getContext('2d')!;
  const image = pen.createImageData(90, 90);
  new Uint32Array(image.data.buffer).forEach((_, i, dots) => {
    dots[i] = 0xff000000 + Math.floor(Math.random() * 256) * 0x010101;
  });
  pen.putImageData(image, 0, 0);
  return (grain = `url(${canvas.toDataURL()})`);
}

const HUBS = [78, 172].map((x) =>
  `<g class="hub"><circle cx="${x}" cy="99" r="24" fill="#120826"/><circle cx="${x}" cy="99" r="13" fill="#fff"/>${
    [0, 60, 120, 180, 240, 300].map((a) => `<path d="M${x - 2} 86h4v6h-4z" fill="#120826" transform="rotate(${a} ${x} 99)"/>`).join('')}</g>`).join('');
const CASSETTE = `<svg viewBox="0 0 250 146"><rect width="250" height="146" rx="8" fill="#1b1030"/><path d="M8 4h234" stroke="#48366e" stroke-width="4"/><rect x="20" y="14" width="210" height="42" rx="5" fill="#fffaf0"/><path d="M20 47h210v4H20z" fill="#e0254b"/><path d="M20 53h210v3H20z" fill="#ffcf33"/><rect x="40" y="68" width="170" height="62" rx="12" fill="#3a2670"/>${HUBS}<path d="M104 80h42v38h-42z" fill="#a78bfa" opacity=".35"/></svg><b></b>`;
const DECK = `<div class="jaw"><i class="vent"></i><b>Kinora</b><span>HQ stéréo</span></div><div class="jaw"><b class="lcd"></b><i class="keys">${
  ['M8 5v14l11-7z', 'M6 6h12v12H6z', 'M12 5l8 9H4zM4 17h16v3H4z'].map((d) => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`).join('')
}</i><i class="stripes"></i></div><div class="slot"><div class="cassette">${CASSETTE}</div></div>`;
/** Taille d'une cassette, comme dans videoclub.css. */
const WIDTH = 250;
const HEIGHT = 146;

/** Millisecondes : le lecteur se ferme en `SHUT`, la cassette est avalée à `LOADED`, puis il s'ouvre en `OPEN`. */
const SHUT = 260;
const LOADED = 760;
const OPEN = 480;
/** Au retour, la cassette est sortie à `OUT`, puis file à sa place en `FLY`. */
const OUT = 500;
const FLY = 560;

const PARTED = [{ transform: 'translateY(-102%)' }, { transform: 'translateY(102%)' }];
const REST = { transform: 'none' };
const TUCKED = { transform: 'translateY(102%)' };

/**
 * Ferme un magnétoscope sur l'écran, appelle `covered`, puis l'ouvre : la cassette `title` y entre,
 * ou en sort vers la place rendue par `place`.
 */
function deck(veil: HTMLElement, play: Play, covered: () => void, title: string, place?: () => DOMRect | undefined) {
  const box = document.createElement('div');
  box.className = 'deck';
  box.innerHTML = DECK;
  box.querySelector('.cassette b')!.textContent = title;
  const lcd = box.querySelector('.lcd')!;
  lcd.textContent = place ? 'STOP' : '12:00';
  veil.append(box);
  const jaws = box.querySelectorAll('.jaw');
  const cassette = box.querySelector<HTMLElement>('.cassette')!;
  jaws.forEach((jaw, i) => play(jaw, [PARTED[i]!, REST], { duration: SHUT, easing: 'cubic-bezier(.3,0,.2,1)' }));
  // `forwards` : l'ouverture ne remplace pas la fermeture avant l'heure.
  const open = (delay: number) =>
    [...jaws].map((jaw, i) => play(jaw, [REST, PARTED[i]!], { duration: OPEN, delay, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'forwards' }))[0]!;

  if (place) {
    play(box, STILL, { duration: SHUT }).finished.then(covered, () => {});
    play(cassette, [TUCKED, { transform: 'translateY(-24px)' }], { duration: OUT - SHUT, delay: SHUT, easing: 'cubic-bezier(.2,1.3,.5,1)' });
    play(box, STILL, { duration: OUT }).finished.then(() => {
      // Hors de la fente, la cassette peut traverser tout l'écran.
      veil.append(cassette);
      Object.assign(cassette.style, { left: '0', bottom: 'auto', top: '0', margin: '0', transformOrigin: '0 0' });
      const from = `translate(${(window.innerWidth - WIDTH) / 2}px, ${window.innerHeight / 2 - HEIGHT - 24}px)`;
      const spot = place();
      const scale = (spot?.width ?? 0) / WIDTH;
      const to = spot
        ? `translate(${spot.left}px, ${spot.top + (spot.height - HEIGHT * scale) / 2}px) scale(${scale})`
        : `translate(${window.innerWidth / 2}px, ${window.innerHeight + 40}px) scale(.4)`;
      play(cassette, [{ transform: from, opacity: 1 }, { transform: to, opacity: 1, offset: 0.82 }, { transform: to, opacity: 0 }],
        { duration: FLY, easing: 'cubic-bezier(.4,0,.2,1)' });
    }, () => {});
    open(OUT);
    return play(veil, STILL, { duration: OUT + FLY });
  }

  play(cassette, [{ transform: 'translateY(-420px) rotate(-8deg)' }, { transform: 'translateY(-46px)' }], { duration: 330, delay: 90, easing: 'cubic-bezier(.3,0,.3,1.2)' });
  play(cassette, [{ transform: 'translateY(-46px)' }, { transform: 'translateY(-58px)', offset: 0.25 }, TUCKED],
    { duration: 290, delay: LOADED - 290, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' });
  box.querySelectorAll('.hub').forEach((hub) => play(hub, [REST, { transform: 'rotate(300deg)' }], { duration: LOADED }));
  play(lcd, STILL, { duration: LOADED - 290 }).finished.then(() => {
    lcd.textContent = 'LECTURE';
  }, () => {});
  play(box, STILL, { duration: LOADED }).finished.then(covered, () => {});
  return open(LOADED);
}

/** Titre du film ouvert, lu sur le lien suivi : la fiche charge peut-être encore. */
function titleOf(page: HTMLElement, copy: HTMLElement, path: string) {
  const link = copy.querySelector(`a[href="${path}"]`);
  const poster = link?.querySelector('.cover > :first-child');
  return poster?.getAttribute('alt') || (poster ?? link)?.textContent || page.querySelector('h1')?.textContent || 'Kinora';
}

/** De gauche à droite dans la navigation : la bande avance ou se rembobine. */
const ORDER = ['/', '/etageres', '/envies', '/prets', '/statistiques', '/reglages'];
const REWIND = 640;
const SHAKE = [0, -14, 9, -22, 16, -6, 0];

/** Films lus au magnétoscope, onglets rembobinés. */
export const clubPassage: Scene = {
  allows: (move) => isOn(move === 'onglet' ? 'rembobine' : 'cassette'),
  run({ move, from, veil, copy, page, box, now, play, free }) {
    if (move === 'onglet') {
      const forward = ORDER.indexOf(window.location.pathname) > ORDER.indexOf(from);
      const way = forward ? 1 : -1;
      const half = REWIND / 2;
      const tape = document.createElement('div');
      tape.className = 'rewind';
      tape.innerHTML = `<i></i><i></i><i></i><b>${forward ? '▶▶ Avance' : '◀◀ Retour'}</b>`;
      tape.style.setProperty('--grain', noise());
      veil.append(tape);
      const height = window.innerHeight;
      tape.querySelectorAll('i').forEach((band, i) => {
        const duration = [320, 210, 265][i]!;
        const ends = [{ transform: 'translateY(-90px)' }, { transform: `translateY(${height}px)` }];
        play(band, forward ? ends : ends.reverse(), { duration, iterations: REWIND / duration });
      });
      // L'image saute par à-coups, de plus en plus vite puis de moins en moins.
      const shake = (side: number) => SHAKE.map((x, i) =>
        ({ transform: `translate(${side * x}px, ${-side * way * i * i * 9}px) skewX(${(side * x) / 5}deg)`, easing: 'steps(2)' }));
      copy.style.transformOrigin = `50% ${height / 2 - box.top}px`;
      page.style.transformOrigin = `50% ${height / 2 - now.top}px`;
      play(copy, shake(1), { duration: half });
      play(copy, [{ opacity: 0 }, { opacity: 0 }], { duration: half, delay: half, fill: 'forwards' });
      play(page, [{ opacity: 0 }, { opacity: 0 }], { duration: half, fill: 'none' });
      play(page, shake(-1).reverse(), { duration: half, delay: half, fill: 'none' });
      return {
        end: play(tape, [{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: REWIND + 80 }),
        tidy: () => {
          page.style.transformOrigin = '';
        },
      };
    }
    veil.classList.add('overall');
    const back = move === 'retour';
    // La copie est transparente par endroits : la nouvelle page attend que le lecteur la cache.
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
    return { end: deck(veil, play, covered, title, back ? place : undefined) };
  },
};

/** Le lecteur avale la cassette `title` et s'ouvre sur un autre thème, sans changer de page. */
export const insert = (title: string, arrive: () => void) => interlude((veil, play, covered) => deck(veil, play, covered, title), arrive);
