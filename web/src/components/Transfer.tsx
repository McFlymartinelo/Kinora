import type { ImportReport } from '@kinora/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { plural } from '../labels';
import { Modal } from './Modal';
import { ErrorMessage, primaryButton, secondaryButton } from './ui';

const MAX_SIZE = 18 * 1024 * 1024;
type Mode = 'add' | 'replace';

function summary(r: ImportReport): string {
  const parts = [
    plural(r.copies, 'exemplaire'), r.wishes && plural(r.wishes, 'envie'), r.loans && plural(r.loans, 'prêt'),
    r.shelves && plural(r.shelves, 'étagère'),
  ].filter(Boolean);
  return parts.join(', ');
}

async function readFile(file: File): Promise<string> {
  if (file.size > MAX_SIZE) throw new ApiError('too_large', 'Ce fichier est trop gros (18 Mo au maximum).');
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes); // CSV enregistré par un ancien Excel
  }
}

export function Transfer({ picture }: { picture?: ReactNode }) {
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const download = useMutation({ mutationFn: api.download });
  // Le fichier est d'abord vérifié à blanc : rien n'est écrit avant la confirmation.
  const check = useMutation({
    mutationFn: async ({ file, mode }: { file: File; mode: Mode }) => {
      const content = await readFile(file);
      return { file, content, mode, report: await api.import({ content, mode, dryRun: true }) };
    },
  });
  const run = useMutation({
    mutationFn: (v: { content: string; mode: Mode }) => api.import({ content: v.content, mode: v.mode, dryRun: false }),
    onSuccess: () => {
      check.reset();
      // Tout a pu changer, sauf l'identité.
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    },
    onSettled: () => setConfirming(false),
  });
  const ready = check.data;
  const start = () => ready && !run.isPending && run.mutate(ready);
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-surface p-5">
      <h2 className="font-display text-lg font-bold">Sauvegarde et transfert</h2>
      <div className="flex flex-col gap-3">
        <div className="flex gap-4">
          {picture}
          <p className="min-w-0 self-center text-sm text-muted">
            La sauvegarde JSON contient tout : exemplaires, étagères, prêts, envies et codes-barres.
            Le CSV s'ouvre dans un tableur, avec une ligne par boîtier.
          </p>
        </div>
        <div className="flex gap-3">
          <button type="button" className={`${secondaryButton} bg-bg! px-2! text-sm`} disabled={download.isPending} onClick={() => download.mutate('json')}>Exporter en JSON</button>
          <button type="button" className={`${secondaryButton} bg-bg! px-2! text-sm`} disabled={download.isPending} onClick={() => download.mutate('csv')}>Exporter en CSV</button>
        </div>
        {download.isError && <ErrorMessage error={download.error} />}
      </div>
      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <p className="text-sm text-muted">
          Tu peux importer une sauvegarde Kinora ou un CSV. Seule la colonne « Titre » est obligatoire ;
          « Année », « Format » et « Code-barres » sont aussi reconnues.
        </p>
        <input ref={input} type="file" accept=".json,.csv,application/json,text/csv" aria-label="Fichier à importer" className="sr-only" tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ''; // le même fichier corrigé peut être rechoisi
            run.reset();
            if (file) check.mutate({ file, mode: 'add' });
          }} />
        <button type="button" className={`${secondaryButton} bg-bg!`} disabled={check.isPending || run.isPending} onClick={() => input.current?.click()}>
          {check.isPending ? 'Vérification…' : 'Importer un fichier'}
        </button>
        {check.isError && <ErrorMessage error={check.error} />}
        <div role="status" className={ready || run.isSuccess ? 'flex flex-col gap-1.5 rounded-xl border border-line bg-bg p-3' : ''}>
          {ready && (
            <>
              <p className="text-sm font-semibold wrap-anywhere">{ready.file.name}</p>
              <p>À importer : {summary(ready.report)}.</p>
              {ready.report.skipped > 0 && <p className="text-sm text-muted">{plural(ready.report.skipped, 'exemplaire déjà présent, ignoré', 'exemplaires déjà présents, ignorés')}.</p>}
              {ready.report.kind === 'csv' && <p className="text-sm text-muted">Importer deux fois un CSV sans colonne « Ajouté le » crée des doublons.</p>}
            </>
          )}
          {!ready && run.isSuccess && <p>Import terminé : {summary(run.data)}.</p>}
        </div>
        {ready && (
          <>
            {ready.report.kind === 'json' && (
              <fieldset className="flex flex-col">
                <legend className="text-sm text-muted">Que faire de la collection actuelle ?</legend>
                {([['add', 'La garder, et ajouter ce qui manque'], ['replace', 'Tout remplacer par cette sauvegarde']] as const).map(([mode, label]) => (
                  <label key={mode} className="flex min-h-11 items-center gap-3">
                    <input type="radio" name="mode" checked={ready.mode === mode} className="size-5 shrink-0 accent-accent"
                      onChange={() => check.mutate({ file: ready.file, mode })} />
                    {label}
                  </label>
                ))}
              </fieldset>
            )}
            {run.isError && <ErrorMessage error={run.error} />}
            <button type="button" className={primaryButton} disabled={run.isPending}
              onClick={() => (ready.mode === 'replace' ? setConfirming(true) : start())}>
              {run.isPending ? 'Import…' : 'Importer'}
            </button>
            <button type="button" className="min-h-11 font-semibold text-accent" onClick={() => check.reset()}>Annuler</button>
          </>
        )}
      </div>
      {confirming && ready && (
        <Modal title="Tout remplacer ?" onClose={() => setConfirming(false)}>
          <p className="text-muted">
            Ta collection, tes étagères, tes prêts et tes envies seront remplacés par le contenu du fichier.
            Une copie de la base actuelle est d'abord gardée sur le serveur.
          </p>
          <button type="button" className={secondaryButton} onClick={() => setConfirming(false)}>Annuler</button>
          <button type="button" className={`${primaryButton} bg-danger!`} disabled={run.isPending} onClick={start}>Tout remplacer</button>
        </Modal>
      )}
    </section>
  );
}
