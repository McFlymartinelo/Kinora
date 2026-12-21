import { Link, Navigate, useParams } from 'react-router';
import { api } from '../api';
import { CopyForm } from '../components/CopyForm';
import { ErrorMessage, Loading, PageTitle, secondaryButton, textButton } from '../components/ui';
import { addUrl, copyFromCode, useAdded, useEan } from '../ean';
import { plural } from '../labels';

/** Aiguille un code-barres : boîtier déjà validé, film probable, ou recherche par titre. */
export function AddByCode() {
  const { ean = '' } = useParams();
  const { data: found, error, refetch } = useEan(ean);
  const added = useAdded();
  if (found && found.status !== 'known')
    return (
      <Navigate replace to={found.match
        ? addUrl(`/ajouter/tmdb/${found.match.tmdbId}`, { q: found.query, ean: found.ean })
        : addUrl('/ajouter', { q: found.query, ean: found.ean })} />
    );
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back="/scanner">{found ? 'Boîtier reconnu' : 'Code détecté'}</PageTitle>
      <p className="font-display text-xl font-bold tracking-wider">{ean}</p>
      {!found && !error && <Loading>Recherche du film…</Loading>}
      {error && (
        <ErrorMessage error={error}>
          <button type="button" className={secondaryButton} onClick={() => refetch()}>Réessayer</button>
          <Link to={addUrl('/ajouter', { ean })} className={textButton}>Chercher par titre</Link>
        </ErrorMessage>
      )}
      {found && (
        <>
          {found.owned > 0 && (
            <p role="status" className="rounded-xl border border-accent bg-surface px-4 py-3">
              Tu as déjà {plural(found.owned, 'exemplaire')} de ce boîtier.{' '}
              <Link to={`/films/${found.films[0]!.id}`} className="font-semibold text-accent underline">Voir la fiche</Link>
            </p>
          )}
          {found.films.length === 1 && (
            <p className="font-display text-xl font-bold wrap-anywhere">
              {found.films[0]!.title} {found.films[0]!.year && <span className="text-base font-normal text-muted">({found.films[0]!.year})</span>}
            </p>
          )}
          <CopyForm copy={copyFromCode(found.ean, found)}
            films={found.films.map((f) => ({ ...f, ref: { filmId: f.id }, filmId: f.id }))}
            submitLabel={found.owned ? 'Ajouter un autre exemplaire' : 'Ajouter à ma collection'}
            save={api.addCopy} onSaved={(copy) => added(copy, found.ean)}
            footer={<Link to={addUrl('/ajouter', { ean: found.ean })} className={textButton}>Ce n'est pas le bon film</Link>} />
        </>
      )}
    </div>
  );
}
