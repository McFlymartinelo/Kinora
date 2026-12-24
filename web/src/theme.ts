import { useSyncExternalStore } from 'react';

/** `bar` : couleur de la barre du téléphone. Les autres couleurs sont dans index.css et univers.css. */
export const THEMES = [
  { id: 'salle', label: 'Salle obscure', hint: 'Noir, affiches en grand', bar: '#000000' },
  { id: 'videoclub', label: 'Vidéoclub', hint: 'Jaune, rond et joyeux', bar: '#ffcf33' },
  { id: 'galerie', label: 'Galerie claire', hint: 'Blanc, simple, aéré', bar: '#ffffff' },
  { id: 'bibliotheque', label: 'Bibliothèque', hint: 'Étagères en bois', bar: '#4a2913' },
  { id: 'galaxie', label: 'Galaxie lointaine', hint: 'Étoiles, sabres et titres jaunes', bar: '#05060b' },
  { id: 'noel', label: 'Noël', hint: 'Neige, sapin et guirlande', bar: '#a31a2a' },
  { id: 'dune', label: 'Dune', hint: 'Sable, soleil et silence', bar: '#f4c07a' },
  { id: 'terre', label: 'Terre du Milieu', hint: 'Montagnes, or et vieux livres', bar: '#111a1d' },
] as const;
export type Theme = (typeof THEMES)[number]['id'];

const KEY = 'kinora-theme';
const listeners = new Set<() => void>();
const root = document.documentElement;

const current = (): Theme => THEMES.find((t) => t.id === root.dataset.theme)?.id ?? 'salle';

function apply(theme: Theme) {
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES.find((t) => t.id === theme)!.bar);
  listeners.forEach((notify) => notify());
}

/** Le choix reste sur cet appareil : le téléphone et l'ordinateur peuvent différer. */
export function setTheme(theme: Theme) {
  apply(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Navigation privée : le thème vaut jusqu'à la fermeture.
  }
}

export const useTheme = () =>
  useSyncExternalStore((notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
  }, current);

// Remplace aussi un thème inconnu, par exemple retiré depuis.
apply(current());
