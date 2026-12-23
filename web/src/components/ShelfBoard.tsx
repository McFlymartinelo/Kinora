import type { Shelf, ShelfCopy, Shelves } from '@kinora/shared';
import {
  type Announcements, closestCenter, closestCorners, type CollisionDetection, DndContext, type DragEndEvent,
  DragOverlay, type DragOverEvent, KeyboardSensor, MouseSensor, type Over, pointerWithin, rectIntersection, TouchSensor,
  useDroppable, useSensor, useSensors,
} from '@dnd-kit/core';
import { horizontalListSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { memo, useEffect, useRef, useState } from 'react';
import { applyMove, copyMeta, findSpot, spineColors, spotLabel, type useMove } from '../shelves';

/** Au-delà, la pile ralentirait la page ; le tri automatique est alors plus adapté. */
const PILE = 60;
const containerId = (rowId: number | null) => `rangee-${rowId ?? 'pile'}`;

/** La rangée survolée d'abord, puis le boîtier le plus proche dans cette rangée. */
const collision: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) return closestCorners(args);
  const pointed = pointerWithin(args);
  const row = (pointed.length ? pointed : rectIntersection(args)).find((c) => typeof c.id === 'string');
  if (!row) return [];
  const inside = args.droppableContainers.filter((c) => containerId(c.data.current?.rowId) === row.id && typeof c.id === 'number');
  const nearest = closestCenter({ ...args, droppableContainers: inside });
  return nearest.length ? nearest : [row];
};

interface Props {
  data: Shelves;
  shelf: Shelf;
  selected: number | null;
  onSelect: (id: number) => void;
  move: ReturnType<typeof useMove>;
}

export function ShelfBoard({ data, shelf, selected, onSelect, move }: Props) {
  // Disposition provisoire pendant un glisser-déposer.
  const [draft, setDraft] = useState<Shelves | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const state = draft ?? data;
  const rows = state.shelves.find((s) => s.id === shelf.id)?.rows ?? [];
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Un appui long, pour que glisser le doigt fasse défiler la rangée.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );
  const target = (over: Over) => {
    if (typeof over.id === 'number') {
      const spot = findSpot(state, over.id);
      return spot && { rowId: spot.rowId, index: spot.index };
    }
    const rowId = over.data.current!.rowId as number | null;
    const copies = rowId === null ? state.unplaced : rows.find((r) => r.id === rowId)!.copies;
    return { rowId, index: copies.length };
  };
  // La disposition déposée reste affichée jusqu'à ce que les données la reflètent.
  useEffect(() => setDraft(null), [data]);
  const reset = () => {
    setDraft(null);
    setActive(null);
  };
  const dragOver = ({ active: { id }, over }: DragOverEvent) => {
    const to = over && target(over);
    if (to && findSpot(state, Number(id))?.rowId !== to.rowId) setDraft(applyMove(state, { copyId: Number(id), ...to }));
  };
  const dragEnd = ({ active: { id }, over }: DragEndEvent) => {
    const copyId = Number(id);
    const to = over && target(over);
    const from = findSpot(data, copyId);
    if (to && from) {
      const next = applyMove(state, { copyId, ...to });
      const spot = findSpot(next, copyId)!;
      // La pile est toujours alphabétique : y changer l'ordre n'a pas de sens.
      if (spot.rowId !== from.rowId || (spot.rowId !== null && spot.index !== from.index)) {
        move.mutate({ copyId, rowId: spot.rowId, index: spot.index });
        onSelect(copyId);
        setDraft(next);
        setActive(null);
        return;
      }
    }
    reset();
  };
  const describe = (id: number | string, over?: Over | null) => {
    const title = findSpot(state, Number(id))?.copy.title;
    const to = over && target(over);
    if (!to) return `${title}, hors des rangées.`;
    const spot = findSpot(applyMove(state, { copyId: Number(id), ...to }), Number(id));
    return `${title} : ${spot && spotLabel(spot)}.`;
  };
  const announcements: Announcements = {
    onDragStart: ({ active: { id } }) => `Déplacement de ${describe(id)}`,
    onDragOver: ({ active: { id }, over }) => describe(id, over),
    onDragEnd: ({ active: { id }, over }) => `Posé. ${describe(id, over)}`,
    onDragCancel: () => 'Déplacement annulé.',
  };
  const dragged = active === null ? undefined : findSpot(state, active)?.copy;
  return (
    <DndContext sensors={sensors} collisionDetection={collision} onDragStart={({ active: { id } }) => setActive(Number(id))}
      onDragOver={dragOver} onDragEnd={dragEnd} onDragCancel={reset}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: 'Entrée pour sélectionner. Espace pour déplacer, puis les flèches, Espace pour poser, Échap pour annuler.',
        },
      }}>
      <div className="flex flex-col gap-4 lg:gap-6">
        {rows.map((row, i) => (
          <Row key={row.id} rowId={row.id} copies={row.copies} selected={selected} onSelect={onSelect}
            label={[`Rangée ${i + 1}`, `${row.copies.length}/${row.capacity}`,
              row.copies.length > 1 && `${row.copies[0]!.title} → ${row.copies.at(-1)!.title}`].filter(Boolean).join(' · ')}
            overfull={row.copies.length > row.capacity} empty="Rangée vide" />
        ))}
        {(state.unplaced.length > 0 || active !== null) && (
          <Row rowId={null} copies={state.unplaced.slice(0, PILE)} selected={selected} onSelect={onSelect}
            label={`À ranger · ${state.unplaced.length}${state.unplaced.length > PILE ? ` (les ${PILE} premiers)` : ''}`}
            empty="Dépose ici pour retirer de l'étagère" />
        )}
      </div>
      <DragOverlay>{dragged && <Spine copy={dragged} lifted />}</DragOverlay>
    </DndContext>
  );
}

