import type { Copy } from '@kinora/shared';
import { Link } from 'react-router';
import { FORMAT_LABELS } from '../labels';
import { Poster } from './Poster';

export const FORMAT_COLORS = {
  bluray: 'bg-bluray text-bluray-on',
  uhd4k: 'bg-uhd4k text-uhd4k-on',
  dvd: 'bg-dvd text-dvd-on',
} as const;

/** Un film se présente comme son boîtier : le bandeau du format coiffe la jaquette. */
export function CopyTile({ copy }: { copy: Copy }) {
  const film = copy.films[0];
  // Le titre vient de l'affiche ; ceci complète le nom lu par les lecteurs d'écran.
  const details = [
    film?.year, FORMAT_LABELS[copy.format], copy.isSteelbook && 'Steelbook', copy.loan && `prêté à ${copy.loan.borrower}`,
    copy.films.length > 1 && `coffret de ${copy.films.length} films`,
  ].filter(Boolean).join(', ');
  return (
    <li>
      <Link to={`/films/${film?.id}`} className="group block rounded-lg">
        <span className="block overflow-hidden rounded-lg inset-ring inset-ring-white/10 transition-transform duration-150 group-hover:-translate-y-1 motion-reduce:transition-none">
          <span aria-hidden="true" className="flex h-5 text-[11px] leading-5 font-semibold whitespace-nowrap">
            <span className={`flex-1 px-1 sm:px-1.5 ${FORMAT_COLORS[copy.format]}`}>{FORMAT_LABELS[copy.format]}</span>
            {copy.isSteelbook && <span className="bg-steelbook px-1 sm:px-1.5 text-steelbook-on">Steelbook</span>}
          </span>
          <Poster title={copy.displayTitle} path={film?.posterPath ?? null} size="w342"
            className={`w-full rounded-none! ${copy.loan ? 'grayscale' : ''}`} />
        </span>
        <span className="sr-only">{details}</span>
        <span aria-hidden="true" className="mt-2 block text-sm leading-snug">
          <span className="line-clamp-2 font-semibold wrap-anywhere">{copy.displayTitle}</span>
          <span className="block truncate text-muted">
            {copy.loan ? <span className="text-accent">Chez {copy.loan.borrower}</span>
              : copy.films.length > 1 ? `Coffret, ${copy.films.length} films` : film?.year}
          </span>
        </span>
      </Link>
    </li>
  );
}
