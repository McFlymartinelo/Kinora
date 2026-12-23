import { Link } from 'react-router';

const VIEWS = [['/etageres', 'À plat'], ['/etageres/3d', '3D']] as const;

/** `shelfId` garde la même étagère en passant de la 2D à la 3D. */
export function ViewToggle({ current, shelfId }: { current: (typeof VIEWS)[number][0]; shelfId?: number }) {
  return (
    <nav aria-label="Affichage" className="flex shrink-0 rounded-xl bg-surface p-1">
      {VIEWS.map(([to, label]) => (
        <Link key={to} to={shelfId ? `${to}?etagere=${shelfId}` : to}
          aria-current={to === current ? 'page' : undefined}
          className="flex min-h-11 flex-1 items-center justify-center rounded-lg px-5 text-sm font-medium whitespace-nowrap text-muted aria-[current=page]:bg-raised aria-[current=page]:font-semibold aria-[current=page]:text-text">
          {label}
        </Link>
      ))}
    </nav>
  );
}
