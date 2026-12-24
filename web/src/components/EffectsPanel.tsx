import type { CSSProperties } from 'react';
import { calm, type Effect, EFFECTS, turnOff, useEffects } from '../effects';
import type { Theme } from '../theme';

/** Noms des préréglages : tout, sans les transitions, rien. */
const PRESETS: Record<Theme, [string, string, string]> = {
  salle: ['Séance du soir', 'Séance calme', 'Relâche'],
  videoclub: ['Nuit blanche', 'Séance calme', 'Pause'],
  galerie: ['Vernissage', 'Visite calme', 'Mur blanc'],
  bibliotheque: ['Grande salle', 'Lecture calme', 'Silence'],
  galaxie: ['Plein régime', 'Croisière', 'Tout couper'],
  dune: ['Tempête', 'Brise', 'Calme plat'],
  terre: ['Grande quête', 'Promenade', 'Coin du feu'],
  noel: ['Réveillon', 'Flânerie', 'Douce nuit'],
};
/** Aperçu animé de chaque effet de Galaxie : nombre d'éléments, dessinés dans cockpit.css. */
const PIECES: Partial<Record<Effect, number>> = { saut: 8, volet: 2, sabres: 3, holo: 2, generique: 1, ciel: 6 };

/** Interrupteurs des effets d'un thème ; leur forme vient de `.effect-switch`, propre à chacun. */
export function EffectsPanel({ theme }: { theme: Theme }) {
  const isOn = useEffects();
  const effects = EFFECTS[theme];
  const off = effects.filter((e) => !isOn(e.id)).map((e) => e.id);
  const presets = [[], effects.filter((e) => !e.calm).map((e) => e.id), effects.map((e) => e.id)];
  return (
    <section className="rounded-2xl bg-surface p-5">
      <h2 className="font-display text-lg font-bold">Effets</h2>
      <p className="text-sm text-muted">
        {calm() ? 'Les animations sont réduites sur cet appareil : la plupart des effets restent fixes.' : 'Sur cet appareil seulement.'}
      </p>
      <div role="group" aria-label="Préréglages" className="mt-4 mb-2 grid grid-cols-3 gap-1 rounded-lg bg-bg p-1">
        {presets.map((ids, i) => (
          <button key={i} type="button" aria-pressed={ids.join() === off.join()} onClick={() => turnOff(theme, ids)}
            className="min-h-11 rounded-md px-1 text-sm leading-tight font-semibold text-muted aria-pressed:bg-raised aria-pressed:text-accent">
            {PRESETS[theme][i]}
          </button>
        ))}
      </div>
      <ul>
        {effects.map((e) => (
          <li key={e.id} className="border-t border-line">
            <label className="effect flex cursor-pointer items-center gap-3.5 py-3">
              {PIECES[e.id] && (
                <span aria-hidden="true" className={`demo demo-${e.id} shrink-0`}>
                  {Array.from({ length: PIECES[e.id]! }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}
                </span>
              )}
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block font-semibold">{e.label}</span>
                <span id={`effet-${e.id}`} className="block text-sm text-muted">{e.hint}</span>
              </span>
              <input type="checkbox" role="switch" aria-label={e.label} aria-describedby={`effet-${e.id}`} checked={isOn(e.id)} className="effect-switch shrink-0"
                onChange={(event) => turnOff(theme, event.target.checked ? off.filter((id) => id !== e.id) : [...off, e.id])} />
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
