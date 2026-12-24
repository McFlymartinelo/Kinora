import { type ComponentType, useLayoutEffect, useRef } from 'react';
import { Link, Outlet, useLocation, useNavigationType } from 'react-router';
import { useWide } from '../hooks';
import { type Theme, useTheme } from '../theme';
import { Club, clubPassage } from './Club';
import { Desert, dunePassage } from './Dune';
import { GalaxySky, galaxyPassage } from './Galaxy';
import { ChartIcon, GridIcon, HeartIcon, LoanIcon, PlusIcon, SettingsIcon, ShelfIcon } from './icons';
import { Museum, museumPassage } from './Museum';
import { Library, libraryPassage } from './Library';
import { middlePassage, Realm } from './Middle';
import { Passage, type Scene } from './Passage';
import { Theater, theaterPassage } from './Theater';
import { Winter, winterPassage } from './Winter';

/** Onglet en bas du téléphone, en haut de l'écran sur ordinateur. */
function Tab({ to, label, Icon }: { to: string; label: string; Icon: ComponentType }) {
  const { pathname } = useLocation();
  const here = pathname === to;
  const inside = to === '/' ? pathname.startsWith('/films/') : pathname.startsWith(`${to}/`);
  return (
    <Link to={to} aria-current={here ? 'page' : inside ? 'true' : undefined}
      className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs lg:min-h-11 lg:flex-none lg:text-base lg:[&>svg]:hidden lg:rounded-xl lg:px-3.5 ${
        here || inside ? 'font-semibold text-accent lg:bg-text/10 lg:text-text' : 'font-medium text-muted hover:text-text'}`}>
      <Icon />
      {label}
    </Link>
  );
}

/** Pages secondaires, en haut à droite. */
function Corner({ to, label, Icon }: { to: string; label: string; Icon: ComponentType }) {
  const here = useLocation().pathname === to;
  return (
    <Link to={to} aria-label={label} title={label} aria-current={here ? 'page' : undefined}
      className={`grid size-11 place-items-center rounded-xl ${here ? 'text-accent lg:bg-text/10 lg:text-text' : 'text-text lg:text-muted lg:hover:text-text'}`}>
      <Icon />
    </Link>
  );
}

/** Revenir en arrière retrouve la position dans la grille ; une nouvelle page s'ouvre en haut. */
function useScrollMemory() {
  const { key } = useLocation();
  const type = useNavigationType();
  const positions = useRef(new Map<string, number>());
  // Avant l'affichage, et non après : la nouvelle page, plus courte, ramène le défilement à zéro,
  // et l'écoute de l'ancienne page noterait ce zéro à la place de sa vraie position.
  useLayoutEffect(() => {
    window.history.scrollRestoration = 'manual';
    if (type === 'PUSH') window.scrollTo(0, 0);
    if (type === 'POP') window.scrollTo(0, positions.current.get(key) ?? 0);
    const save = () => positions.current.set(key, window.scrollY);
    save();
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [key, type]);
}

/** Mouvement des thèmes : leur décor, et leur passage d'une page à l'autre. */
const MOTION: Record<Theme, { Decor: ComponentType; scene: Scene }> = {
  salle: { Decor: Theater, scene: theaterPassage },
  videoclub: { Decor: Club, scene: clubPassage },
  galerie: { Decor: Museum, scene: museumPassage },
  bibliotheque: { Decor: Library, scene: libraryPassage },
  galaxie: { Decor: GalaxySky, scene: galaxyPassage },
  dune: { Decor: Desert, scene: dunePassage },
  terre: { Decor: Realm, scene: middlePassage },
  noel: { Decor: Winter, scene: winterPassage },
};
const ROOTS = ['/', '/etageres', '/etageres/3d', '/envies', '/prets', '/statistiques', '/reglages'];

export function Layout() {
  useScrollMemory();
  const { pathname } = useLocation();
  const type = useNavigationType();
  const wide = useWide();
  const theme = useTheme();
  const page = useRef<HTMLElement>(null);
  // Sur téléphone, un formulaire occupe tout l'écran ; la caméra le fait partout.
  const focused = /^\/(ajouter|scanner|exemplaires|envies\/|films\/[^/]+\/)/.test(pathname);
  const scanning = pathname === '/scanner';
  // La caméra garde l'écran pour elle.
  const motion = scanning ? undefined : MOTION[theme];
  const root = ROOTS.includes(pathname);
  return (
    <>
      {motion && <motion.Decor />}
      {!scanning && (
        <header className="app-nav lg:sticky lg:top-0 lg:z-10 lg:flex lg:h-18 lg:items-center lg:gap-4 lg:bg-(--nav-bg) lg:px-10 lg:galerie:border-b lg:galerie:border-line">
          <span aria-hidden="true" className="mr-3 hidden font-display text-2xl font-bold lg:block">Kinora</span>
          <nav aria-label="Navigation principale"
            className={`max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-10 max-lg:border-t max-lg:border-line max-lg:bg-(--nav-bg) max-lg:pb-[env(safe-area-inset-bottom)] lg:flex-1 ${focused ? 'max-lg:hidden' : ''}`}>
            <div className="mx-auto flex h-18 max-w-lg items-center px-1 lg:h-auto lg:max-w-none lg:gap-1 lg:px-0">
              <Tab to="/" label="Collection" Icon={GridIcon} />
              <Tab to="/etageres" label="Étagères" Icon={ShelfIcon} />
              {/* Le téléphone ouvre la caméra ; un ordinateur, la recherche par titre. */}
              <Link to={wide ? '/ajouter' : '/scanner'} aria-label="Ajouter un film"
                className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold lg:order-last lg:ml-auto lg:min-h-11 lg:flex-none lg:flex-row lg:gap-2 lg:rounded-xl lg:bg-accent lg:px-5 lg:text-base lg:text-on-accent">
                <span className="grid h-7 w-12 place-items-center rounded-full bg-accent text-on-accent max-lg:videoclub:-mt-8 max-lg:videoclub:size-13 max-lg:videoclub:border-4 max-lg:videoclub:border-(--nav-bg) lg:size-auto"><PlusIcon /></span>
                <span>Ajouter<span className="max-lg:hidden"> un film</span></span>
              </Link>
              <Tab to="/envies" label="Envies" Icon={HeartIcon} />
              <Tab to="/prets" label="Prêts" Icon={LoanIcon} />
            </div>
          </nav>
          <nav aria-label="Autres pages"
            className={`max-lg:absolute max-lg:top-[calc(1rem+env(safe-area-inset-top))] max-lg:right-3 max-lg:z-1 flex ${root ? '' : 'max-lg:hidden'}`}>
            <Corner to="/statistiques" label="Statistiques" Icon={ChartIcon} />
            <Corner to="/reglages" label="Réglages" Icon={SettingsIcon} />
          </nav>
        </header>
      )}
      <div className="relative isolate overflow-x-clip">
        <Passage scene={motion?.scene} path={pathname} type={type} page={page}>
        <main ref={page} className={`mx-auto max-w-7xl px-5 pt-[calc(1.25rem+env(safe-area-inset-top))] lg:px-10 lg:pt-10 lg:pb-12 ${
          root ? 'max-lg:[&_h1]:pr-22' : ''} ${
          focused ? 'pb-[calc(2rem+env(safe-area-inset-bottom))]' : 'pb-[calc(7rem+env(safe-area-inset-bottom))]'}`}>
          <Outlet />
        </main>
        </Passage>
      </div>
    </>
  );
}
