import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { calm, isOn } from '../effects';
import { setTheme, type Theme, THEMES } from '../theme';
import { swallow } from './Dune';
import { primaryButton } from './ui';

/** Ce que l'on aperçoit au fond de chaque alcôve. */
const NICHES: Record<Theme, string> = {
  salle: 'linear-gradient(#f0744a, #000 70%)',
  videoclub: 'radial-gradient(circle at 50% 70%, #ff7a59 0 22%, #0000 23%), #ffcf33',
  galerie: 'linear-gradient(#0000 55%, #b9c4d0 55% 57%, #0000 57%), #f6f8fb',
  bibliotheque: 'repeating-linear-gradient(#6b4122 0 22px, #c98b50 22px 27px)',
  galaxie: 'linear-gradient(#0000 78%, #ffe81f 78% 81%, #0000 81%), radial-gradient(circle at 80% 30%, #2f62c4 0 24%, #0000 26%), #05060b',
  noel: 'radial-gradient(ellipse at 50% 110%, #fff 0 34%, #0000 36%), #a31a2a',
  dune: 'radial-gradient(circle at 66% 44%, #fdebc8 0 20%, #0000 22%), radial-gradient(ellipse at 20% 112%, #b9602a 0 46%, #0000 47%), #eda158',
  terre: 'conic-gradient(from 145deg at 50% 46%, #43554b 0 70deg, #0000 0), linear-gradient(#111a1d, #c8652a)',
};

/** Choix du thème dans le thème Dune : chaque thème est une alcôve creusée dans la roche. */
export function Sietch() {
  const [picked, setPicked] = useState<Theme>('dune');
  const [leaving, setLeaving] = useState(false);
  const cancel = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => cancel.current?.(), []);
  const { label, hint } = THEMES.find((t) => t.id === picked)!;
  const join = () => {
    const arrive = () => {
      window.scrollTo(0, 0);
      setTheme(picked);
      // Ce bouton disparaît avec les alcôves.
      requestAnimationFrame(() => document.querySelector('h1')?.focus());
    };
    if (calm() || !isOn('ver')) return arrive();
    setLeaving(true);
    cancel.current = swallow(arrive);
  };
  return (
    <section aria-label="Affichage" className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Thème" className="rock grid grid-cols-4 gap-x-1.5 gap-y-4 px-4 pt-8 pb-6 max-lg:-mx-5 sm:gap-x-4">
        {THEMES.map((t) => (
          <label key={t.id} className="niche relative min-w-0 cursor-pointer text-center text-[clamp(0.75rem,3.6vw,0.875rem)] leading-tight">
            <input type="radio" name="theme" value={t.id} aria-label={t.label} checked={t.id === picked} disabled={leaving} onChange={() => setPicked(t.id)}
              className="absolute top-12 left-1/2 size-1 opacity-0" />
            <span aria-hidden="true" className="hollow" style={{ '--fond': NICHES[t.id] } as CSSProperties} />
            <span aria-hidden="true" className="block">{t.label}</span>
          </label>
        ))}
      </div>
      <p className="text-center text-sm text-muted">{hint}</p>
      {picked === 'dune' ? (
        <p className="flex min-h-13 items-center justify-center rounded-xl bg-raised font-semibold text-muted">Tu es ici</p>
      ) : (
        <button type="button" className={primaryButton} disabled={leaving} onClick={join}>
          Rejoindre cette alcôve<span className="sr-only"> : {label}</span>
        </button>
      )}
    </section>
  );
}
