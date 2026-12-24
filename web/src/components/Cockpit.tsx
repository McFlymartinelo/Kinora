import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { calm, useEffects } from '../effects';
import { setTheme, type Theme, THEMES } from '../theme';
import { warp } from './Galaxy';
import { BackIcon } from './icons';
import { primaryButton } from './ui';

/** Surface et halo de chaque planète. */
const PLANETS: Record<Theme, { surface: string; halo: string; ring?: true }> = {
  salle: { surface: '#0a0a0d', halo: '#ffffff88' },
  videoclub: { surface: 'repeating-linear-gradient(12deg, #ffcf33 0 22px, #ffb300 22px 34px, #ff7a59 34px 40px)', halo: '#ffcf3388', ring: true },
  galerie: { surface: 'radial-gradient(circle at 60% 70%, #cfd9e4 0 20%, #0000 21%), radial-gradient(circle at 30% 45%, #dfe6ee 0 14%, #0000 15%), #f6f8fb', halo: '#ffffff77' },
  bibliotheque: { surface: 'repeating-linear-gradient(-6deg, #8a5a30 0 12px, #6b4122 12px 20px, #a9683a 20px 25px)', halo: '#c98b5088', ring: true },
  galaxie: { surface: 'radial-gradient(circle at 70% 60%, #4c7fe0 0 12%, #0000 30%), radial-gradient(circle at 35% 70%, #1c3f8f 0 18%, #0000 36%), #16306e', halo: '#4c7fe0aa' },
  noel: { surface: 'radial-gradient(ellipse at 50% 0, #fff 0 30%, #0000 32%), radial-gradient(ellipse at 50% 104%, #fff 0 22%, #0000 24%), #17573f', halo: '#c5ddd288' },
  dune: { surface: 'repeating-radial-gradient(ellipse at 20% 120%, #e3a868 0 12px, #c98848 12px 16px, #f0c48d 16px 28px)', halo: '#f4a45a99' },
  terre: { surface: 'radial-gradient(circle at 60% 40%, #7d9a5e 0 16%, #0000 18%), radial-gradient(circle at 34% 62%, #5c7d4c 0 22%, #0000 24%), radial-gradient(circle at 66% 76%, #ecbf55 0 8%, #0000 10%), #2f5560', halo: '#ecbf5577' },
};
const HERE = THEMES.findIndex((t) => t.id === 'galaxie');

