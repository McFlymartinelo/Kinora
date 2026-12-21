import { Link } from 'react-router';

const VIEWS = [['/', 'Grille'], ['/etageres', 'Étagères'], ['/etageres/3d', '3D']] as const;

/** `shelfId` garde la même étagère en passant de la 2D à la 3D. */
export function ViewToggle({ current, shelfId }: { current: (typeof VIEWS)[number][0]; shelfId?: number }) {
  return (
    <nav aria-label="Affichage" className="flex overflow-hidden rounded-xl border border-control bg-surface">
      {VIEWS.map(([to, label]) => (
        <Link key={to} to={shelfId && to !== '/' ? `${to}?etagere=${shelfId}` : to}
          aria-current={to === current ? 'page' : undefined}
          className="flex min-h-11 flex-1 items-center justify-center text-sm font-medium -outline-offset-2 aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-on-accent">
          {label}
        </Link>
      ))}
    </nav>
  );
}
