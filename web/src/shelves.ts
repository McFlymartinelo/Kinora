import type { Move, Shelf, ShelfCopy, ShelfInput, Shelves } from '@kinora/shared';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { FORMAT_LABELS } from './labels';

export const useShelves = () => useQuery({ queryKey: ['shelves'], queryFn: api.shelves });

/** À appeler quand des exemplaires ou des films changent : tout ce qui les montre sera relu, tout de suite si la page reste ouverte. */
export function forgetCollection(client: QueryClient, refetch = false): Promise<void> {
  // Oublié, et pas seulement périmé : rescanner un code ne doit pas suivre l'ancienne réponse.
  client.removeQueries({ queryKey: ['ean'] });
  const keys = ['copies', 'copy', 'film', 'shelves', 'loans', 'wishlist', 'stats'];
  return client.invalidateQueries({ predicate: (q) => keys.includes(String(q.queryKey[0])), refetchType: refetch ? 'active' : 'none' });
}

export interface Spot {
  copy: ShelfCopy;
  shelf?: Shelf;
  rowId: number | null;
  /** À partir de 0. */
  row: number;
  index: number;
}
export function findSpot({ shelves, unplaced }: Shelves, copyId: number): Spot | undefined {
  for (const shelf of shelves)
    for (const [row, { id, copies }] of shelf.rows.entries()) {
      const index = copies.findIndex((c) => c.id === copyId);
      if (index !== -1) return { copy: copies[index]!, shelf, rowId: id, row, index };
    }
  const index = unplaced.findIndex((c) => c.id === copyId);
  return index === -1 ? undefined : { copy: unplaced[index]!, rowId: null, row: 0, index };
}

export const spotLabel = ({ shelf, row, index }: Spot) =>
  shelf ? `${shelf.label} · Rangée ${row + 1} · Position ${index + 1}` : 'À ranger';

export const copyMeta = (c: ShelfCopy) =>
  [FORMAT_LABELS[c.format], c.isSteelbook && 'Steelbook', c.year].filter(Boolean).join(' · ');

export function applyMove(state: Shelves, { copyId, rowId, index }: Move): Shelves {
  const moved = findSpot(state, copyId);
  if (!moved) return state;
  const update = (copies: ShelfCopy[], id: number | null) => {
    const rest = copies.filter((c) => c.id !== copyId);
    if (id === rowId) rest.splice(index, 0, moved.copy);
    return rest.length === copies.length && id !== rowId ? copies : rest;
  };
  return {
    shelves: state.shelves.map((s) => ({ ...s, rows: s.rows.map((r) => ({ ...r, copies: update(r.copies, r.id) })) })),
    unplaced: update(state.unplaced, null),
  };
}

/** Déplacement affiché tout de suite. Les appels partent un par un, dans l'ordre. */
export function useMove() {
  const client = useQueryClient();
  const key = ['shelves'];
  return useMutation({
    mutationKey: ['move'],
    scope: { id: 'shelves' },
    mutationFn: api.moveCopy,
    onMutate: async (move) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<Shelves>(key, (old) => old && applyMove(old, move));
    },
    onSettled: async (saved) => {
      // Tant que d'autres déplacements attendent, cette réponse est déjà dépassée.
      if (client.isMutating({ mutationKey: ['move'] }) > 1) return;
      if (saved) client.setQueryData(key, saved);
      else await client.invalidateQueries({ queryKey: key });
      await client.invalidateQueries({ queryKey: ['film'], refetchType: 'none' });
      await client.invalidateQueries({ queryKey: ['copy'], refetchType: 'none' });
    },
  });
}

/** Création, modification, suppression, place dans la pile ou tri d'une étagère. */
export function useShelfAction(onDone: (saved: Shelves & { id?: number }) => void) {
  const client = useQueryClient();
  return useMutation({
    scope: { id: 'shelves' },
    mutationFn: (action: ShelfAction): Promise<Shelves & { id?: number }> => {
      if (action.type === 'create') return api.addShelf(action.input);
      if (action.type === 'update') return api.updateShelf(action.id, action.input);
      if (action.type === 'delete') return api.deleteShelf(action.id);
      if (action.type === 'reorder') return api.reorderShelf(action.id, action.index);
      return api.sortShelf(action.id, action.addUnplaced);
    },
    onSuccess: async (saved) => {
      await forgetCollection(client);
      client.setQueryData<Shelves>(['shelves'], { shelves: saved.shelves, unplaced: saved.unplaced });
      onDone(saved);
    },
  });
}
export type ShelfAction =
  | { type: 'create'; input: ShelfInput }
  | { type: 'update'; id: number; input: ShelfInput }
  | { type: 'delete'; id: number }
  | { type: 'reorder'; id: number; index: number }
  | { type: 'sort'; id: number; addUnplaced: boolean };

/** Couleurs des tranches, communes aux vues 2D et 3D. Un boîtier 4K est noir, à liseré doré. */
export function spineColors({ format, isSteelbook }: ShelfCopy): { bg: string; fg: string; band: string } {
  const band = { uhd4k: '#e5b23c', bluray: '#8f97ff', dvd: '#e08a78' }[format];
  if (isSteelbook) return { bg: '#aeb9c6', fg: '#0f1217', band };
  return { bg: { uhd4k: '#07090c', bluray: '#4450e0', dvd: '#a8412f' }[format], fg: '#ffffff', band };
}
