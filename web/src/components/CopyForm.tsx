import {
  CONDITIONS, copyInputSchema, type CopyInput, fieldIssues, type FilmRef, FORMATS, type Format,
} from '@kinora/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api';
import {
  COMMON_LANGUAGES, CONDITION_LABELS, FORMAT_LABELS, languageName, OTHER_LANGUAGES, REGIONS,
} from '../labels';
import { ErrorMessage, inputStyle, primaryButton } from './ui';

export type FieldErrors = Record<string, string>;

interface FieldProps {
  name: string;
  label: string;
  errors: FieldErrors;
  multiline?: boolean;
  placeholder?: string;
  inputMode?: 'numeric';
  required?: boolean;
}
export function TextField({ name, label, errors, multiline, required, ...rest }: FieldProps) {
  const id = useId();
  const error = errors[name];
  const props = {
    id, name, required, ...rest,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : undefined,
    className: inputStyle,
  };
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm text-muted">{label}</label>
      {multiline ? <textarea {...props} rows={3} className={`${inputStyle} py-3`} /> : <input {...props} autoComplete="off" />}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">{error}</p>}
    </div>
  );
}

function Select({ name, label, children }: { name: string; label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-2 block text-sm text-muted">{label}</label>
      <select id={id} name={name} className={inputStyle}>{children}</select>
    </div>
  );
}

const chip =
  'flex min-h-11 items-center justify-center border border-control bg-surface px-4 text-sm font-medium has-checked:border-accent has-checked:bg-accent has-checked:font-semibold has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent';

function Languages({ name, label }: { name: string; label: string }) {
  const [shown, setShown] = useState(COMMON_LANGUAGES);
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
              defaultChecked={!COMMON_LANGUAGES.includes(code)} />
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

const optional = (data: FormData, name: string) => String(data.get(name) ?? '').trim() || null;

interface Props {
  /** Construit la référence du film à partir du formulaire. */
  film: (data: FormData) => FilmRef;
  /** Champs propres au film, affichés avant ceux de l'exemplaire. */
  renderFilm?: (errors: FieldErrors) => ReactNode;
  footer?: ReactNode;
}

export function CopyForm({ film, renderFilm, footer }: Props) {
  const [format, setFormat] = useState<Format>('bluray');
  const [errors, setErrors] = useState<FieldErrors>({});
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const navigate = useNavigate();
  const client = useQueryClient();
  const add = useMutation({
    mutationFn: api.addCopy,
    onSuccess: async (copy) => {
      await client.invalidateQueries({ queryKey: ['copies'] });
      navigate('/', { state: { added: copy.displayTitle } });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (add.isPending) return;
    const data = new FormData(event.currentTarget);
    const input: Record<keyof Omit<CopyInput, 'title'>, unknown> = {
      films: [film(data)],
      format,
      isSteelbook: data.has('isSteelbook'),
      ean: optional(data, 'ean')?.replace(/[\s-]/g, '') ?? null,
      edition: optional(data, 'edition'),
      region: optional(data, 'region'),
      condition: optional(data, 'condition'),
      video: optional(data, 'video'),
      audioDetails: optional(data, 'audioDetails'),
      contents: optional(data, 'contents'),
      extras: optional(data, 'extras'),
      notes: optional(data, 'notes'),
      audio: data.getAll('audio'),
      subtitles: data.getAll('subtitles'),
    };
    const result = copyInputSchema.safeParse(input);
    if (result.success) {
      setErrors({});
      add.mutate(result.data);
      return;
    }
    const found: FieldErrors = {};
    for (const issue of fieldIssues(result.error.issues)) {
      // films.0.manual.year → year ; les autres champs sont au premier niveau.
      const name = String(issue.path[0] === 'films' ? issue.path[3] : issue.path[0]);
      found[name] ??= issue.message;
    }
    setErrors(found);
    const names = new Set(Object.keys(found).map((n) => (n === 'title' ? 'filmTitle' : n)));
    const first = [...event.currentTarget.elements].find(
      (e): e is HTMLElement => e instanceof HTMLElement && names.has(e.getAttribute('name') ?? ''),
    );
    if (first && detailsRef.current?.contains(first)) detailsRef.current.open = true;
    first?.focus();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {renderFilm?.(errors)}
      <fieldset>
        <legend className="mb-2 text-sm text-muted">Format</legend>
        <div className="flex gap-2">
          {(['bluray', 'uhd4k', 'dvd'] satisfies (typeof FORMATS)[number][]).map((f) => (
            <label key={f} className={`${chip} flex-1 rounded-xl`}>
              <input type="radio" name="format" value={f} checked={format === f} onChange={() => setFormat(f)} className="sr-only" />
              {FORMAT_LABELS[f]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="isSteelbook" className="size-5 accent-accent" />
        Boîtier Steelbook
      </label>
      <TextField name="edition" label="Édition" errors={errors} placeholder="Collector, version longue…" />
      <div className="flex gap-3">
        <Select key={format} name="region" label="Zone">
          {format !== 'uhd4k' && <option value="">Non précisée</option>}
          {REGIONS[format].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select name="condition" label="État">
          <option value="">Non précisé</option>
          {CONDITIONS.map((c) => <option key={c} value={c}>{CONDITION_LABELS[c]}</option>)}
        </Select>
      </div>
      <Languages name="audio" label="Langues des pistes" />
      <Languages name="subtitles" label="Sous-titres" />
      <details ref={detailsRef} className="rounded-2xl border border-line bg-surface">
        <summary className="min-h-12 px-4 py-3 font-semibold">Plus de détails</summary>
        <div className="flex flex-col gap-5 px-4 pt-1 pb-4 [&_input]:bg-bg [&_textarea]:bg-bg">
          <TextField name="ean" label="Code-barres (EAN)" errors={errors} inputMode="numeric" />
          <TextField name="video" label="Image" errors={errors} placeholder="2160p · HDR10 · Dolby Vision" />
          <TextField name="audioDetails" label="Formats audio" errors={errors} placeholder="DTS-HD MA 5.1 (FR, EN)" />
          <TextField name="contents" label="Contenu du coffret" errors={errors} placeholder="1 disque 4K UHD + 1 Blu-ray + livret" />
          <TextField name="extras" label="Bonus" errors={errors} multiline />
          <TextField name="notes" label="Notes" errors={errors} multiline />
        </div>
      </details>
      {add.isError && <ErrorMessage error={add.error} />}
      <div className="flex flex-col gap-2.5">
        <button type="submit" aria-disabled={add.isPending} className={primaryButton}>
          {add.isPending ? 'Ajout en cours…' : 'Ajouter à ma collection'}
        </button>
        {footer}
      </div>
    </form>
  );
}
