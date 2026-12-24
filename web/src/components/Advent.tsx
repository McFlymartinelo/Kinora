import type { ReactNode } from 'react';
import { useState } from 'react';
import { type Theme, THEMES } from '../theme';
import { useDeparture } from './Passage';
import { primaryButton } from './ui';
import { unwrap } from './Winter';

/** Fenêtre de chaque thème : place en pour cent sur la façade, jour peint sur les volets, et vue de 80 × 70. */
export const WINDOWS: Record<Theme, { x: number; y: number; day: number; scene: ReactNode }> = {
  salle: { x: 31, y: 10.5, day: 7, scene: <><path d="M0 0h80v70H0z" fill="#000" /><path d="M12 12h56v30H12z" fill="#dfe6f5" /><path d="M0 70V54q10-10 20 0 10-10 20 0 10-10 20 0 10-10 20 0v16z" fill="#262b36" /></> },
  videoclub: { x: 69, y: 10.5, day: 12, scene: <><path d="M0 0h80v70H0z" fill="#ffcf33" /><circle cx="40" cy="35" r="24" fill="#6a35d0" /><path d="M33 23v24l20-12z" fill="#fff" /></> },
  galerie: { x: 18, y: 42, day: 3, scene: <><path d="M0 0h80v70H0z" fill="#fff" /><path d="M12 14h24v34H12z" fill="#2458d3" /><path d="M44 14h24v34H44z" fill="#d6dce6" /><path d="M0 60h80" stroke="#14171c" strokeWidth="3" /></> },
  bibliotheque: { x: 50, y: 42, day: 19, scene: <><path d="M0 0h80v70H0z" fill="#4a2a14" /><path d="M8 8h8v24H8zM40 8h8v24h-8zM22 42h8v22h-8z" fill="#b5402f" /><path d="M18 12h8v20h-8zM52 10h12v22H52zM8 40h12v24H8z" fill="#e0b25a" /><path d="M28 9h10v23H28zM34 44h14v20H34zM54 40h10v24H54z" fill="#3f7f73" /><path d="M0 34h80M0 66h80" stroke="#a9743c" strokeWidth="4" /></> },
  galaxie: { x: 82, y: 42, day: 8, scene: <><path d="M0 0h80v70H0z" fill="#05060b" /><g fill="#fff"><circle cx="12" cy="12" r="1.5" /><circle cx="60" cy="10" r="1.5" /><circle cx="70" cy="40" r="1.2" /><circle cx="24" cy="56" r="1.5" /></g><circle cx="52" cy="32" r="15" fill="#7a8295" /><circle cx="47" cy="27" r="4" fill="#4b5264" /><path d="M8 60 42 22" stroke="#6fd0ff" strokeWidth="3.5" strokeLinecap="round" /></> },
  dune: { x: 18, y: 69, day: 16, scene: <><path d="M0 0h80v70H0z" fill="#f2c890" /><circle cx="56" cy="20" r="10" fill="#fff1cf" /><path d="M0 46q20-22 42-4t38-8v36H0z" fill="#c97a3c" /><path d="M0 58q26-12 46 0t34-2v14H0z" fill="#8a4a1c" /></> },
  noel: { x: 50, y: 69, day: 24, scene: <><path d="M0 0h80v70H0z" fill="#a31a2a" /><path d="M40 8 54 28h-7l12 16h-8l12 14H17l12-14h-8l12-16h-7z" fill="#1f7a55" /><path d="M0 58h80v12H0z" fill="#fff" /><circle cx="40" cy="9" r="4" fill="#ffd166" /><circle cx="34" cy="34" r="3" fill="#ffd166" /><circle cx="48" cy="47" r="3" fill="#ff8b7e" /></> },
  terre: { x: 82, y: 69, day: 5, scene: <><path d="M0 0h80v70H0z" fill="#2b3b40" /><circle cx="60" cy="16" r="6" fill="#e4f1f5" /><path d="M0 52 22 22l12 16L50 12l30 42v16H0z" fill="#51685f" /><path d="M50 12l-9 14 9-4 10 5z" fill="#fff" /><path d="M0 58h80v12H0z" fill="#1b2420" /></> },
};
const BRICKS = Array.from({ length: 22 }, (_, i) => `M${20 + ((i * 73) % 300)} ${206 + ((i * 47) % 240)}h${14 + (i % 3) * 6}`).join('');

/** Choix du thème dans Noël : une maison dont les volets s'ouvrent comme un calendrier de l'avent. */
export function Advent() {
  const [picked, setPicked] = useState<Theme>('noel');
  const { leaving, depart } = useDeparture('cadeau', unwrap);
  const { label, hint } = THEMES.find((t) => t.id === picked)!;
  return (
    <section aria-label="Affichage" className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Thème" className="@container relative mx-auto mt-4 aspect-352/480 w-full max-w-md">
        <svg viewBox="0 0 352 480" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full">
          <path d="M270 6h34v80h-34z" fill="#7d2a20" />
          <path d="M264 2q23-8 46 0v12h-46z" fill="#fff" />
          <path d="M14 180h324v290H14z" fill="#8c2f24" />
          <path d={BRICKS} stroke="#a8483a" strokeWidth="4" strokeLinecap="round" />
          <path d="M72 30h208l66 150H6z" fill="#5b231b" />
          <path d="M62 34q0-16 18-18 96-10 192 0 18 2 18 18l64 142-18 4-62-136H78L16 180l-18-4z" fill="#fff" />
          <path d="M-6 174q0-8 10-8h344q10 0 10 8 0 14-12 14-8 0-12-6-4 16-13 16t-13-14q-6 8-14 8t-14-8q-5 22-14 22t-14-22q-8 8-16 8t-16-8q-6 14-14 14t-14-14q-8 8-16 8t-16-8q-6 20-14 20t-14-20q-8 8-16 8t-16-8q-6 14-14 14t-14-14q-8 8-16 8t-16-8q-6 18-14 18t-14-18q-5 4-14 4-13 0-13-14z" fill="#fff" />
          <path d="M-6 466q40-12 90-6t96-4 100 4 78-2v24H-6z" fill="#fff" />
        </svg>
        {THEMES.map((t) => {
          const { x, y, day, scene } = WINDOWS[t.id];
          return (
            <label key={t.id} className="window" style={{ left: `${x}%`, top: `${y}%` }}>
              <input type="radio" name="theme" value={t.id} aria-label={t.label} checked={t.id === picked} disabled={leaving} onChange={() => setPicked(t.id)}
                className="absolute top-10 left-1/2 size-1 opacity-0" />
              <span aria-hidden="true" className="pane">
                <svg viewBox="0 0 80 70" preserveAspectRatio="xMidYMid slice">{scene}</svg>
                <span className="shutter"><span>{day}</span></span>
                <span className="shutter"><span>{day}</span></span>
              </span>
              <span aria-hidden="true">{t.label}</span>
            </label>
          );
        })}
      </div>
      <p className="text-center text-sm text-muted">{hint}</p>
      {picked === 'noel' ? (
        <p className="flex min-h-13 items-center justify-center rounded-xl bg-raised font-semibold text-muted">Tu es ici</p>
      ) : (
        <button type="button" className={primaryButton} disabled={leaving} onClick={() => depart(picked)}>
          Entrer par cette fenêtre<span className="sr-only"> : {label}</span>
        </button>
      )}
    </section>
  );
}
