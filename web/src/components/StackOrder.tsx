import type { Shelf } from '@kinora/shared';
import { useShelfAction } from '../shelves';
import { BackIcon } from './icons';
import { ErrorMessage } from './ui';

const square = 'grid size-11 shrink-0 place-items-center rounded-xl border border-control bg-bg aria-disabled:opacity-40';

/** Place de chaque étagère dans la pile, de haut en bas. */
export function StackOrder({ shelves }: { shelves: Shelf[] }) {
  const action = useShelfAction(() => {});
  const last = shelves.length - 1;
  const shift = (id: number, to: number) =>
    !action.isPending && to >= 0 && to <= last && action.mutate({ type: 'reorder', id, index: to });
  const done = action.isSuccess && action.variables.type === 'reorder' ? action.variables.id : undefined;
  const moved = shelves.findIndex((s) => s.id === done);
  return (
    <section aria-labelledby="stack-order" className="flex flex-col gap-2 lg:max-w-md">
      <h2 id="stack-order" className="font-display text-lg font-bold">Position des étagères</h2>
      <p className="text-sm text-muted">De haut en bas, comme dans la vue 3D.</p>
      {action.isError && <ErrorMessage error={action.error} />}
      <ol className="flex flex-col gap-2">
        {shelves.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-2 pl-4">
            <span aria-hidden="true" className="w-6 text-sm text-muted">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{s.label}</span>
            <button type="button" aria-label={`Monter ${s.label}`} aria-disabled={i === 0} className={`${square} [&_svg]:rotate-90`}
              onClick={() => shift(s.id, i - 1)}><BackIcon size={20} /></button>
            <button type="button" aria-label={`Descendre ${s.label}`} aria-disabled={i === last} className={`${square} [&_svg]:-rotate-90`}
              onClick={() => shift(s.id, i + 1)}><BackIcon size={20} /></button>
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="sr-only">{moved >= 0 && `${shelves[moved]!.label} : position ${moved + 1} sur ${shelves.length}.`}</p>
    </section>
  );
}
