import { type ComponentType, useEffect, useLayoutEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router';
import { ChartIcon, GridIcon, HeartIcon, ScanIcon, SettingsIcon } from './icons';

function Tab({ to, also, label, Icon }: { to: string; also?: string; label: string; Icon: ComponentType }) {
  const { pathname } = useLocation();
  const inside = also !== undefined && pathname.startsWith(also);
  return (
    <Link to={to} aria-current={pathname === to ? 'page' : inside ? 'true' : undefined}
      className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs ${
        pathname === to || inside ? 'font-semibold text-accent' : 'font-medium text-muted'}`}>
      <Icon />
      {label}
    </Link>
  );
}

/** Revenir en arrière retrouve la position dans la grille ; une nouvelle page s'ouvre en haut. */
function useScrollMemory() {
  const { key } = useLocation();
  const type = useNavigationType();
  const positions = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    if (type === 'PUSH') window.scrollTo(0, 0);
    if (type === 'POP') window.scrollTo(0, positions.current.get(key) ?? 0);
  }, [key, type]);
  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    const save = () => positions.current.set(key, window.scrollY);
    save();
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [key]);
}

export function Layout() {
  useScrollMemory();
  // Un formulaire occupe tout l'écran, comme dans la maquette.
  const focused = /^\/(ajouter|scanner|exemplaires|envies\/|films\/[^/]+\/)/.test(useLocation().pathname);
  return (
    <>
      <main className={`mx-auto max-w-5xl px-5 pt-[calc(1.75rem+env(safe-area-inset-top))] ${
        focused ? 'pb-[calc(2rem+env(safe-area-inset-bottom))]' : 'pb-[calc(8rem+env(safe-area-inset-bottom))]'}`}>
        <Outlet />
      </main>
      {!focused && (
        <nav aria-label="Navigation principale"
          className="fixed inset-x-0 bottom-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex h-20 max-w-md items-center justify-around px-1">
            <Tab to="/" also="/etageres" label="Collection" Icon={GridIcon} />
            <Tab to="/envies" label="Envies" Icon={HeartIcon} />
            <NavLink to="/scanner" aria-label="Ajouter un film"
              className="-mt-8 mx-1 grid shrink-0 size-15 place-items-center rounded-full border-4 border-bg bg-accent text-on-accent">
              <ScanIcon size={28} />
            </NavLink>
            <Tab to="/statistiques" also="/prets" label="Stats" Icon={ChartIcon} />
            <Tab to="/reglages" label="Réglages" Icon={SettingsIcon} />
          </div>
        </nav>
      )}
    </>
  );
}
