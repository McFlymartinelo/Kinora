import { type FormEvent, useState } from 'react';
import { ApiError, api } from '../api';
import { ErrorMessage, inputStyle, PageTitle, primaryButton } from '../components/ui';

/** Retour après connexion : une adresse de ce site seulement. */
const destination = () => {
  const target = new URLSearchParams(window.location.search).get('retour') ?? '/';
  return /^\/(?![/\\])[^\s\\]*$/.test(target) ? target : '/';
};

export function Login() {
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api.login({ email: String(form.get('email')), password: String(form.get('password')) });
      // Rechargement complet : rien ne reste en mémoire d'une session précédente.
      window.location.replace(destination());
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('internal', 'Connexion impossible.'));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex max-w-sm flex-col gap-5 px-5 pt-[calc(3rem+env(safe-area-inset-top))]">
      <PageTitle>Connexion</PageTitle>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 font-semibold">
          Adresse e-mail
          <input className={inputStyle} name="email" type="email" autoComplete="username" required />
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">
          Mot de passe
          <input className={inputStyle} name="password" type="password" autoComplete="current-password" required />
        </label>
        {error != null && <ErrorMessage error={error} />}
        <button type="submit" className={primaryButton} disabled={busy}>
          {busy ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
    </main>
  );
}
