import { type Copy, loanInputSchema } from '@kinora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { api } from '../api';
import { daysSince, longDate, today } from '../labels';
import { forgetCollection } from '../shelves';
import { type FieldErrors, focusFirstError, issuesByField, optional, TextField } from './fields';
import { Modal } from './Modal';
import { ErrorMessage, primaryButton, secondaryButton } from './ui';

export const useLoans = () => useQuery({ queryKey: ['loans'], queryFn: api.loans });

export function useReturn() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.returnLoan(id, today()),
    onSuccess: async (loans) => {
      await forgetCollection(client, true);
      client.setQueryData(['loans'], loans);
    },
  });
}

/** Prêt en cours, ou bouton pour prêter, dans la fiche d'un exemplaire. */
export function LoanPanel({ copy, title }: { copy: Copy; title: string }) {
  const [lending, setLending] = useState(false);
  const giveBack = useReturn();
  if (copy.loan)
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-accent p-3">
        <p className="text-sm">
          Prêté à <strong className="wrap-anywhere">{copy.loan.borrower}</strong> depuis le {longDate(copy.loan.loanedOn)}
          <span className="text-muted"> ({daysSince(copy.loan.loanedOn)})</span>
        </p>
        {giveBack.isError && <ErrorMessage error={giveBack.error} />}
        <button type="button" className={primaryButton} disabled={giveBack.isPending} onClick={() => giveBack.mutate(copy.loan!.id)}>
          On me l'a rendu
        </button>
      </div>
    );
  return (
    <>
      <button type="button" className={primaryButton} onClick={() => setLending(true)}>Prêter à un ami</button>
      {lending && <LoanForm copyId={copy.id} title={title} onClose={() => setLending(false)} />}
    </>
  );
}

export function LoanForm({ copyId, title, onClose }: { copyId: number; title: string; onClose: () => void }) {
  const client = useQueryClient();
  const [errors, setErrors] = useState<FieldErrors>({});
  const borrowers = useLoans().data?.borrowers ?? [];
  const lend = useMutation({
    mutationFn: api.lend,
    onSuccess: async (loans) => {
      await forgetCollection(client, true);
      client.setQueryData(['loans'], loans);
      onClose();
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lend.isPending) return;
    const data = new FormData(event.currentTarget);
    const result = loanInputSchema.safeParse({
      copyId, borrower: optional(data, 'borrower') ?? '', loanedOn: optional(data, 'loanedOn') ?? '', notes: optional(data, 'notes'),
    });
    const found = result.success ? {} : issuesByField(result.error.issues);
    setErrors(found);
    if (result.success) lend.mutate(result.data);
    else focusFirstError(event.currentTarget, found);
  }
  return (
    <Modal title={`Prêter « ${title} »`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 [&_input]:bg-bg [&_textarea]:bg-bg">
        <TextField name="borrower" label="À qui ?" errors={errors} list={borrowers} />
        <TextField name="loanedOn" label="Depuis le" type="date" max={today()} errors={errors} defaultValue={today()} />
        <TextField name="notes" label="Notes" errors={errors} multiline />
        {lend.isError && <ErrorMessage error={lend.error} />}
        <button type="submit" aria-disabled={lend.isPending} className={primaryButton}>Noter le prêt</button>
      </form>
      <button type="button" className={secondaryButton} onClick={onClose}>Annuler</button>
    </Modal>
  );
}
