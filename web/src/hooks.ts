import { useEffect, useState, useSyncExternalStore } from 'react';

export function useDebounced<T>(value: T, delay = 350): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

const WIDE = '(min-width: 64rem)';
const media = () => window.matchMedia?.(WIDE);
/** Écran d'ordinateur : même seuil que `lg:` dans les styles. */
export const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      const query = media();
      query?.addEventListener('change', changed);
      return () => query?.removeEventListener('change', changed);
    },
    () => media()?.matches ?? false,
  );
