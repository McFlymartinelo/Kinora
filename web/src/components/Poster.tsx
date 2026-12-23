import { useState } from 'react';

interface Props {
  title: string;
  path: string | null;
  size: 'w92' | 'w185' | 'w342' | 'w500';
  /** Vrai si le titre est déjà écrit à côté : l'image devient décorative. */
  decorative?: boolean;
  className?: string;
}

// Teintes de la maquette, pour les films sans affiche.
const TINTS = ['#2B3A67', '#5B2A3C', '#1F4D45', '#6B4A1E', '#3A2F5E', '#7A2E2E', '#1E3F5A', '#2F4A2B'];
export const tint = (title: string) =>
  TINTS[[...title].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % TINTS.length]!;

export function Poster({ title, path, size, decorative = false, className = '' }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const box = `block aspect-2/3 overflow-hidden rounded-lg bg-raised ${className}`;
  if (path && failed !== path)
    return (
      <img src={`/api/images/${size}${path}`} alt={decorative ? '' : title} loading="lazy" decoding="async"
        onError={() => setFailed(path)} className={`${box} object-cover`} />
    );
  // Sans affiche, le titre devient la jaquette ; il suit la largeur de la vignette.
  return (
    <span aria-hidden={decorative || undefined} style={{ backgroundColor: tint(title) }} className={`${box} text-white @container`}>
      <span className="m-[9cqw] line-clamp-5 type-spine text-[17cqw] leading-[1.02] hyphens-auto wrap-break-word">{title}</span>
    </span>
  );
}
