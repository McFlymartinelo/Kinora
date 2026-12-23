import type { Shelves } from '@kinora/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { copyMeta, type Spot, spotLabel, type useMove } from '../shelves';
import { BackIcon, CloseIcon } from './icons';
import { Poster } from './Poster';

const square = 'grid size-11 shrink-0 place-items-center rounded-xl border border-control bg-bg aria-disabled:opacity-40';

/** Boîtier choisi : fiche, et déplacement sans glisser-déposer. */
export function SelectedCopy({ spot, onClose, children }: { spot: Spot; onClose: () => void; children?: ReactNode }) {
  const { copy } = spot;
  return (
    <section aria-label="Boîtier choisi" className="flex flex-col gap-3 rounded-2xl border border-control bg-raised p-3 shadow-2xl shadow-black/40">
      <div className="flex items-center gap-3.5">
        <Poster title={copy.title} path={copy.posterPath} size="w185" decorative className="w-12 shrink-0" />
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="truncate font-display text-lg leading-tight font-bold">{copy.title}</p>
          <p className="mt-0.5 text-sm text-muted">{copyMeta(copy)}</p>
          <p className="mt-0.5 text-sm font-semibold text-accent">{spotLabel(spot)}</p>
        </div>
        <button type="button" aria-label="Reposer" className={`${square} self-start border-0 bg-transparent`} onClick={onClose}><CloseIcon size={20} /></button>
      </div>
      <div className="flex gap-2">
        {children}
        <Link to={`/films/${copy.filmId}`} className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-accent px-3 text-sm font-semibold whitespace-nowrap text-on-accent">
          Voir la fiche
        </Link>
      </div>
    </section>
  );
}

export function MoveControls({ spot, shelves, move }: { spot: Spot; shelves: Shelves['shelves']; move: ReturnType<typeof useMove> }) {
  const { copy, rowId, row, index, shelf } = spot;
  const last = (shelf?.rows[row]?.copies.length ?? 1) - 1;
  const shift = (to: number) => rowId !== null && to >= 0 && to <= last && move.mutate({ copyId: copy.id, rowId, index: to });
  return (
    <>
      {shelf && (
        <>
          <button type="button" aria-label="Déplacer vers la gauche" aria-disabled={index === 0} className={square} onClick={() => shift(index - 1)}><BackIcon size={20} /></button>
          <button type="button" aria-label="Déplacer vers la droite" aria-disabled={index === last} className={`${square} [&_svg]:rotate-180`} onClick={() => shift(index + 1)}><BackIcon size={20} /></button>
        </>
      )}
      <select aria-label="Rangée" value={rowId ?? ''}
        onChange={(e) => {
          const target = e.target.value ? Number(e.target.value) : null;
          const size = shelves.flatMap((s) => s.rows).find((r) => r.id === target)?.copies.length ?? 0;
          move.mutate({ copyId: copy.id, rowId: target, index: size });
        }}
        className="min-h-11 min-w-0 flex-1 rounded-xl border border-control bg-bg px-2 text-sm">
        <option value="">À ranger</option>
        {shelves.map((s) => (
          <optgroup key={s.id} label={s.label}>
            {s.rows.map((r, i) => <option key={r.id} value={r.id}>Rangée {i + 1}</option>)}
          </optgroup>
        ))}
      </select>
    </>
  );
}
