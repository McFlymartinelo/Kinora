import { type CSSProperties, useState } from 'react';
import { type Theme, THEMES } from '../theme';
import { WINDOWS } from './Advent';
import { insert, noise } from './Club';
import { useDeparture } from './Passage';
import { primaryButton } from './ui';

const KEYS = ['#b9c2d6', '#ffcf33', '#fff', '#e0a25a', '#8fd0ff', '#7fdc9a', '#ffb27a', '#d6c46a'];

/** Choix du thème dans Vidéoclub : un téléviseur et sa télécommande, une chaîne par thème. */
export function Channels() {
  const [picked, setPicked] = useState<Theme>('videoclub');
  const [zaps, setZaps] = useState(0);
  const at = THEMES.findIndex((t) => t.id === picked);
  const { label, hint } = THEMES[at]!;
  const { leaving, depart } = useDeparture('cassette', (arrive) => insert(label, arrive));
  return (
    <section aria-label="Affichage" className="mx-auto flex w-full max-w-md flex-col gap-4">
      <div aria-hidden="true" className="tv">
        <div className="tv-glass">
          <svg viewBox="0 0 80 70" preserveAspectRatio="xMidYMid slice">{WINDOWS[picked].scene}</svg>
          {zaps > 0 && <i key={zaps} className="tv-static" style={{ backgroundImage: noise() }} />}
          <p>{at + 1} · {label}</p>
        </div>
        <i className="tv-knob" /><i className="tv-knob" /><i className="tv-knob" />
      </div>
      <div role="radiogroup" aria-label="Thème" className="remote">
        {THEMES.map((t, i) => (
          <label key={t.id} className="channel" style={{ '--touche': KEYS[i] } as CSSProperties}>
            <input type="radio" name="theme" value={t.id} aria-label={t.label} checked={t.id === picked} disabled={leaving}
              onChange={() => {
                setPicked(t.id);
                setZaps(zaps + 1);
              }}
              className="absolute top-6 left-6 size-1 opacity-0" />
            <span aria-hidden="true" className="channel-key">{i + 1}</span>
            <span aria-hidden="true">{t.label}</span>
          </label>
        ))}
      </div>
      <p className="text-center text-sm text-muted">{hint}</p>
      {picked === 'videoclub' ? (
        <p className="flex min-h-13 items-center justify-center rounded-xl bg-raised font-semibold text-muted">Tu regardes cette chaîne</p>
      ) : (
        <button type="button" className={primaryButton} disabled={leaving} onClick={() => depart(picked)}>
          Passer sur cette chaîne<span className="sr-only"> : {label}</span>
        </button>
      )}
    </section>
  );
}
