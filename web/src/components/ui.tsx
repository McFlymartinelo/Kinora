import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { ApiError } from '../api';
import { BackIcon } from './icons';

export const primaryButton =
  'flex min-h-13 w-full items-center justify-center rounded-[14px] bg-accent px-5 font-semibold text-on-accent disabled:opacity-60';
export const secondaryButton =
  'flex min-h-12 w-full items-center justify-center rounded-xl border border-control bg-surface px-4 font-semibold';
export const textButton = 'flex min-h-11 w-full items-center justify-center font-semibold text-accent';
export const inputStyle =
  'w-full min-h-12 rounded-xl border border-control bg-surface px-3.5 text-base text-text placeholder:text-muted aria-invalid:border-danger';

/** Titre de page. Après une navigation, il reçoit le focus pour annoncer la page. */
export function PageTitle({ children, back }: { children: string; back?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  // Clé lue à l'arrivée seulement : une mise à jour de l'adresse ne doit pas voler le focus.
  const [arrivedByLink] = useState(useLocation().key !== 'default');
  useEffect(() => {
    if (!arrivedByLink) return;
    window.scrollTo(0, 0);
    ref.current?.focus({ preventScroll: true });
  }, [arrivedByLink]);
  return (
    <div className="flex items-center gap-3">
      <title>{`${children} · Kinora`}</title>
      {back && (
        <Link to={back} aria-label="Retour"
          className="grid size-11 shrink-0 place-items-center rounded-xl border border-control bg-surface">
          <BackIcon size={20} />
        </Link>
      )}
      <h1 ref={ref} tabIndex={-1}
        className={`font-display font-bold leading-tight ${back ? 'text-2xl' : 'text-3xl'}`}>
        {children}
      </h1>
    </div>
  );
}

export function ErrorMessage({ error, children }: { error: unknown; children?: ReactNode }) {
  const known = error instanceof ApiError ? error : null;
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-danger bg-surface p-4">
      <p>{known?.message ?? 'Une erreur inattendue est survenue.'}</p>
      {known?.code === 'session' && (
        <button type="button" className={secondaryButton} onClick={() => window.location.reload()}>
          Recharger la page
        </button>
      )}
      {children}
    </div>
  );
}

export const Loading = ({ children = 'Chargement…' }: { children?: string }) => (
  <p role="status" className="py-6 text-center text-muted">{children}</p>
);
