/** Minuscules, sans accents ni ligatures : « Cœur Éternel » → « coeur eternel ». */
export function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Clé de tri : ignore l'article initial et complète les nombres, pour que
 * « Rocky 2 » précède « Rocky 10 ».
 */
export function sortTitle(title: string): string {
  const folded = fold(title).replace(/^[^\p{L}\p{N}]+/u, '');
  const bare = folded.replace(/^(?:(?:les?|la|une?|des|the)\s+|l')(?=\S)/, '');
  return (bare || fold(title)).replace(/\d+/g, (n) => n.padStart(6, '0'));
}