/** Choix du thème dans le thème Galaxie : chaque thème est une planète derrière la verrière. */
export function Cockpit() {
  const orbs = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(HERE);
  const [leaving, setLeaving] = useState(false);
  // Planète visée par un bouton ou une flèche : celles que l'on croise en route ne comptent pas.
  const target = useRef<number | null>(null);
  const shown = useRef(HERE);
  const cancel = useRef<(() => void) | undefined>(undefined);
  const isOn = useEffects();
  useEffect(() => () => cancel.current?.(), []);

  const step = () => orbs.current!.firstElementChild!.getBoundingClientRect().width;
  const show = (i: number) => {
    shown.current = i;
    setAt(i);
  };
  const go = (i: number) => {
    if (leaving || !THEMES[i]) return;
    target.current = i;
    show(i);
    orbs.current!.scrollTo({ left: i * step(), behavior: calm() ? 'auto' : 'smooth' });
  };
  // La même planète reste au centre quand la largeur change.
  useLayoutEffect(() => {
    const el = orbs.current!;
    const centre = () => {
      target.current = shown.current;
      el.scrollLeft = shown.current * step();
    };
    centre();
    const size = new ResizeObserver(centre);
    size.observe(el);
    return () => size.disconnect();
  }, []);
  const scrolled = () => {
    const place = orbs.current!.scrollLeft / step();
    const i = Math.min(THEMES.length - 1, Math.max(0, Math.round(place)));
    if (target.current !== null) {
      if (Math.abs(place - target.current) < 0.05) target.current = null;
    } else if (i !== shown.current) show(i);
  };
  const byHand = () => {
    target.current = null;
  };

  const { id, label, hint } = THEMES[at]!;
  const depart = () => {
    const arrive = () => {
      setTheme(id);
      // Ce bouton disparaît avec le cockpit.
      requestAnimationFrame(() => document.querySelector('h1')?.focus());
    };
    window.scrollTo(0, 0);
    if (calm() || !isOn('saut')) return arrive();
    setLeaving(true);
    cancel.current = warp(arrive);
  };
  const arrow = 'absolute top-21 z-1 grid size-12 place-items-center rounded-full bg-surface disabled:opacity-40';
  return (
    <section aria-label="Affichage" className="flex flex-col gap-3">
      <div className="deck relative h-80 overflow-hidden max-lg:-mx-5 lg:rounded-2xl" data-leaving={leaving || undefined}>
        <div ref={orbs} role="radiogroup" aria-label="Thème" onScroll={scrolled} onPointerDown={byHand} onWheel={byHand} onTouchStart={byHand}
          className="orbs absolute inset-0 flex snap-x snap-mandatory overflow-x-auto px-[26%] [scrollbar-width:none]">
          {THEMES.map((t, i) => (
            <label key={t.id} className="orb relative flex shrink-0 basis-full cursor-pointer snap-center flex-col items-center pt-9">
              <input type="radio" name="theme" value={t.id} aria-label={t.label} checked={i === at} onChange={() => go(i)} className="absolute top-27 size-1 opacity-0" />
              <span aria-hidden="true" className={`ball ${PLANETS[t.id].ring ? 'ring-planet' : ''}`}
                style={{ '--surface': PLANETS[t.id].surface, '--halo': PLANETS[t.id].halo } as CSSProperties} />
              <span aria-hidden="true" className="orb-name mt-3.5 text-center text-lg leading-tight font-bold">{t.label}</span>
            </label>
          ))}
        </div>
        <svg viewBox="0 0 372 320" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
          <path fill="#1b2133" fillRule="evenodd" d="M0 0h372v320H0zM48 12 10 150l34 118h284l34-118L324 12z" />
          <path fill="none" stroke="#3a445e" strokeWidth="2" vectorEffect="non-scaling-stroke" d="M48 12 10 150l34 118h284l34-118L324 12z" />
          <path fill="#131828" d="M0 320v-46l52-14h268l52 14v46z" />
          <path fill="#ffe81f" d="M70 284h20v5H70zM96 284h20v5H96z" />
          <path fill="#3ee06c" d="M122 284h20v5h-20z" />
          <path fill="#ff5b4d" d="M248 284h8v5h-8z" />
          <path fill="#4fc0ff" d="M264 284h8v5h-8zM280 284h8v5h-8z" />
          <path stroke="#3a445e" strokeWidth="2" vectorEffect="non-scaling-stroke" d="M60 302h252" />
        </svg>
        <button type="button" aria-label="Thème précédent" disabled={at === 0} onClick={() => go(at - 1)} className={`${arrow} left-3.5`}><BackIcon size={20} /></button>
        <button type="button" aria-label="Thème suivant" disabled={at === THEMES.length - 1} onClick={() => go(at + 1)} className={`${arrow} right-3.5 *:rotate-180`}><BackIcon size={20} /></button>
      </div>
      <p className="text-center text-sm text-muted">{hint}</p>
      {at === HERE ? (
        <p className="flex min-h-13 items-center justify-center rounded-xl bg-raised font-semibold text-muted">Tu es ici</p>
      ) : (
        <button type="button" className={primaryButton} disabled={leaving} onClick={depart}>
          Mettre le cap<span className="sr-only"> sur {label}</span>
        </button>
      )}
    </section>
  );
}

/** Les plans de la collection, en projection, à côté de la sauvegarde. */
export const Plans = () => (
  <svg viewBox="0 0 96 112" aria-hidden="true" className="plans w-20 shrink-0 self-center">
    <path d="M20 20h56L62 96H34z" fill="#4fc0ff33" />
    <path d="M30 14h14v22H30zM50 14h14v22H50zM30 42h14v22H30zM50 42h14v22H50z" fill="none" stroke="#7fd4ff" strokeWidth="2" />
    <ellipse cx="48" cy="99" rx="24" ry="5" fill="#bfe9ff" />
    <ellipse cx="48" cy="99" rx="34" ry="9" fill="none" stroke="#3fb4ff" />
  </svg>
);
