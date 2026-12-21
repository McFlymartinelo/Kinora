import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { api } from '../api';
import { CopyForm } from '../components/CopyForm';
import { Modal } from '../components/Modal';
import { ErrorMessage, Loading, PageTitle, primaryButton, secondaryButton } from '../components/ui';
import { forgetCollection } from '../shelves';

export function EditCopy() {
  const { id = '' } = useParams();
  const from = (useLocation().state as { filmId?: number } | null)?.filmId;
  const navigate = useNavigate();
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const { data: copy, error } = useQuery({
    queryKey: ['copy', id],
    queryFn: () => api.copy(id),
    // Une relecture pendant la saisie ne doit rien changer sous les doigts.
    staleTime: Infinity,
    gcTime: 0,
  });
  const remove = useMutation({
    mutationFn: () => api.deleteCopy(copy!.id),
    onSuccess: async () => {
      await forgetCollection(client);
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
              <button type="button" className="min-h-11 font-semibold text-danger" onClick={() => setConfirming(true)}>
                Supprimer cet exemplaire
              </button>
            } />
          {confirming && (
            <Modal title={`Supprimer « ${copy.displayTitle} » ?`} onClose={() => setConfirming(false)}>
              <p className="text-muted">L'exemplaire et ses informations seront effacés. Cette action est définitive.</p>
              {remove.isError && <ErrorMessage error={remove.error} />}
              <button type="button" className={secondaryButton} onClick={() => setConfirming(false)}>Annuler</button>
              <button type="button" className={`${primaryButton} bg-danger!`} disabled={remove.isPending} onClick={() => remove.mutate()}>
                Supprimer
              </button>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
