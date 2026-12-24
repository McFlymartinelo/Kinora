import { useState } from 'react';
import { type Theme, THEMES } from '../theme';
import { WINDOWS } from './Advent';
import { pull } from './Library';
import { useDeparture } from './Passage';
import { primaryButton } from './ui';

/** Fin de la cote de chaque thème, comme au dos d'un livre. */
const SHELFMARKS: Record<Theme, string> = {
  salle: 'SAL', videoclub: 'VID', galerie: 'GAL', bibliotheque: 'BIB', galaxie: 'GLX', noel: 'NOE', dune: 'DUN', terre: 'TER',
};

/** Choix du thème dans Bibliothèque : un meuble à tiroirs, d'où sort la fiche du thème choisi. */
export function Cabinet() {
  const [picked, setPicked] = useState<Theme>('bibliotheque');
  const [last, setLast] = useState<Theme>();
  const { label } = THEMES.find((t) => t.id === picked)!;
  const { leaving, depart } = useDeparture('passage', (arrive) => pull(label, arrive));
  return (
    <section aria-label="Affichage" className="mx-auto flex w-full max-w-md flex-col gap-4">
      <div>
        <div className="tray">
          {last && <Slip key={`${last}-${picked}`} theme={last} away />}
          <Slip key={picked} theme={picked} fresh={!!last} />
        </div>
        <div role="radiogroup" aria-label="Thème" className="cabinet">
          {THEMES.map((t) => (
            <label key={t.id} className="drawer">
              <input type="radio" name="theme" value={t.id} aria-label={t.label} checked={t.id === picked} disabled={leaving}
                onChange={() => {
                  setLast(picked);
                  setPicked(t.id);
                }}
                className="absolute top-8 left-1/2 size-1 opacity-0" />
              <span aria-hidden="true">{t.label}</span>
            </label>
          ))}
        </div>
      </div>
      {picked === 'bibliotheque' ? (
        <p className="flex min-h-13 items-center justify-center rounded-xl bg-raised font-semibold text-muted">Ton thème actuel</p>
      ) : (
        <button type="button" className={primaryButton} disabled={leaving} onClick={() => depart(picked)}>
          Choisir cette fiche<span className="sr-only"> : {label}</span>
        </button>
      )}
    </section>
  );
}

/** Fiche cartonnée d'un thème ; `away` : elle retourne dans son tiroir, `fresh` : elle en sort. */
function Slip({ theme, away, fresh }: { theme: Theme; away?: boolean; fresh?: boolean }) {
  const { label, hint } = THEMES.find((t) => t.id === theme)!;
  return (
    <div aria-hidden={away} className={`slip ${away ? 'slip-away' : fresh ? 'slip-fresh' : ''}`}>
      <p className="slip-head"><span>{label}</span><small aria-hidden="true">791.4 {SHELFMARKS[theme]}</small></p>
      <svg viewBox="0 0 80 58" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{WINDOWS[theme].scene}</svg>
      <p className="slip-hint">{hint}</p>
    </div>
  );
}
