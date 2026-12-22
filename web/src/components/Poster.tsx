import { useState } from 'react';

interface Props {
  title: string;
  /** Affichée sur les vignettes sans affiche ; à redonner en texte masqué à côté. */
  year?: number | null;
  path: string | null;
  size: 'w92' | 'w185' | 'w342';
  /** Vrai si le titre est déjà écrit à côté : l'image devient décorative. */
  decorative?: boolean;
  className?: string;
}

// Teintes de la maquette, pour les films sans affiche.
const TINTS = ['#2B3A67', '#5B2A3C', '#1F4D45', '#6B4A1E', '#3A2F5E', '#7A2E2E', '#1E3F5A', '#2F4A2B'];
export const tint = (title: string) =>
  TINTS[[...title].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % TINTS.length]!;

export function Poster({ title, year, path, size, decorative = false, className = '' }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const box = `aspect-2/3 overflow-hidden rounded-lg bg-raised ${className}`;
  if (path && failed !== path)
    return (
      <img src={`/api/images/${size}${path}`} alt={decorative ? '' : title} loading="lazy" decoding="async"
        onError={() => setFailed(path)} className={`${box} object-cover`} />
    );
  return (
    <div aria-hidden={decorative || undefined} style={{ backgroundColor: tint(title) }}
      className={`${box} flex flex-col justify-end p-2`}>
      <span className="line-clamp-4 font-display text-sm leading-tight font-bold wrap-anywhere">{title}</span>
      {year && <span aria-hidden="true" className="mt-0.5 text-xs">{year}</span>}
    </div>
  );
}