function Row({ rowId, label, copies, overfull = false, empty, selected, onSelect }: {
  rowId: number | null; label: string; copies: ShelfCopy[]; overfull?: boolean; empty: string;
  selected: number | null; onSelect: (id: number) => void;
}) {
  const { setNodeRef } = useDroppable({ id: containerId(rowId), data: { rowId } });
  const pile = rowId === null;
  return (
    <section aria-label={label}>
      <h2 className="truncate text-sm text-muted">
        {label}{overfull && <span className="font-semibold text-danger"> · trop pleine</span>}
      </h2>
      <div ref={setNodeRef} className={`-mx-5 overflow-x-auto px-5 pt-3 [scrollbar-width:thin] ${pile ? 'pb-1' : ''}`}>
        <SortableContext items={copies.map((c) => c.id)} strategy={horizontalListSortingStrategy}>
          <ul className="flex h-24 w-max min-w-full items-end gap-px px-1.5 lg:h-40">
            {copies.map((copy) => (
              <SortableSpine key={copy.id} copy={copy} rowId={rowId} selected={copy.id === selected} onSelect={onSelect} />
            ))}
            {copies.length === 0 && <li className="grid mb-1.5 h-[calc(100%-0.375rem)] w-full place-items-center rounded border border-dashed border-line text-sm text-muted">{empty}</li>}
          </ul>
        </SortableContext>
        {!pile && <div aria-hidden="true" className="h-3 rounded-xs border-t border-control bg-raised bibliotheque:border-0 bibliotheque:bg-(image:--plank)" />}
      </div>
    </section>
  );
}

const SortableSpine = memo(function SortableSpine({ copy, rowId, selected, onSelect }: {
  copy: ShelfCopy; rowId: number | null; selected: boolean; onSelect: (id: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: copy.id, data: { rowId } });
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selected) button.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected, rowId]);
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={isDragging ? 'opacity-30' : ''}>
      <button ref={button} type="button" {...attributes} {...listeners} aria-pressed={selected} aria-roledescription={undefined}
        aria-label={`${copy.title}, ${copyMeta(copy)}`} onClick={() => onSelect(copy.id)}
        className="block touch-manipulation select-none [-webkit-touch-callout:none]">
        <Spine copy={copy} lifted={selected} />
      </button>
    </li>
  );
});

function Spine({ copy, lifted }: { copy: ShelfCopy; lifted?: boolean }) {
  const { bg, fg, band } = spineColors(copy);
  return (
    <span style={{ background: bg, color: fg, borderTopColor: band }}
      className={`flex h-24 w-7 items-center justify-center overflow-hidden rounded-xs border-t-8 inset-ring lg:h-40 lg:w-9 inset-ring-white/20 ${
        lifted ? '-translate-y-2.5 outline-2 outline-accent' : ''}`}>
      <span className="max-h-21 truncate type-spine text-[13px] [writing-mode:vertical-rl] lg:max-h-35 lg:text-lg">{copy.title}</span>
    </span>
  );
}
