import type { Copy, EanLookup } from '@kinora/shared';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api } from './api';
import { addedNotice } from './labels';

export const useEan = (ean: string | null) =>
  useQuery({ queryKey: ['ean', ean], queryFn: () => api.ean(ean!), enabled: ean !== null });

/** Valeurs de départ du formulaire. Sans réponse, le code seul est gardé. */
export const copyFromCode = (ean: string, found?: EanLookup): Partial<Copy> => ({
  ean,
  ...(found && {
    format: found.format ?? undefined,
    isSteelbook: found.isSteelbook,
    title: found.title,
    edition: found.edition,
  }),
});

/** Après un ajout par code-barres, on enchaîne avec le disque suivant. */
export function useAdded() {
  const navigate = useNavigate();
  return (copy: Copy, ean: string | null) =>
    navigate(ean ? '/scanner' : '/', { state: { notice: addedNotice(copy), ...(ean && { ean }) } });
}

/** Adresse d'une étape de l'ajout, qui transporte la recherche et le code-barres. */
export function addUrl(path: string, params: { q?: string | null; titre?: string | null; ean?: string | null }): string {
  const query = new URLSearchParams(Object.entries(params).filter((p): p is [string, string] => Boolean(p[1])));
  return query.size ? `${path}?${query}` : path;
}
