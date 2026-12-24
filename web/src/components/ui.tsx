import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ApiError, loginUrl } from '../api';
import { useTheme } from '../theme';
import { Beam } from './Audience';
import { BackIcon } from './icons';
import { Cat, Lamp } from './Lamp';
import { Sign } from './Sign';
import { Skylight } from './Visitors';

export const primaryButton =
  'flex min-h-13 w-full items-center justify-center rounded-xl bg-accent px-5 font-semibold text-on-accent hover:brightness-110 disabled:opacity-60';
export const secondaryButton =
  'flex min-h-12 w-full items-center justify-center rounded-xl border border-control px-4 text-center font-semibold hover:bg-raised';
export const textButton = 'flex min-h-11 w-full items-center justify-center font-semibold text-accent';
export const inputStyle =
  'w-full min-h-12 rounded-xl border border-control bg-surface px-3.5 text-base text-text placeholder:text-muted aria-invalid:border-danger';

/** Titre de page. Après une navigation, il reçoit le focus pour annoncer la page. */
export function PageTitle({ children, back, size }: { children: string; back?: string | true; size?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const theme = useTheme();
  // Clé lue à l'arrivée seulement : une mise à jour de l'adresse ne doit pas voler le focus.
  const [arrivedByLink] = useState(useLocation().key !== 'default');
  useEffect(() => {
    if (arrivedByLink) ref.current?.focus({ preventScroll: true });
  }, [arrivedByLink]);
  return (
    <div className={`flex items-center gap-3 ${size ? '' : 'page-head'}`}>
      {!size && theme === 'salle' && <Beam />}
      {!size && <Skylight />}
      {!size && theme === 'videoclub' && <Sign />}
      {!size && theme === 'bibliotheque' && <><Lamp /><Cat /></>}
      <title>{`${children} · Kinora`}</title>
      {back && (
        <BackLink to={back} className="-ml-2.5 shrink-0 rounded-xl hover:bg-raised" />
      )}
      <h1 ref={ref} tabIndex={-1}
        className={`font-display font-bold leading-tight wrap-anywhere text-text ${size ?? (back ? 'text-2xl' : 'text-[1.75rem] lg:text-4xl')}`}>
        {children}
      </h1>
    </div>
  );
}

/** Vers une adresse fixe, ou vers la page précédente (`true`) s'il y en a une. */
export function BackLink({ to, className = '' }: { to: string | true; className?: string }) {
  const navigate = useNavigate();
  const hasHistory = useLocation().key !== 'default';
  return (
    <Link to={to === true ? '/' : to} aria-label="Retour" className={`grid size-11 place-items-center ${className}`}
      onClick={(e) => {
        if (to !== true || !hasHistory || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        navigate(-1);
      }}>
      <BackIcon size={20} />
    </Link>
  );
}

/** Message laissé par la page précédente ; il disparaît de l'historique une fois lu. */
export function Notice() {
  const location = useLocation();
  const navigate = useNavigate();
  const incoming = (location.state as { notice?: string } | null)?.notice;
  const [notice] = useState(incoming);
  useEffect(() => {
    if (incoming) navigate(location, { replace: true, state: null });
  }, [incoming, location, navigate]);
  if (!notice) return null;
  return <p role="status" className="rounded-xl border border-success bg-surface px-4 py-3">{notice}</p>;
}

export function ErrorMessage({ error, children }: { error: unknown; children?: ReactNode }) {
  const known = error instanceof ApiError ? error : null;
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-danger bg-surface p-4">
      <p className="whitespace-pre-line wrap-anywhere">{known?.message ?? 'Une erreur inattendue est survenue.'}</p>
      {known?.code === 'session' && (
        <button type="button" className={secondaryButton} onClick={() => window.location.assign(loginUrl())}>
          Se reconnecter
        </button>
      )}
      {children}
    </div>
  );
}

export const Loading = ({ children = 'Chargement…' }: { children?: string }) => (
  <p role="status" className="py-6 text-center text-muted">{children}</p>
);
