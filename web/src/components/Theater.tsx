import { useEffect } from 'react';
import { calm, isOn, useEffects } from '../effects';
import { interlude, type Play, type Scene, STILL, titleOf } from './Passage';
import { Taps } from './Weather';

/* Le mouvement du thème Salle obscure : projecteur et public, lampe de l'ouvreuse, lever de rideau et pellicule. */

/** Dernier lien suivi : le même film peut être affiché dans plusieurs rangées. */
let followed: { path: string; spot: DOMRect } | undefined;
const note = (e: MouseEvent) => {
  const link = (e.target as Element).closest?.('a');
  const spot = link?.querySelector('.cover')?.getBoundingClientRect();
  if (link && spot) followed = { path: link.pathname, spot };
};

export function Theater() {
  const on = useEffects();
  const lively = on('public');
  useEffect(() => {
    window.addEventListener('click', note, true);
    return () => window.removeEventListener('click', note, true);
  }, []);
  useEffect(() => (lively && !calm() ? stir() : undefined), [lively]);
  return on('torche') && <Taps mark={torch} />;
}

/** Le défilement balance le faisceau et agite le public ; rien ne tourne quand la page est immobile. */
function stir() {
  let scrolled = window.scrollY;
  let frame = 0;
  let rest = 0;
  let sway = 0;
  let speed = 0;
  const swing = () => {
    speed = (speed - sway * 0.02) * 0.965;
    sway += speed * 0.5;
    const still = Math.abs(sway) < 0.05 && Math.abs(speed) < 0.05;
    document.querySelector<HTMLElement>('main .beam')?.style.setProperty('rotate', still ? '0deg' : `${sway.toFixed(2)}deg`);
    frame = still ? 0 : requestAnimationFrame(swing);
  };
  const scroll = () => {
    speed += Math.max(-30, Math.min(30, window.scrollY - scrolled)) * 0.05;
    scrolled = window.scrollY;
    frame ||= requestAnimationFrame(swing);
    document.querySelector('main .crowd')?.classList.add('stirred');
    clearTimeout(rest);
    rest = window.setTimeout(() => document.querySelector('main .crowd')?.classList.remove('stirred'), 1300);
  };
  window.addEventListener('scroll', scroll, { passive: true });
  return () => {
    window.removeEventListener('scroll', scroll);
    cancelAnimationFrame(frame);
    clearTimeout(rest);
  };
}

/** Le rond de lumière de l'ouvreuse. */
const torch: Parameters<typeof Taps>[0]['mark'] = (add) => {
  add('torch', [
    { transform: 'translate(30px, 90px) scale(.35, .5)', opacity: 0 },
    { transform: 'none', opacity: 0.9, offset: 0.2 },
    { transform: 'translate(-5px, 3px)', opacity: 0.85, offset: 0.55 },
    { transform: 'scale(1.25)', opacity: 0 },
  ], { duration: 900 });
};

/** Millisecondes : le rideau se ferme, reste fermé, puis s'ouvre. */
const SHUT = 430;
const HELD = 240;
const OPEN = 720;
const DRAWN = { transform: 'none' };
const GONE = { transform: 'scaleX(0)' };
const RAISED = { transform: 'translateY(-110%)' };

/** L'affiche sous le projecteur, ou le titre si l'affiche manque. */
function headline(poster: Element | null | undefined, title: string) {
  const star = document.createElement('div');
  star.className = poster ? 'star' : 'star star-title';
  if (poster) {
    const copy = poster.cloneNode(true) as HTMLElement;
    copy.removeAttribute('loading');
    star.append(copy);
  } else star.textContent = title;
  return star;
}

/**
 * Ferme le rideau, appelle `covered`, puis l'ouvre. L'affiche `star` vient de `from`,
 * ou rejoint la place rendue par `place` une fois la page prête.
 */
