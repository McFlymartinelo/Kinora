import type { Shelf } from '@kinora/shared';
import type { ReactNode } from 'react';

const pill = 'min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium';

export function ShelfTabs({ shelves, current, onSelect, children }: {
  shelves: Shelf[]; current?: Shelf; onSelect: (id: number) => void; children?: ReactNode;
}) {
  return (
    <div role="group" aria-label="Étagère" className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none]">
      {shelves.map((s) => (
        <button key={s.id} type="button" aria-pressed={s.id === current?.id} onClick={() => onSelect(s.id)}
          className={`${pill} border-control bg-surface aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-on-accent`}>
          {s.label}
        </button>
      ))}
      {children}
    </div>
  );
}
export const addPill = `${pill} border-dashed border-control text-muted`;
