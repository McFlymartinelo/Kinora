import type { Copy } from '@kinora/shared';
import { Link } from 'react-router';
import { FORMAT_LABELS, FORMAT_SHORT } from '../labels';
import { Poster } from './Poster';

const BADGES = {
  bluray: 'bg-bluray text-bluray-on',
  uhd4k: 'bg-uhd4k text-uhd4k-on',
  dvd: 'bg-dvd text-dvd-on',
} as const;
const badge = 'rounded px-1.5 py-0.5 text-xs font-semibold';

export function CopyTile({ copy }: { copy: Copy }) {
  const film = copy.films[0];
  // Le titre vient de l'affiche ; ceci complète le nom lu par les lecteurs d'écran.
  const details = [
    film?.year, FORMAT_LABELS[copy.format], copy.isSteelbook && 'Steelbook', copy.loan && `prêté à ${copy.loan.borrower}`,
    copy.films.length > 1 && `coffret de ${copy.films.length} films`,
  ].filter(Boolean).join(', ');
  return (
    <li>
      <Link to={`/films/${film?.id}`} className="relative block rounded-lg">
        <Poster title={copy.displayTitle} year={film?.year} path={film?.posterPath ?? null} size="w342" className="w-full" />
        <span className="sr-only">{details}</span>
        <span aria-hidden="true" className="absolute top-2 right-2 flex flex-col items-end gap-1">
          <span className={`${badge} ${BADGES[copy.format]}`}>{FORMAT_SHORT[copy.format]}</span>
          {copy.isSteelbook && <span className={`${badge} bg-steelbook text-steelbook-on`}>Steel</span>}
          {copy.loan && <span className={`${badge} bg-accent text-on-accent`}>Prêté</span>}
          {copy.films.length > 1 && <span className={`${badge} bg-bg text-text`}>{copy.films.length} films</span>}
        </span>
      </Link>
    </li>
  );
}