function drape(veil: HTMLElement, play: Play, covered: () => void, star: HTMLElement, from?: DOMRect, place?: () => DOMRect | undefined) {
  const box = document.createElement('div');
  box.className = 'drape';
  box.innerHTML = '<div class="velvet"></div><div class="velvet"></div><div class="valance"></div><div class="spot"></div>';
  box.append(star);
  veil.append(box);
  const [left, right] = box.querySelectorAll('.velvet');
  const valance = box.querySelector('.valance')!;
  const spot = box.querySelector('.spot')!;
  const rest = star.getBoundingClientRect();
  const fly = (to: DOMRect) => ({ transform: `translate(${to.left - rest.left}px, ${to.top - rest.top}px) scale(${to.width / rest.width})` });
  const shut: KeyframeAnimationOptions = { duration: SHUT, easing: 'cubic-bezier(.35,0,.25,1)' };
  // `forwards` : l'ouverture ne remplace pas la fermeture avant l'heure.
  const open: KeyframeAnimationOptions = { duration: OPEN, delay: SHUT + HELD, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'forwards' };

  play(left!, [GONE, DRAWN], shut);
  play(right!, [GONE, DRAWN], shut);
  play(valance, [RAISED, DRAWN], shut);
  play(spot, [{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(.2)', opacity: 0, offset: 0.5 }, { transform: 'none', opacity: 1 }], { duration: SHUT });
  play(star, from ? [{ ...fly(from), opacity: 1 }, { ...DRAWN, opacity: 1 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], shut);
  play(box, STILL, { duration: SHUT }).finished.then(covered, () => {});

  play(spot, [{ transform: 'none', opacity: 1 }, { transform: 'scale(3.5)', opacity: 0 }], { ...open, duration: 460 });
  play(valance, [DRAWN, RAISED], open);
  play(box, STILL, { duration: SHUT + HELD }).finished.then(() => {
    const to = place?.();
    play(star, to
      ? [{ ...DRAWN, opacity: 1 }, { ...fly(to), opacity: 1, offset: 0.85 }, { ...fly(to), opacity: 0 }]
      : [{ ...DRAWN, opacity: 1 }, { transform: 'translate(-60%, -60%) scale(2.2)', opacity: 0 }],
    { duration: to ? OPEN : 380, easing: 'cubic-bezier(.5,0,.2,1)' });
  }, () => {});
  play(left!, [DRAWN, GONE], open);
  return play(right!, [DRAWN, GONE], open);
}

/** Les images de la pellicule, dans l'ordre de la navigation. */
const FRAMES = [
  ['/', 'Ma collection'], ['/etageres', 'Étagères'], ['/envies', 'Mes envies'], ['/prets', 'Mes prêts'], ['/statistiques', 'Statistiques'], ['/reglages', 'Réglages'],
] as const;
const rank = (path: string) => Math.max(0, FRAMES.findIndex(([to]) => to === path));
/** Écart entre deux images, en pixels. */
const GAP = 26;

/** Films derrière le rideau, onglets sur la pellicule. */
export const theaterPassage: Scene = {
  allows: (move) => isOn(move === 'onglet' ? 'pellicule' : 'rideau'),
  run({ move, from, veil, copy, page, now, play, free }) {
    if (move === 'onglet') {
      const [a, b] = [rank(from), rank(window.location.pathname)];
      const forward = b > a;
      // La page qui arrive est une copie, le temps du mouvement.
      const next = page.cloneNode(true) as HTMLElement;
      next.inert = true;
      next.querySelectorAll('[data-affiche]').forEach((el) => el.removeAttribute('data-affiche'));
      Object.assign(next.style, { position: 'absolute', zIndex: '0', margin: '0', left: `${now.left}px`, top: `${now.top}px`, width: `${now.width}px` });
      const frame = (content: HTMLElement | string) => {
        const el = document.createElement('div');
        el.className = typeof content === 'string' ? 'frame frame-title' : 'frame';
        el.append(content);
        return el;
      };
      const between = FRAMES.slice(Math.min(a, b) + 1, Math.max(a, b)).slice(0, 2).map(([, title]) => frame(title));
      const frames = forward ? [frame(copy), ...between, frame(next)] : [frame(next), ...between, frame(copy)];
      const strip = document.createElement('div');
      strip.className = 'strip';
      const track = document.createElement('div');
      track.className = 'strip-track';
      const width = veil.clientWidth;
      frames.forEach((el, i) => {
        el.style.left = `${i * (width + GAP)}px`;
        el.style.width = `${width}px`;
      });
      track.style.width = `${frames.length * (width + GAP) - GAP}px`;
      track.append(...frames);
      strip.append(track);
      // La brûlure qui annonce le changement de bobine.
      const cue = document.createElement('i');
      cue.className = 'cue';
      veil.append(strip, cue);
      const duration = 640 + between.length * 110;
      const end = { transform: `translateX(${-(frames.length - 1) * (width + GAP)}px)` };
      play(cue, [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 200 });
      play(strip, [DRAWN, { transform: 'scale(.76)', offset: 0.28 }, { transform: 'scale(.76)', offset: 0.72 }, DRAWN], { duration, easing: 'ease-in-out' });
      return { end: play(track, forward ? [DRAWN, end] : [end, DRAWN], { duration, easing: 'cubic-bezier(.65,0,.3,1)' }) };
    }
    veil.classList.add('overall');
    const back = move === 'retour';
    const path = window.location.pathname;
    // La copie est transparente par endroits : la nouvelle page attend que le rideau la cache.
    play(page, [{ opacity: 0 }, { opacity: 0 }], { duration: SHUT, fill: 'none' });
    const covered = () => {
      copy.style.visibility = 'hidden';
      free();
    };
    if (!back) {
      const poster = copy.querySelector(`a[href="${path}"] .cover > :first-child`);
      return { end: drape(veil, play, covered, headline(poster, titleOf(page, copy, path)), poster && followed?.path === path ? followed.spot : undefined) };
    }
    /** L'affiche du film quitté la plus proche de celle qu'on avait touchée, si elle est à l'écran. */
    const place = () => {
      const { left, top } = followed?.path === from ? followed.spot : { left: 0, top: 0 };
      const far = (r: DOMRect) => Math.hypot(r.left - left, r.top - top);
      return [...page.querySelectorAll(`a[href="${from}"] .cover`)].map((el) => el.getBoundingClientRect())
        .filter((r) => r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth).sort((x, y) => far(x) - far(y))[0];
    };
    const star = headline(copy.querySelector('.film-cover > :first-child'), copy.querySelector('h1')?.textContent ?? 'Kinora');
    return { end: drape(veil, play, covered, star, undefined, place) };
  },
};

/** Le rideau se ferme sur la Salle obscure et s'ouvre sur un autre thème, sans changer de page. */
export const raise = (title: string, arrive: () => void) =>
  interlude((veil, play, covered) => drape(veil, play, covered, headline(null, title)), arrive);
