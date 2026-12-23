import type { Shelf } from '@kinora/shared';
import type { ReactNode } from 'react';

const pill = 'min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium';

/** `onAll` ajoute « Toutes », choisi quand aucune étagère ne l'est. */
export function ShelfTabs({ shelves, current, onSelect, onAll, children }: {
  shelves: Shelf[]; current?: Shelf; onSelect: (id: number) => void; onAll?: () => void; children?: ReactNode;
}) {
  const tab = `${pill} border-line bg-surface aria-pressed:border-text aria-pressed:bg-text aria-pressed:font-semibold aria-pressed:text-bg`;
  return (
    <div role="group" aria-label="Étagère" className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none]">
      {onAll && <button type="button" aria-pressed={!current} onClick={onAll} className={tab}>Toutes</button>}
      {shelves.map((s) => (
        <button key={s.id} type="button" aria-pressed={s.id === current?.id} onClick={() => onSelect(s.id)}
          className={tab}>
          {s.label}
        </button>
      ))}
      {children}
    </div>
  );
}
export const addPill = `${pill} border-dashed border-control text-muted`;
