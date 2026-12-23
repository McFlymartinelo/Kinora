import { Component, lazy, type ReactNode, Suspense, useState } from 'react';
import { Link } from 'react-router';
import { SelectedCopy } from '../components/SelectedCopy';
import { ShelfTabs } from '../components/ShelfTabs';
import { ErrorMessage, inputStyle, Loading, PageTitle, secondaryButton } from '../components/ui';
import { ViewToggle } from '../components/ViewToggle';
import { useShelfSelection } from './Shelves';

// Three.js n'est téléchargé qu'à l'ouverture de cette page.
const Shelf3D = lazy(() => import('../components/Shelf3D'));

function hasWebGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return gl !== null;
}

class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override render() {
    return this.state.failed ? <Unavailable /> : this.props.children;
  }
}
const Unavailable = () => (
  <div role="alert" className="flex h-full flex-col items-center justify-center gap-4 p-5 text-center">
    <p>La vue 3D ne peut pas s'afficher sur cet appareil.</p>
    <Link to="/etageres" className={secondaryButton}>Voir les étagères en 2D</Link>
  </div>
);

export function Shelves3D() {
  const { data, error, refetch, spot, shelf, showShelf, select } = useShelfSelection();
  const [supported] = useState(hasWebGl);
  const copies = shelf?.rows.flatMap((r) => r.copies) ?? [];
  const selected = spot?.shelf ? spot : undefined;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="page-head">
          <PageTitle>Mes étagères</PageTitle>
          <p className="mt-1 text-sm text-muted">Glisse pour tourner, pince pour zoomer</p>
        </div>
        <ViewToggle current="/etageres/3d" shelfId={shelf?.id} />
      </div>
      {error && (
        <ErrorMessage error={error}>
          <button type="button" className={secondaryButton} onClick={() => refetch()}>Réessayer</button>
        </ErrorMessage>
      )}
      {!data && !error && <Loading />}
      {data && !shelf && <Link to="/etageres" className={secondaryButton}>Créer une étagère</Link>}
      {data && shelf && (
        <>
          {data.shelves.length > 1 && <ShelfTabs shelves={data.shelves} current={shelf} onSelect={showShelf} />}
          {/* svh : la barre d'adresse qui se replie ne doit pas recadrer la vue. */}
          <div className="-mx-5 h-[max(18rem,38svh)] sm:mx-0 sm:h-[60svh]">
            {supported ? (
              <Fallback>
                <Suspense fallback={<Loading>Chargement de la 3D…</Loading>}>
                  <Shelf3D shelf={shelf} selected={selected?.copy.id ?? null} onSelect={select} />
                </Suspense>
              </Fallback>
            ) : <Unavailable />}
          </div>
          {selected && <SelectedCopy spot={selected} onClose={() => select(null)} />}
          {copies.length > 0 ? (
            <select aria-label="Choisir un boîtier" value={selected?.copy.id ?? ''} className={inputStyle}
              onChange={(e) => select(Number(e.target.value) || null)}>
              <option value="">Choisir un boîtier…</option>
              {shelf.rows.map((r, i) => r.copies.length > 0 && (
                <optgroup key={r.id} label={`Rangée ${i + 1}`}>
                  {r.copies.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </optgroup>
              ))}
            </select>
          ) : <p className="text-center text-muted">Cette étagère est vide.</p>}
        </>
      )}
    </div>
  );
}
