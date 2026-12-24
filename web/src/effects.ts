import { useSyncExternalStore } from 'react';
import type { Theme } from './theme';

/** Effets de chaque thème, chacun débrayable. `calm` : gardé par le préréglage sans transitions. */
export const EFFECTS = {
  salle: [
    { id: 'rideau', label: 'Lever de rideau', hint: 'Quand on ouvre un film', calm: false },
    { id: 'pellicule', label: 'Pellicule', hint: 'Entre les pages', calm: false },
    { id: 'affiche', label: 'Affiches et tickets', hint: 'Un ticket couvre les films prêtés', calm: true },
    { id: 'muet', label: 'Film muet', hint: 'Un bouton sur la fiche', calm: true },
    { id: 'public', label: 'Projecteur et public', hint: "Les spectateurs s'agitent au défilement", calm: true },
    { id: 'torche', label: "Lampe de l'ouvreuse", hint: 'À chaque appui', calm: true },
  ],
  videoclub: [
    { id: 'cassette', label: 'Cassette dans le lecteur', hint: 'Quand on ouvre un film', calm: false },
    { id: 'rembobine', label: 'Rembobinage', hint: 'Entre les pages', calm: false },
    { id: 'tampon', label: 'Boîtiers et tampon', hint: 'Prêtés, les films sont « Loués »', calm: true },
    { id: 'annonce', label: 'Résumé en bande-annonce', hint: 'Un bouton sur la fiche', calm: true },
    { id: 'enseigne', label: 'Enseigne lumineuse', hint: 'Ampoules et formes années 90', calm: true },
    { id: 'pop', label: 'Pop', hint: 'À chaque appui', calm: true },
  ],
  galerie: [
    { id: 'approche', label: "S'approcher du mur", hint: 'Quand on ouvre un film', calm: false },
    { id: 'salles', label: 'Salle suivante', hint: 'Entre les pages', calm: false },
    { id: 'accrochage', label: 'Accrochage', hint: 'Un cartel garde la place des films prêtés', calm: true },
    { id: 'guide', label: 'Audioguide', hint: 'Un bouton sur la fiche', calm: true },
    { id: 'verriere', label: 'Verrière et visiteurs', hint: 'Ils se retournent au défilement', calm: true },
    { id: 'pastille', label: 'Pastille rouge', hint: 'À chaque appui', calm: true },
  ],
  bibliotheque: [
    { id: 'passage', label: 'Passage secret', hint: 'Quand on ouvre un film', calm: false },
    { id: 'fichier', label: 'Fiches du catalogue', hint: 'Entre les pages', calm: false },
    { id: 'rayon', label: 'Livres et fantômes', hint: 'Un carton garde la place des films prêtés', calm: true },
    { id: 'machine', label: 'Machine à écrire', hint: 'Un bouton sur la fiche', calm: true },
    { id: 'lampe', label: 'Lampe, poussière et chat', hint: 'Le chat se réveille au défilement', calm: true },
    { id: 'cachet', label: 'Coup de cachet', hint: 'À chaque appui', calm: true },
  ],
  galaxie: [
    { id: 'saut', label: 'Saut en hyperespace', hint: 'Quand on ouvre un film', calm: false },
    { id: 'volet', label: 'Volet', hint: 'Entre les pages', calm: false },
    { id: 'sabres', label: 'Sabres animés', hint: "Ils s'allument sous les films", calm: true },
    { id: 'holo', label: 'Hologrammes', hint: 'Pour les films prêtés', calm: true },
    { id: 'generique', label: 'Générique', hint: 'Un bouton sur la fiche', calm: true },
    { id: 'ciel', label: 'Ciel vivant', hint: 'Étoiles et vaisseaux', calm: true },
  ],
  dune: [
    { id: 'ver', label: 'Ver des sables', hint: 'Quand on ouvre un film', calm: false },
    { id: 'rafale', label: 'Rafale', hint: 'Entre les pages', calm: false },
    { id: 'sable', label: 'Films qui émergent', hint: "Prêtés, ils s'enfoncent", calm: true },
    { id: 'voix', label: 'La Voix', hint: 'Un bouton sur la fiche', calm: true },
    { id: 'vent', label: 'Vent et couchant', hint: 'Sable, soleil et lunes', calm: true },
    { id: 'onde', label: 'Ondes', hint: 'À chaque appui', calm: true },
  ],
  terre: [
    { id: 'porte', label: 'Porte de pierre', hint: 'Quand on ouvre un film', calm: false },
    { id: 'page', label: 'Page tournée', hint: 'Entre les pages', calm: false },
    { id: 'filet', label: 'Reliures et anneau', hint: "Prêtés, les films s'effacent", calm: true },
    { id: 'conte', label: 'Le Conte', hint: 'Un bouton sur la fiche', calm: true },
    { id: 'feux', label: "Feux d'alarme", hint: 'Braises et feux sur les cimes', calm: true },
    { id: 'or', label: "Anneau d'or", hint: 'À chaque appui', calm: true },
  ],
  noel: [
    { id: 'cadeau', label: 'Cadeau à ouvrir', hint: 'Quand on ouvre un film', calm: false },
    { id: 'traineau', label: 'Passage du traîneau', hint: 'Entre les pages', calm: false },
    { id: 'papier', label: 'Neige et papier cadeau', hint: "Prêtés, les films s'emballent", calm: true },
    { id: 'veillee', label: 'Veillée au coin du feu', hint: 'Un bouton sur la fiche', calm: true },
    { id: 'neige', label: 'Neige et guirlandes', hint: "Elle s'entasse, les ampoules clignotent", calm: true },
    { id: 'flocon', label: 'Cristal de glace', hint: 'À chaque appui', calm: true },
  ],
} as const satisfies Record<Theme, readonly { id: string; label: string; hint: string; calm: boolean }[]>;
export type Effect = (typeof EFFECTS)[Theme][number]['id'];

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ALL = Object.keys(EFFECTS) as Theme[];
const key = (theme: Theme) => `kinora-${theme}-sans`;
const listeners = new Set<() => void>();
const root = document.documentElement;

/** Effets coupés, tous thèmes confondus, séparés par des espaces ; `data-sans` les donne aussi aux styles. */
let off = '';
const cut: Record<Theme, string> = { salle: '', videoclub: '', galerie: '', bibliotheque: '', galaxie: '', dune: '', terre: '', noel: '' };
function apply(theme: Theme, ids: string[]) {
  cut[theme] = EFFECTS[theme].filter((e) => ids.includes(e.id)).map((e) => e.id).join(' ');
  off = ALL.map((t) => cut[t]).filter(Boolean).join(' ');
  root.dataset.sans = off;
  listeners.forEach((notify) => notify());
}

export const isOn = (id: Effect) => !off.split(' ').includes(id);

/** Comme le thème, le choix reste sur cet appareil. */
export function turnOff(theme: Theme, ids: Effect[]) {
  apply(theme, ids);
  try {
    localStorage.setItem(key(theme), cut[theme]);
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

for (const theme of ALL)
  try {
    apply(theme, (localStorage.getItem(key(theme)) ?? '').split(' '));
  } catch {
    apply(theme, []);
  }
