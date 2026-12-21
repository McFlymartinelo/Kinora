import { MAX_CAPACITY, MAX_ROWS, type Shelf, shelfInputSchema } from '@kinora/shared';
import { type FormEvent, useState } from 'react';
import { plural } from '../labels';
import type { ShelfAction, useShelfAction } from '../shelves';
import { type FieldErrors, focusFirstError, optional, TextField } from './fields';
import { Modal } from './Modal';
import { ErrorMessage, primaryButton, secondaryButton } from './ui';

interface DialogProps {
  action: ReturnType<typeof useShelfAction>;
  onClose: () => void;
}
const number = (value: string | null) => (value === null ? NaN : Number(value));

export function ShelfForm({ shelf, rooms, action, onClose }: DialogProps & { shelf?: Shelf; rooms: string[] }) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [deleting, setDeleting] = useState(false);
  const count = shelf?.rows.reduce((n, r) => n + r.copies.length, 0) ?? 0;
  const run = (a: ShelfAction) => !action.isPending && action.mutate(a);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = shelfInputSchema.safeParse({
      room: optional(data, 'room') ?? '', name: optional(data, 'name') ?? '',
      rows: number(optional(data, 'rows')), capacity: number(optional(data, 'capacity')),
    });
    if (!result.success) {
      const found = Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]).reverse());
      setErrors(found);
      focusFirstError(event.currentTarget, found);
      return;
    }
    setErrors({});
    run(shelf ? { type: 'update', id: shelf.id, input: result.data } : { type: 'create', input: result.data });
  }

  if (shelf && deleting)
    return (
      <Modal title={`Supprimer l'étagère « ${shelf.label} » ?`} onClose={onClose}>
        <p className="text-muted">
          {count ? `Ses ${plural(count, 'boîtier')} restent dans ta collection et repassent dans « À ranger ».` : 'Elle est vide.'}
        </p>
        {action.isError && <ErrorMessage error={action.error} />}
        <button type="button" className={secondaryButton} onClick={() => setDeleting(false)}>Annuler</button>
        <button type="button" className={`${primaryButton} bg-danger!`} onClick={() => run({ type: 'delete', id: shelf.id })}>Supprimer</button>
      </Modal>
    );
  return (
    <Modal title={shelf ? "Modifier l'étagère" : 'Nouvelle étagère'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 [&_input]:bg-bg">
        <TextField name="room" label="Pièce" errors={errors} placeholder="Salon" defaultValue={shelf?.room ?? rooms[0]} list={rooms} />
        <TextField name="name" label="Nom de l'étagère" errors={errors} defaultValue={shelf?.name ?? 'Étagère 1'} />
        <div className="grid grid-cols-2 gap-3">
          <TextField name="rows" label={`Rangées (${MAX_ROWS} max)`} errors={errors} inputMode="numeric" defaultValue={shelf?.rows.length ?? 5} />
          <TextField name="capacity" label={`Boîtiers par rangée (${MAX_CAPACITY} max)`} errors={errors} inputMode="numeric"
            defaultValue={shelf?.rows[0]?.capacity ?? 40} />
        </div>
        {shelf && <p className="text-sm text-muted">Si tu enlèves des rangées, leurs boîtiers repassent dans « À ranger ».</p>}
        {action.isError && <ErrorMessage error={action.error} />}
        <button type="submit" aria-disabled={action.isPending} className={primaryButton}>{shelf ? 'Enregistrer' : "Créer l'étagère"}</button>
      </form>
      <button type="button" className={secondaryButton} onClick={onClose}>Annuler</button>
      {shelf && (
        <button type="button" className="min-h-11 font-semibold text-danger"
          onClick={() => { action.reset(); setDeleting(true); }}>Supprimer cette étagère</button>
      )}
    </Modal>
  );
}

export function SortDialog({ shelf, unplaced, action, onClose }: DialogProps & { shelf: Shelf; unplaced: number }) {
  const [add, setAdd] = useState(true);
  const free = shelf.rows.reduce((n, r) => n + r.capacity - r.copies.length, 0);
  const fits = Math.max(0, Math.min(free, unplaced));
  return (
    <Modal title={`Trier « ${shelf.label} » de A à Z ?`} onClose={onClose}>
      <p className="text-muted">L'ordre actuel sera remplacé, et les boîtiers répartis sur toutes les rangées.</p>
      {fits > 0 && (
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={add} onChange={(e) => setAdd(e.target.checked)} className="size-5 shrink-0 accent-accent" />
          Ajouter aussi {fits < unplaced ? `${fits} des ${unplaced} boîtiers à ranger (étagère pleine ensuite)` : plural(fits, 'boîtier à ranger', 'boîtiers à ranger')}
        </label>
      )}
      {action.isError && <ErrorMessage error={action.error} />}
      <button type="button" aria-disabled={action.isPending} className={primaryButton}
        onClick={() => !action.isPending && action.mutate({ type: 'sort', id: shelf.id, addUnplaced: add && fits > 0 })}>Trier</button>
      <button type="button" className={secondaryButton} onClick={onClose}>Annuler</button>
    </Modal>
  );
}
