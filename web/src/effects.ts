import { useSyncExternalStore } from 'react';

/** Effets du thème Galaxie, chacun débrayable. `calm` : gardé par le préréglage sans transitions. */
export const EFFECTS = [
  { id: 'saut', label: 'Saut en hyperespace', hint: 'Quand on ouvre un film', calm: false },
  { id: 'volet', label: 'Volet', hint: 'Entre les pages', calm: false },
  { id: 'sabres', label: 'Sabres animés', hint: "Ils s'allument sous les films", calm: true },
  { id: 'holo', label: 'Hologrammes', hint: 'Pour les films prêtés', calm: true },
  { id: 'generique', label: 'Générique', hint: 'Un bouton sur la fiche', calm: true },
  { id: 'ciel', label: 'Ciel vivant', hint: 'Étoiles et vaisseaux', calm: true },
] as const;
export type Effect = (typeof EFFECTS)[number]['id'];

const KEY = 'kinora-galaxie-sans';
const listeners = new Set<() => void>();
const root = document.documentElement;

/** Effets coupés, séparés par des espaces ; `data-sans` les donne aussi aux styles. */
let off = '';
const apply = (ids: string[]) => {
  off = EFFECTS.filter((e) => ids.includes(e.id)).map((e) => e.id).join(' ');
  root.dataset.sans = off;
  listeners.forEach((notify) => notify());
};

export const isOn = (id: Effect) => !off.split(' ').includes(id);

/** Comme le thème, le choix reste sur cet appareil. */
export function turnOff(ids: Effect[]) {
  apply(ids);
  try {
    localStorage.setItem(KEY, off);
  } catch {
    // Navigation privée : le choix vaut jusqu'à la fermeture.
  }
}

/** Redessine le composant quand un effet change ; se lit ensuite avec `isOn`. */
export function useEffects() {
  useSyncExternalStore((notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
  }, () => off);
  return isOn;
}

try {
  apply((localStorage.getItem(KEY) ?? '').split(' '));
} catch {
  apply([]);
}
