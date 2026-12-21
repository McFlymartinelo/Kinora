import type { ComponentType } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { GridIcon, PlusIcon, SettingsIcon } from './icons';

function Tab({ to, label, Icon }: { to: string; label: string; Icon: ComponentType }) {
  return (
    <NavLink to={to} end
      className="flex min-h-14 w-20 flex-col items-center justify-center gap-1 text-xs font-medium text-muted aria-[current=page]:font-semibold aria-[current=page]:text-accent">
      <Icon />
      {label}
    </NavLink>
  );
}

export function Layout() {
  // Pendant un ajout, l'écran est consacré au formulaire, comme dans la maquette.
  const adding = useLocation().pathname.startsWith('/ajouter');
  return (
    <>
      <main className="mx-auto max-w-5xl px-5 pt-[calc(1.75rem+env(safe-area-inset-top))] pb-[calc(8rem+env(safe-area-inset-bottom))]">
        <Outlet />
      </main>
      {!adding && <nav aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex h-20 max-w-md items-center justify-around px-3">
          <Tab to="/" label="Collection" Icon={GridIcon} />
          <NavLink to="/ajouter" aria-label="Ajouter un film"
            className="-mt-8 grid size-15 place-items-center rounded-full border-4 border-bg bg-accent text-on-accent">
            <PlusIcon size={28} />
          </NavLink>
          <Tab to="/reglages" label="Réglages" Icon={SettingsIcon} />
        </div>
      </nav>}
    </>
  );
}
