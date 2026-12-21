import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { api } from '../api';
import { CopyForm } from '../components/CopyForm';
import { ErrorMessage, Loading, PageTitle, primaryButton, secondaryButton } from '../components/ui';

export function EditCopy() {
  const { id = '' } = useParams();
  const from = (useLocation().state as { filmId?: number } | null)?.filmId;
  const navigate = useNavigate();
  const client = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const { data: copy, error } = useQuery({
    queryKey: ['copy', id],
    queryFn: () => api.copy(id),
    // Une relecture pendant la saisie ne doit rien changer sous les doigts.
    staleTime: Infinity,
    gcTime: 0,
  });
  const remove = useMutation({
    mutationFn: () => api.deleteCopy(copy!.id),
    onSuccess: () => {
      client.removeQueries({ queryKey: ['copies'] });
      client.removeQueries({ queryKey: ['film'] });
      client.removeQueries({ queryKey: ['ean'] });
      navigate('/', { state: { notice: `« ${copy!.displayTitle} » a été supprimé.` } });
    },
  });
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back>Modifier l'exemplaire</PageTitle>
      {error ? <ErrorMessage error={error} /> : !copy && <Loading />}
      {copy && (
        <>
          <p className="font-display text-xl font-bold wrap-anywhere">{copy.displayTitle}</p>
          <CopyForm copy={copy} submitLabel="Enregistrer"
            films={copy.films.map((f) => ({ ...f, ref: { filmId: f.id }, filmId: f.id }))}
            save={(input) => api.updateCopy(copy.id, input)}
            onSaved={(saved) => {
              // Revenir en arrière garde un historique propre, si la fiche d'origine existe encore.
              if (saved.films.some((f) => f.id === from)) navigate(-1);
              else navigate(`/films/${saved.films[0]!.id}`, { replace: true });
            }}
            footer={
              <button type="button" className="min-h-11 font-semibold text-danger" onClick={() => dialog.current?.showModal()}>
                Supprimer cet exemplaire
              </button>
            } />
          <dialog ref={dialog} aria-labelledby="delete-title"
            className="m-auto w-[min(26rem,calc(100%-2.5rem))] rounded-2xl border border-line bg-raised p-5 text-text backdrop:bg-black/70">
            <div className="flex flex-col gap-4">
              <h2 id="delete-title" className="font-display text-xl font-bold">Supprimer « {copy.displayTitle} » ?</h2>
              <p className="text-muted">L'exemplaire et ses informations seront effacés. Cette action est définitive.</p>
              {remove.isError && <ErrorMessage error={remove.error} />}
              <button type="button" className={secondaryButton} onClick={() => dialog.current?.close()}>Annuler</button>
              <button type="button" className={`${primaryButton} bg-danger!`} disabled={remove.isPending} onClick={() => remove.mutate()}>
                Supprimer
              </button>
            </div>
          </dialog>
        </>
      )}
    </div>
  );
}
