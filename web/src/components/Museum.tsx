import { useEffect } from 'react';
import { calm, isOn, useEffects } from '../effects';
import { interlude, type Play, type Scene, STILL, twin } from './Passage';
import { clock } from './Visitors';
import { Taps } from './Weather';

/* Le mouvement du thème Galerie claire : verrière et visiteurs, pastille rouge, approche du mur et salle suivante. */

export function Museum() {
  const on = useEffects();
  const lively = on('verriere');
  useEffect(() => (lively && !calm() ? stroll() : undefined), [lively]);
  return on('pastille') && <Taps mark={sticker} />;
}

/** Le défilement déplace la lumière et fait se retourner les visiteurs arrêtés. */
function stroll() {
  let rest = 0;
  const visitors = () => document.querySelector('main .visitors');
  const scroll = () => {
    document.querySelector<HTMLElement>('main .skylight > i')?.style.setProperty('translate', `${Math.round(window.scrollY * 0.35)}px`);
    visitors()?.classList.add('awake');
    clearTimeout(rest);
    rest = window.setTimeout(() => visitors()?.classList.remove('awake'), 900);
  };
  window.addEventListener('scroll', scroll, { passive: true });
  return () => {
    window.removeEventListener('scroll', scroll);
    clearTimeout(rest);
    visitors()?.classList.remove('awake');
  };
}

let side = 1;
/** La gommette des œuvres vendues : collée, puis elle tombe, d'un côté puis de l'autre. */
const sticker: Parameters<typeof Taps>[0]['mark'] = (add) => {
  side = -side;
  add('gommette', [
    { transform: 'scale(2.4)', opacity: 0 },
    { transform: 'scale(.82)', opacity: 1, offset: 0.14 },
    { transform: 'none', opacity: 1, offset: 0.24 },
    { transform: 'none', opacity: 1, offset: 0.6 },
    { transform: `translate(${side * 50}px, 130px) rotate(${side * 250}deg)`, opacity: 0 },
  ], { duration: 1050, easing: 'ease-in' });
};

const div = (className: string, ...content: (Node | string)[]) => {
  const el = document.createElement('div');
  el.className = className;
  el.append(...content);
  return el;
};

/** Millisecondes. */
const APPROACH = 820;
const TURN = 780;

/** Deux murs qui se rejoignent dans un angle, vus du milieu de la pièce : on tourne la tête de l'un à l'autre. */
function turn(veil: HTMLElement, play: Play, leaving: HTMLElement, arriving: HTMLElement, forward: boolean) {
  const middle = veil.clientWidth / 2;
  const room = div('room', leaving, arriving);
  room.style.perspective = `${middle}px`;
  veil.append(room);
  const face = (angle: number) => ({ transform: `translateZ(${middle}px) rotateY(${angle}deg) translateZ(${-middle}px)` });
  const way = forward ? 1 : -1;
  const options = { duration: TURN, easing: 'cubic-bezier(.55,0,.25,1)' };
  for (const [wall, from, to] of [[leaving, 0, 0.32], [arriving, 0.32, 0]] as const) {
    const shade = div('shade');
    wall.append(shade);
    play(shade, [{ opacity: from }, { opacity: to }], options);
  }
  play(leaving, [face(0), face(-90 * way)], options);
  return { room, end: play(arriving, [face(90 * way), face(0)], options) };
}

/** Les murs, dans l'ordre de la navigation. */
const WALLS = ['/', '/etageres', '/envies', '/prets', '/statistiques', '/reglages'];
const rank = (path: string) => Math.max(0, WALLS.indexOf(path));

/** Le boîtier du film `path` sur un mur, s'il est à l'écran. */
function hung(wall: HTMLElement, path: string) {
  for (const link of wall.querySelectorAll(`a[href="${path}"]`)) {
    const spot = (link.querySelector('.cover') ?? link.closest('li')?.querySelector('.cover'))?.getBoundingClientRect();
    if (spot && spot.bottom > 0 && spot.top < window.innerHeight) return spot;
  }
}

