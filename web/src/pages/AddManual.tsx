import { useId } from 'react';
import { useSearchParams } from 'react-router';
import { CopyForm, TextField } from '../components/CopyForm';
import { inputStyle, PageTitle } from '../components/ui';

const text = (data: FormData, name: string) => String(data.get(name) ?? '').trim();
const list = (value: string) => value.split(',').map((s) => s.trim()).filter(Boolean);
const number = (value: string) => (value ? Number(value) : null);

export function AddManual() {
  const [params] = useSearchParams();
  const title = params.get('titre') ?? '';
  const titleId = useId();
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back={`/ajouter${title ? `?${new URLSearchParams({ q: title })}` : ''}`}>Saisie manuelle</PageTitle>
      <CopyForm
        film={(data) => ({
          manual: {
            title: text(data, 'filmTitle'),
            year: number(text(data, 'year')),
            runtimeMinutes: number(text(data, 'runtimeMinutes')),
            directors: list(text(data, 'directors')),
            genres: list(text(data, 'genres')),
            overview: text(data, 'overview') || null,
          },
        })}
        renderFilm={(errors) => (
          <>
            <div>
              <label htmlFor={titleId} className="mb-2 block text-sm text-muted">Titre (obligatoire)</label>
              <input id={titleId} name="filmTitle" required defaultValue={title} autoComplete="off" className={inputStyle}
                aria-invalid={errors.title ? true : undefined}
                aria-describedby={errors.title ? `${titleId}-error` : undefined} />
              {errors.title && <p id={`${titleId}-error`} className="mt-1.5 text-sm text-danger">Indique le titre du film.</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <TextField name="year" label="Année" errors={errors} inputMode="numeric" />
              <TextField name="runtimeMinutes" label="Durée (minutes)" errors={errors} inputMode="numeric" />
            </div>
            <TextField name="directors" label="Réalisation (noms séparés par des virgules)" errors={errors} />
            <TextField name="genres" label="Genres (séparés par des virgules)" errors={errors} />
            <TextField name="overview" label="Synopsis" errors={errors} multiline />
          </>
        )}
      />
    </div>
  );
}
