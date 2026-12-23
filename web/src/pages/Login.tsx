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
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10">
      <p className="mb-4 flex items-center gap-3 font-display text-3xl font-bold">
        <img src="/icons/kinora-favicon.svg" alt="" width="44" height="44" />Kinora
      </p>
      <PageTitle size="text-2xl">Connexion</PageTitle>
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