/** Place du boîtier sur la fiche ; tant que le film charge, celle qu'il prendra. */
function framed(sheet: HTMLElement) {
  const cover = sheet.querySelector('.film-cover');
  if (cover) return cover.getBoundingClientRect();
  const { left, top, width } = sheet.getBoundingClientRect();
  const { paddingTop, paddingLeft } = getComputedStyle(sheet);
  const [pad, side] = [parseFloat(paddingTop), parseFloat(paddingLeft)];
  const wide = window.innerWidth >= 640;
  const size = wide ? 208 : 176;
  const x = wide ? Math.max(side, (width - 1024) / 2) : (width - size) / 2;
  return new DOMRect(left + x, top + pad + 44 + (wide ? 20 : -32), size, size * 1.5);
}

/** Films : on s'approche de l'affiche, puis on recule. Onglets : on tourne la tête vers le mur suivant. */
export const museumPassage: Scene = {
  allows: (move) => isOn(move === 'onglet' ? 'salles' : 'approche'),
  run({ move, from, veil, copy, page, box, now, play, free }) {
    const path = window.location.pathname;
    for (const el of copy.querySelectorAll<HTMLElement>('.skylight, .visitors')) el.style.setProperty('--heure', clock());
    copy.querySelectorAll('[data-accrochage]').forEach((el) => el.removeAttribute('data-accrochage'));
    // Les affiches de la nouvelle page sont déjà au mur pendant le mouvement.
    page.dataset.pose = '';
    const settle = (shaken: boolean) => {
      delete page.dataset.pose;
      for (const el of page.querySelectorAll<HTMLElement>('[data-accrochage="vient"]'))
        if (shaken) el.dataset.accrochage = 'bouge';
        else delete el.dataset.accrochage;
    };
    if (move === 'onglet') {
      const next = twin(page, now);
      next.querySelectorAll('[data-accrochage]').forEach((el) => el.removeAttribute('data-accrochage'));
      const { end } = turn(veil, play, div('wall', copy), div('wall', next), rank(path) > rank(from));
      return { end, tidy: () => settle(true) };
    }
    const opening = move === 'fiche';
    const veiled = div('wall', copy);
    veil.append(veiled);
    const [wall, sheet, origin, film] = opening ? [copy, page, box, path] : [page, copy, now, from];
    const a = hung(wall, film);
    const b = framed(sheet);
    if (a && b.bottom > 0) {
      const scale = b.width / a.width;
      const x = b.left - origin.left - (a.left - origin.left) * scale;
      const y = b.top - origin.top - (a.top - origin.top) * scale;
      const near = { transformOrigin: '0 0', transform: `translate(${x}px, ${y}px) scale(${scale})` };
      const far = { transformOrigin: '0 0', transform: 'none' };
      play(wall, opening ? [far, near] : [near, far], { duration: APPROACH, easing: 'cubic-bezier(.6,0,.2,1)' });
    }
    if (opening) play(veiled, STILL, { duration: APPROACH * 0.7 }).finished.then(free, () => {});
    else free();
    const end = play(veiled, opening
      ? [{ opacity: 1 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }]
      : [{ opacity: 1 }, { opacity: 0, offset: 0.26 }, { opacity: 0 }], { duration: APPROACH });
    return { end, tidy: () => settle(false) };
  },
};

/** On tourne la tête vers le nom d'une autre salle, qui s'efface devant le nouveau thème. */
export const enter = (title: string, arrive: () => void) =>
  interlude((veil, play, covered) => {
    const page = document.querySelector('main')!;
    const nav = document.querySelector('.app-nav')!.cloneNode(true) as HTMLElement;
    nav.inert = true;
    const { room, end } = turn(veil, play, div('wall', nav, twin(page, page.getBoundingClientRect())), div('wall room-name', title), true);
    end.finished.then(covered, () => {});
    // `forwards` : la salle ne s'efface pas avant l'heure.
    return play(room, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: TURN + 380, fill: 'forwards' });
  }, arrive);
