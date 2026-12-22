import { type FilmRef, type Format, FORMATS, type Wish, wishPatchSchema } from '@kinora/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { api } from '../api';
import { FORMAT_LABELS, PRIORITY_LABELS } from '../labels';
import { forgetCollection } from '../shelves';
import { optional, Select, TextField } from './fields';
import { Modal } from './Modal';
import { ErrorMessage, primaryButton, secondaryButton } from './ui';

/** Crée une envie pour `film`, ou modifie `wish`. */
export function WishForm({ title, film, wish, format, onClose, onSaved }: {
  title: string; film?: FilmRef; wish?: Wish; format?: Format; onClose: () => void; onSaved?: () => void;
}) {
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const run = useMutation({
    mutationFn: (action: () => Promise<Wish[]>) => action(),
    onSuccess: async (wishes) => {
      await forgetCollection(client, true);
      client.setQueryData(['wishlist'], wishes);
      onClose();
      onSaved?.();
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (run.isPending) return;
    const data = new FormData(event.currentTarget);
    const input = wishPatchSchema.parse({
      format: optional(data, 'format'), priority: Number(data.get('priority')), notes: optional(data, 'notes')?.slice(0, 1000),
    });
    run.mutate(() => (wish ? api.updateWish(wish.id, input) : api.addWish({ film: film!, ...input })));
  }
  return (
    <Modal title={wish ? title : `Ajouter « ${title} » à mes envies`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4 [&_select]:bg-bg [&_textarea]:bg-bg">
        <Select name="format" label="Format voulu" defaultValue={wish ? (wish.format ?? '') : (format ?? '')}>
          <option value="">Peu importe</option>
          {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_LABELS[f]}</option>)}
        </Select>
        <Select name="priority" label="Priorité" defaultValue={String(wish?.priority ?? 2)}>
          {Object.entries(PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <TextField name="notes" label="Notes (édition, prix, boutique…)" errors={{}} multiline defaultValue={wish?.notes} />
        {run.isError && <ErrorMessage error={run.error} />}
        <button type="submit" aria-disabled={run.isPending} className={primaryButton}>{wish ? 'Enregistrer' : 'Ajouter à mes envies'}</button>
      </form>
      <button type="button" className={secondaryButton} onClick={onClose}>Annuler</button>
      {wish && (
        <button type="button" className="min-h-11 font-semibold text-danger"
          onClick={() => (confirming ? run.mutate(() => api.deleteWish(wish.id)) : setConfirming(true))}>
          {confirming ? 'Confirmer : retirer cette envie' : 'Retirer de mes envies'}
        </button>
      )}
    </Modal>
  );
}
