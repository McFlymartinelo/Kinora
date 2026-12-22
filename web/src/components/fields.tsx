import type { ManualFilm } from '@kinora/shared';
import { type ReactNode, useId } from 'react';
import { inputStyle } from './ui';

export type FieldErrors = Record<string, string>;

interface FieldProps {
  name: string;
  label: string;
  errors: FieldErrors;
  multiline?: boolean;
  placeholder?: string;
  inputMode?: 'numeric';
  type?: 'date';
  max?: string;
  required?: boolean;
  /** Valeurs suggérées. */
  list?: string[];
  defaultValue?: string | number | null;
}
export function TextField({ name, label, errors, multiline, defaultValue, list, type, max, ...rest }: FieldProps) {
  const id = useId();
  const error = errors[name];
  const props = {
    id, name, ...rest,
    defaultValue: defaultValue ?? '',
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : undefined,
    className: inputStyle,
  };
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm text-muted">{label}</label>
      {multiline ? <textarea {...props} rows={3} className={`${inputStyle} py-3`} /> : <input {...props} type={type} max={max} autoComplete="off" list={list && `${id}-list`} />}
      {list && <datalist id={`${id}-list`}>{list.map((v) => <option key={v} value={v} />)}</datalist>}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">{error}</p>}
    </div>
  );
}

export function Select({ name, label, defaultValue, children }: {
  name: string; label: string; defaultValue: string; children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-2 block text-sm text-muted">{label}</label>
      <select id={id} name={name} defaultValue={defaultValue} className={inputStyle}>{children}</select>
    </div>
  );
}

export const issuesByField = (issues: { path: PropertyKey[]; message: string }[]): FieldErrors =>
  Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message]).reverse());

export const optional = (data: FormData, name: string) => String(data.get(name) ?? '').trim() || null;

/** Donne le focus au premier champ en erreur, en ouvrant le bloc replié qui le contient. */
export function focusFirstError(form: HTMLFormElement, errors: FieldErrors): void {
  const names = new Set(Object.keys(errors));
  const first = [...form.elements].find(
    (e): e is HTMLElement => e instanceof HTMLElement && names.has(e.getAttribute('name') ?? ''),
  );
  const details = first?.closest('details');
  if (details) details.open = true;
  first?.focus();
}

const names = (value: string | null) => (value ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const number = (value: string | null) => (value ? Number(value) : null);

/** Valeurs brutes du formulaire, à valider avec les schémas partagés. */
export const manualFilmFrom = (data: FormData): ManualFilm => ({
  title: optional(data, 'filmTitle') ?? '',
  year: number(optional(data, 'year')),
  runtimeMinutes: number(optional(data, 'runtimeMinutes')),
  directors: names(optional(data, 'directors')),
  genres: names(optional(data, 'genres')),
  overview: optional(data, 'overview'),
});

export function ManualFilmFields({ errors, film = {} }: { errors: FieldErrors; film?: Partial<ManualFilm> }) {
  return (
    <>
      <TextField name="filmTitle" label="Titre (obligatoire)" errors={errors} required defaultValue={film.title} />
      <div className="grid grid-cols-2 gap-3">
        <TextField name="year" label="Année" errors={errors} inputMode="numeric" defaultValue={film.year} />
        <TextField name="runtimeMinutes" label="Durée (minutes)" errors={errors} inputMode="numeric"
          defaultValue={film.runtimeMinutes} />
      </div>
      <TextField name="directors" label="Réalisation (noms séparés par des virgules)" errors={errors}
        defaultValue={film.directors?.join(', ')} />
      <TextField name="genres" label="Genres (séparés par des virgules)" errors={errors}
        defaultValue={film.genres?.join(', ')} />
      <TextField name="overview" label="Synopsis" errors={errors} multiline defaultValue={film.overview} />
    </>
  );
}
