import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { MoveControls, SelectedCopy } from '../components/SelectedCopy';
import { ShelfBoard } from '../components/ShelfBoard';
import { ShelfForm, SortDialog } from '../components/ShelfDialogs';
import { addPill, ShelfTabs } from '../components/ShelfTabs';
import { ErrorMessage, Loading, PageTitle, primaryButton, secondaryButton } from '../components/ui';
import { ViewToggle } from '../components/ViewToggle';
import { Visitors } from '../components/Visitors';
import { plural } from '../labels';
import { findSpot, useMove, useShelfAction, useShelves } from '../shelves';

/** Étagère et boîtier choisis, gardés dans l'adresse et communs aux vues 2D et 3D. */
export function useShelfSelection() {
  const { data, error, refetch } = useShelves();
  const [params, setParams] = useSearchParams();
  const spot = data && findSpot(data, Number(params.get('boitier')));
  const wanted = Number(params.get('etagere'));
  // Un boîtier à ranger n'a pas d'étagère : celle de l'adresse reste affichée.
  const shelf = spot?.shelf ?? data?.shelves.find((s) => s.id === wanted) ?? data?.shelves[0];
  const shelfId = shelf?.id;
  const showShelf = useCallback((id: number) => setParams({ etagere: String(id) }, { replace: true }), []);
  const select = useCallback(
    (id: number | null) => setParams({ ...(shelfId && { etagere: String(shelfId) }), ...(id && { boitier: String(id) }) }, { replace: true }),
    [shelfId],
  );
  return { data, error, refetch, spot, shelf, showShelf, select };
}

export function Shelves() {
  const { data, error, refetch, spot, shelf, showShelf, select } = useShelfSelection();
  const [dialog, setDialog] = useState<'create' | 'edit' | 'sort'>();
  const move = useMove();
  const action = useShelfAction((saved) => {
    setDialog(undefined);
    if (saved.id) showShelf(saved.id);
  });
  const open = (which: typeof dialog) => {
    action.reset();
    setDialog(which);
  };
  const close = () => setDialog(undefined);
  const count = shelf?.rows.reduce((n, r) => n + r.copies.length, 0) ?? 0;
  const small = `${secondaryButton} min-h-11! text-sm`;
  return (
    <div className={`flex flex-col gap-4 ${spot ? 'pb-40' : ''}`}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="page-head">
        <PageTitle>Mes étagères</PageTitle>
        {shelf && (
          <p className="mt-1 text-sm text-muted">
            {shelf.label} · {plural(shelf.rows.length, 'rangée')} · {plural(count, 'boîtier')}
          </p>
        )}
        </div>
        <ViewToggle current="/etageres" shelfId={shelf?.id} />
      </div>
      <Visitors />
      {error && (
        <ErrorMessage error={error}>
          <button type="button" className={secondaryButton} onClick={() => refetch()}>Réessayer</button>
        </ErrorMessage>
      )}
      {!data && !error && <Loading />}
      {data && !shelf && (
        <div className="mx-auto flex max-w-sm flex-col gap-5 py-10 text-center">
          <p className="text-muted">Décris ton premier meuble : la pièce, le nombre de rangées et combien de boîtiers tiennent sur chacune.</p>
          <button type="button" className={primaryButton} onClick={() => open('create')}>Créer une étagère</button>
        </div>
      )}
      {data && shelf && (
        <>
          <ShelfTabs shelves={data.shelves} current={shelf} onSelect={showShelf}>
            <button type="button" className={addPill} onClick={() => open('create')}>+ Étagère</button>
          </ShelfTabs>
          {move.isError && <ErrorMessage error={move.error} />}
          {count + data.unplaced.length === 0
            ? <p className="py-6 text-center text-muted">Aucun boîtier à ranger. <Link to="/scanner" className="font-semibold text-accent underline">Ajouter un film</Link></p>
            : <p className="text-sm text-muted">Maintiens une tranche pour la déplacer, ou touche-la pour la choisir.</p>}
          <ShelfBoard data={data} shelf={shelf} selected={spot?.copy.id ?? null} onSelect={select} move={move} />
          <div className="flex max-w-md gap-3">
            <button type="button" className={small} onClick={() => open('sort')}>Trier de A à Z</button>
            <button type="button" className={small} onClick={() => open('edit')}>Modifier l'étagère</button>
          </div>
        </>
      )}
      {data && spot && (
        <div className="fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-10 mx-auto max-w-xl px-5 lg:bottom-6">
          <SelectedCopy spot={spot} onClose={() => select(null)}>
            <MoveControls spot={spot} shelves={data.shelves} move={move} />
          </SelectedCopy>
        </div>
      )}
      {(dialog === 'create' || (dialog === 'edit' && shelf)) && (
        <ShelfForm shelf={dialog === 'edit' ? shelf : undefined} rooms={[...new Set(data?.shelves.map((s) => s.room))]} action={action} onClose={close} />
      )}
      {dialog === 'sort' && shelf && data && <SortDialog shelf={shelf} unplaced={data.unplaced.length} action={action} onClose={close} />}
    </div>
  );
}
