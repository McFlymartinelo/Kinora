import {
  CONDITIONS, type Copy, copyInputSchema, type CopyInput, fieldIssues, type FilmRef, type Format, type Shelf, sortTitle, suggestRow,
} from '@kinora/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useState } from 'react';
import {
  COMMON_LANGUAGES, CONDITION_LABELS, FORMAT_LABELS, languageName, OTHER_LANGUAGES, REGIONS,
} from '../labels';
import { FORMAT_COLORS } from './CopyTile';
import { type FieldErrors, focusFirstError, manualFilmFrom, ManualFilmFields, optional, Select, TextField } from './fields';
import { Poster } from './Poster';
import { resultStyle, TmdbSearch } from './TmdbSearch';
import { forgetCollection, useShelves } from '../shelves';
import { ErrorMessage, primaryButton, secondaryButton, textButton } from './ui';

const chip =
  'flex min-h-11 items-center justify-center border border-control bg-surface px-4 text-sm font-medium has-checked:border-text has-checked:bg-text has-checked:font-semibold has-checked:text-bg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent';

function Languages({ name, label, initial }: { name: string; label: string; initial: string[] }) {
  const [shown, setShown] = useState([...new Set([...COMMON_LANGUAGES, ...initial])]);
  const others = OTHER_LANGUAGES.filter((l) => !shown.includes(l))
    .map((code) => ({ code, label: languageName(code) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  return (
    <fieldset>
      <legend className="mb-2 text-sm text-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {shown.map((code) => (
          <label key={code} className={`${chip} rounded-full`}>
            <input type="checkbox" name={name} value={code} className="sr-only"
              defaultChecked={initial.includes(code) || !COMMON_LANGUAGES.includes(code)} />
            {languageName(code)}
          </label>
        ))}
        <select aria-label={`${label} : ajouter une langue`} value=""
          onChange={(e) => setShown([...shown, e.target.value])}
          className="min-h-11 rounded-full border border-dashed border-control bg-bg px-3 text-sm text-muted">
          <option value="" disabled>+ Autre</option>
          {others.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
        </select>
      </div>
    </fieldset>
  );
}

/** Champ « Rangement », absent tant qu'aucune étagère n'est décrite. */
function RowSelect({ defaultValue, title }: { defaultValue: string; title?: string }) {
  const shelves: Shelf[] = useShelves().data?.shelves ?? [];
  if (shelves.length === 0) return null;
  const suggested = title && suggestRow(shelves, sortTitle(title));
  const rows = shelves.flatMap((shelf) => shelf.rows.map((r, i) => ({
    id: r.id,
    label: `${shelf.label} · Rangée ${i + 1}`,
    full: r.copies.length >= r.capacity,
  })));
  const best = suggested ? rows.find((r) => r.id === suggested.id) : undefined;
  return (
    <Select name="row" label="Rangement" defaultValue={defaultValue}>
      <option value="auto">{best ? `${best.label} (suggérée${best.full ? ', pleine' : ''})` : 'Rangée suggérée, par ordre alphabétique'}</option>
      <option value="">À ranger plus tard</option>
      {rows.map((r) => <option key={r.id} value={r.id}>{r.label}{r.full && ' (pleine)'}</option>)}
    </Select>
  );
}

export interface FilmEntry {
  ref: FilmRef;
  title: string;
  year: number | null;
  posterPath: string | null;
  /** Identifiants servant à éviter les doublons. */
  filmId?: number | null;
  tmdbId?: number | null;
}

function BoxFilms({ films, onChange }: { films: FilmEntry[]; onChange: (films: FilmEntry[]) => void }) {
  const [adding, setAdding] = useState(false);
  const has = (tmdbId: number, filmId: number | null) =>
    films.some((f) => f.tmdbId === tmdbId || (filmId !== null && f.filmId === filmId));
  return (
    <section aria-label="Films du boîtier" className="flex flex-col gap-3">
      {films.length > 1 && (
        <ul className="flex flex-col gap-2">
          {films.map((f, i) => (
            <li key={`${f.filmId}-${f.tmdbId}-${f.title}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2">
              <Poster title={f.title} path={f.posterPath} size="w92" decorative className="w-9 shrink-0 rounded" />
              <span className="min-w-0 flex-1 wrap-anywhere">
                {f.title} {f.year && <span className="text-sm text-muted">({f.year})</span>}
              </span>
              <button type="button" aria-label={`Retirer ${f.title}`} className="min-h-11 px-3 text-sm font-semibold text-danger"
                onClick={() => onChange(films.filter((_, j) => j !== i))}>
                Retirer
              </button>
            </li>
          ))}
        </ul>
      )}
      {!adding ? (
        <button type="button" className={textButton} onClick={() => setAdding(true)}>
          {films.length > 1 ? 'Ajouter un autre film' : "C'est un coffret : ajouter un film"}
        </button>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border border-line p-3">
          <TmdbSearch renderResult={(r, content) => (
            <button type="button" disabled={has(r.tmdbId, r.filmId)} className={`${resultStyle} disabled:opacity-50`}
              onClick={() => {
                onChange([...films, { ...r, ref: r.filmId ? { filmId: r.filmId } : { tmdbId: r.tmdbId } }]);
                setAdding(false);
              }}>
              {content}
            </button>
          )} />
          <button type="button" className={secondaryButton} onClick={() => setAdding(false)}>Annuler</button>
        </div>
      )}
    </section>
  );
}

interface Props {
  /** Exemplaire à modifier, ou ce que l'on sait déjà d'un exemplaire à ajouter. */
  copy?: Partial<Copy>;
  /** Films du boîtier ; absent pour une saisie manuelle, dont les champs sont alors affichés. */
  films?: FilmEntry[];
  manualTitle?: string;
  submitLabel: string;
  save: (input: CopyInput) => Promise<Copy>;
  onSaved: (copy: Copy) => void;
  footer?: ReactNode;
}

export function CopyForm({ copy, films: initialFilms, manualTitle, submitLabel, save, onSaved, footer }: Props) {
  const [format, setFormat] = useState<Format>(copy?.format ?? 'bluray');
  const [films, setFilms] = useState(initialFilms);
  const [errors, setErrors] = useState<FieldErrors>({});
  const client = useQueryClient();
  const saving = useMutation({
    mutationFn: save,
    onSuccess: async (saved) => {
      await forgetCollection(client);
      onSaved(saved);
    },
  });

  // Un nouvel exemplaire est rangé par défaut ; un exemplaire existant ne bouge pas.
  const initialRow = copy?.id ? String(copy.place?.rowId ?? '') : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.isPending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => optional(data, name);
    // Absent si rien n'a changé : le boîtier garde alors sa position exacte.
    const row = text('row') ?? '';
    const input: Omit<Record<keyof CopyInput, unknown>, 'row'> & { row?: unknown } = {
      ...(data.has('row') && row !== initialRow && { row: row === 'auto' ? row : Number(row) || null }),
      films: films ? films.map((f) => f.ref) : [{ manual: manualFilmFrom(data) }],
      format,
      isSteelbook: data.has('isSteelbook'),
      ean: text('ean')?.replace(/[\s-]/g, '') ?? null,
      title: text('title'),
      edition: text('edition'),
      region: text('region'),
      condition: text('condition'),
      video: text('video'),
      audioDetails: text('audioDetails'),
      contents: text('contents'),
      extras: text('extras'),
      notes: text('notes'),
      audio: data.getAll('audio'),
      subtitles: data.getAll('subtitles'),
    };
    const result = copyInputSchema.safeParse(input);
    if (result.success) {
      setErrors({});
      saving.mutate(result.data);
      return;
    }
    const found: FieldErrors = {};
    for (const issue of fieldIssues(result.error.issues)) {
      // films.0.manual.year → year ; les autres champs sont au premier niveau.
      const field = String(issue.path[0] === 'films' ? issue.path[3] : issue.path[0]);
      if (issue.path[0] === 'films' && field === 'title') found.filmTitle = 'Indique le titre du film.';
      else found[field] ??= issue.message;
    }
    setErrors(found);
    focusFirstError(form, found);
  }

  const region = copy?.region !== undefined && copy.format === format ? (copy.region ?? '') : format === 'uhd4k' ? 'Toutes' : '';
  const regions = REGIONS[format];
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {films ? <BoxFilms films={films} onChange={setFilms} />
        : <ManualFilmFields errors={errors} film={{ title: manualTitle ?? '' }} />}
      {films && (films.length > 1 || copy?.title) && (
        <TextField name="title" label="Titre du coffret" errors={errors} defaultValue={copy?.title}
          placeholder="Affiché à la place du titre du premier film" />
      )}
      <fieldset>
        <legend className="mb-2 text-sm text-muted">Format</legend>
        <div className="flex gap-2">
          {(['bluray', 'uhd4k', 'dvd'] as const).map((f) => (
            <label key={f} className={`${chip} relative min-h-14! flex-1 overflow-hidden rounded-xl px-2! pt-2`}>
              <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-2 ${FORMAT_COLORS[f]}`} />
              <input type="radio" name="format" value={f} checked={format === f} onChange={() => setFormat(f)} className="sr-only" />
              {FORMAT_LABELS[f]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="isSteelbook" defaultChecked={copy?.isSteelbook} className="size-5 accent-accent" />
        Boîtier Steelbook
      </label>
      <RowSelect defaultValue={initialRow ?? 'auto'} title={films?.length === 1 && !copy?.title ? films[0]!.title : undefined} />
      {/* Ouvert pour un exemplaire existant : on vient justement compléter ces champs. */}
      <details open={copy?.id !== undefined} className="rounded-2xl bg-surface">
        <summary className="min-h-12 rounded-2xl px-4 py-3 font-semibold">
          Plus de détails <span className="text-sm font-normal text-muted">édition, langues, état…</span>
        </summary>
        <div className="flex flex-col gap-5 px-4 pt-1 pb-4 [&_input]:bg-bg [&_select]:bg-bg [&_textarea]:bg-bg">
          <TextField name="edition" label="Édition" errors={errors} placeholder="Collector, version longue…" defaultValue={copy?.edition} />
          <div className="flex gap-3">
            {/* La clé réinitialise la zone quand le format change : les zones ne sont pas les mêmes. */}
            <Select key={format} name="region" label="Zone" defaultValue={region}>
              <option value="">Non précisée</option>
              {regions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              {region && !regions.some(([value]) => value === region) && <option value={region}>{region}</option>}
            </Select>
            <Select name="condition" label="État" defaultValue={copy?.condition ?? ''}>
              <option value="">Non précisé</option>
              {CONDITIONS.map((c) => <option key={c} value={c}>{CONDITION_LABELS[c]}</option>)}
            </Select>
          </div>
          <Languages name="audio" label="Langues des pistes" initial={copy?.audio ?? []} />
          <Languages name="subtitles" label="Sous-titres" initial={copy?.subtitles ?? []} />
          <TextField name="ean" label="Code-barres (EAN)" errors={errors} inputMode="numeric" defaultValue={copy?.ean} />
          <TextField name="video" label="Image" errors={errors} placeholder="2160p · HDR10 · Dolby Vision" defaultValue={copy?.video} />
          <TextField name="audioDetails" label="Formats audio" errors={errors} placeholder="DTS-HD MA 5.1 (FR, EN)" defaultValue={copy?.audioDetails} />
          <TextField name="contents" label="Contenu du boîtier" errors={errors} placeholder="1 disque 4K UHD + 1 Blu-ray + livret" defaultValue={copy?.contents} />
          <TextField name="extras" label="Bonus" errors={errors} multiline defaultValue={copy?.extras} />
          <TextField name="notes" label="Notes" errors={errors} multiline defaultValue={copy?.notes} />
        </div>
      </details>
      {saving.isError && <ErrorMessage error={saving.error} />}
      <>
        {/* Toujours sous le pouce, même quand les détails sont ouverts. */}
        <div className="sticky bottom-0 z-1 bg-bg pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="submit" aria-disabled={saving.isPending} className={primaryButton}>
            {saving.isPending ? 'Enregistrement…' : submitLabel}
          </button>
        </div>
        {footer}
      </>
    </form>
  );
}
