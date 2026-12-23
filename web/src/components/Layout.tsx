import { type ComponentType, useEffect, useLayoutEffect, useRef } from 'react';
import { Link, Outlet, useLocation, useNavigationType } from 'react-router';
import { useWide } from '../hooks';
import { ChartIcon, GridIcon, HeartIcon, LoanIcon, PlusIcon, SettingsIcon, ShelfIcon } from './icons';

/** Onglet en bas du téléphone, ligne du menu latéral sur ordinateur. */
function Tab({ to, label, Icon }: { to: string; label: string; Icon: ComponentType }) {
  const { pathname } = useLocation();
  const here = pathname === to;
  const inside = to === '/' ? pathname.startsWith('/films/') : pathname.startsWith(`${to}/`);
  return (
    <Link to={to} aria-current={here ? 'page' : inside ? 'true' : undefined}
      className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs lg:min-h-11 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-base ${
        here || inside ? 'font-semibold text-accent lg:bg-raised lg:text-text' : 'font-medium text-muted hover:text-text'}`}>
      <Icon />
      {label}
    </Link>
  );
}

/** Pages secondaires : en haut à droite sur téléphone, au bas du menu sur ordinateur. */
function Corner({ to, label, Icon }: { to: string; label: string; Icon: ComponentType }) {
  const here = useLocation().pathname === to;
  return (
    <Link to={to} aria-current={here ? 'page' : undefined}
      className={`flex min-h-11 items-center justify-center rounded-xl max-lg:size-11 lg:justify-start lg:gap-3 lg:px-3 ${
        here ? 'text-accent lg:bg-raised lg:font-semibold lg:text-text' : 'font-medium text-muted hover:text-text'}`}>
      <Icon />
      <span className="max-lg:sr-only">{label}</span>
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

const ROOTS = ['/', '/etageres', '/etageres/3d', '/envies', '/prets', '/statistiques', '/reglages'];

export function Layout() {
  useScrollMemory();
  const { pathname } = useLocation();
  const wide = useWide();
  // Sur téléphone, un formulaire occupe tout l'écran ; la caméra le fait partout.
  const focused = /^\/(ajouter|scanner|exemplaires|envies\/|films\/[^/]+\/)/.test(pathname);
  const scanning = pathname === '/scanner';
  const root = ROOTS.includes(pathname);
  return (
    <>
      {!scanning && (
        <div className="lg:fixed lg:inset-y-0 lg:left-0 lg:z-10 lg:flex lg:w-60 lg:flex-col lg:overflow-y-auto lg:bg-surface lg:p-4">
          <img src="/icons/kinora-logo.svg" alt="" width="222" height="52" className="mt-2 mb-7 ml-3 hidden h-8 w-auto self-start lg:block" />
          <nav aria-label="Navigation principale"
            className={`max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-10 max-lg:border-t max-lg:border-line max-lg:bg-surface max-lg:pb-[env(safe-area-inset-bottom)] ${focused ? 'max-lg:hidden' : ''}`}>
            <div className="mx-auto flex h-18 max-w-lg items-center px-1 lg:h-auto lg:flex-col lg:items-stretch lg:gap-1 lg:px-0">
              <Tab to="/" label="Collection" Icon={GridIcon} />
              <Tab to="/etageres" label="Étagères" Icon={ShelfIcon} />
              {/* Le téléphone ouvre la caméra ; un ordinateur, la recherche par titre. */}
              <Link to={wide ? '/ajouter' : '/scanner'} aria-label="Ajouter un film"
                className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold lg:order-first lg:mb-4 lg:min-h-12 lg:flex-none lg:flex-row lg:gap-2 lg:rounded-xl lg:bg-accent lg:text-base lg:text-on-accent">
                <span className="grid h-7 w-12 place-items-center rounded-full bg-accent text-on-accent lg:size-auto"><PlusIcon /></span>
                <span>Ajouter<span className="max-lg:hidden"> un film</span></span>
              </Link>
              <Tab to="/envies" label="Envies" Icon={HeartIcon} />
              <Tab to="/prets" label="Prêts" Icon={LoanIcon} />
            </div>
          </nav>
          <nav aria-label="Autres pages"
            className={`max-lg:absolute max-lg:top-[calc(1rem+env(safe-area-inset-top))] max-lg:right-3 max-lg:flex lg:mt-auto lg:flex lg:flex-col lg:gap-1 lg:pt-6 ${root ? '' : 'max-lg:hidden'}`}>
            <Corner to="/statistiques" label="Statistiques" Icon={ChartIcon} />
            <Corner to="/reglages" label="Réglages" Icon={SettingsIcon} />
          </nav>
        </div>
      )}
      <div className={scanning ? '' : 'lg:pl-60'}>
        <main className={`mx-auto max-w-7xl px-5 pt-[calc(1.25rem+env(safe-area-inset-top))] lg:px-10 lg:pt-10 lg:pb-12 ${
          root ? 'max-lg:[&_h1]:pr-22' : ''} ${
          focused ? 'pb-[calc(2rem+env(safe-area-inset-bottom))]' : 'pb-[calc(7rem+env(safe-area-inset-bottom))]'}`}>
          <Outlet />
        </main>
      </div>
    </>
  );
}
