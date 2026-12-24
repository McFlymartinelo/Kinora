import type { Copy } from '@kinora/shared';
import { Link } from 'react-router';
import { FORMAT_LABELS } from '../labels';
import { useTheme } from '../theme';
import { useEffects } from '../effects';
import { Dressing, REVEAL } from './Cover';
import { Poster } from './Poster';

export const FORMAT_COLORS = {
  bluray: 'bg-bluray text-bluray-on',
  uhd4k: 'bg-uhd4k text-uhd4k-on',
  dvd: 'bg-dvd text-dvd-on',
} as const;
const SHORT = { bluray: 'BD', uhd4k: '4K', dvd: 'DVD' } as const;

/** Pastille ronde du thème Vidéoclub. */
export const Sticker = ({ format, className }: { format: Copy['format']; className: string }) => (
  <span aria-hidden="true"
    className={`absolute grid rotate-8 place-items-center rounded-full border-3 border-bg font-display leading-none ${FORMAT_COLORS[format]} ${className}`}>
    {SHORT[format]}
  </span>
);

export function CopyTile({ copy }: { copy: Copy }) {
  const theme = useTheme();
  const isOn = useEffects();
  const sinking = theme === 'dune' && isOn('sable');
  // Ces thèmes ont leur propre façon de montrer un film prêté.
  const staged = theme === 'galaxie' || sinking || (theme === 'terre' && isOn('filet')) || (theme === 'noel' && isOn('papier')) || (theme === 'videoclub' && isOn('tampon'))
    || (theme === 'bibliotheque' && isOn('rayon')) || (theme === 'salle' && isOn('affiche')) || (theme === 'galerie' && isOn('accrochage'));
  const film = copy.films[0];
  // Le titre vient de l'affiche ; ceci complète le nom lu par les lecteurs d'écran.
  const details = [
    film?.year, FORMAT_LABELS[copy.format], copy.isSteelbook && 'Steelbook', copy.loan && `prêté à ${copy.loan.borrower}`,
    copy.films.length > 1 && `coffret de ${copy.films.length} films`,
  ].filter(Boolean).join(', ');
  const format = FORMAT_LABELS[copy.format] + (copy.isSteelbook ? ' Steelbook' : '');
  // Sans pastille sur l'affiche, le format s'écrit sous le titre.
  const plain = theme === 'galerie' || theme === 'galaxie';
  const about = copy.films.length > 1 ? `Coffret, ${copy.films.length} films` : plain ? format : film?.year;
  // Au-dessus du sable de Dune, à l'intérieur du filet de Terre du Milieu.
  const corner = theme === 'dune' ? `right-1.5 ${copy.loan ? (sinking ? 'bottom-[30%]' : 'bottom-1/2') : 'bottom-[18%]'}` : theme === 'terre' ? 'right-2.5 bottom-2.5' : 'right-1.5 bottom-1.5';
  return (
    <li className="min-w-0">
      <Link to={`/films/${film?.id}`} className="group block rounded-lg">
        <span ref={REVEAL[theme]} data-format={copy.format} data-loan={copy.loan ? '' : undefined}
          className="cover relative block transition-transform duration-150 group-hover:-translate-y-1 motion-reduce:transition-none">
          <Poster title={copy.displayTitle} path={film?.posterPath ?? null} size="w342"
            className={`w-full galerie:shadow-md bibliotheque:shadow-lg bibliotheque:shadow-black/50 ${copy.loan && !staged ? 'grayscale' : ''}`} />
          <Dressing theme={theme} loan={copy.loan} />
          {theme === 'videoclub' && <Sticker format={copy.format} className="-right-1.5 -bottom-2 size-9 text-xs sm:size-11 sm:text-sm" />}
          {!plain && theme !== 'videoclub' && (
            <span aria-hidden="true" className={`tag absolute ${corner} z-1 rounded-sm px-1.5 text-[11px] leading-5 font-semibold ${FORMAT_COLORS[copy.format]}`}>
              {SHORT[copy.format]}
            </span>
          )}
          {theme === 'bibliotheque' && copy.loan && !staged && (
            <span aria-hidden="true" className="absolute inset-x-0 top-3 truncate bg-surface px-1.5 text-center text-xs leading-6 font-semibold text-accent">
              Chez {copy.loan.borrower}
            </span>
          )}
        </span>
        <span className="sr-only">{details}</span>
        {theme === 'bibliotheque' ? (
          <span aria-hidden="true" className="flex h-7 items-center justify-center">
            <span className="max-w-full truncate rounded-xs brass px-1.5 text-[11px] leading-5 font-semibold">{copy.displayTitle}</span>
          </span>
        ) : (
          <span aria-hidden="true" className="mt-2.5 block text-sm leading-snug">
            <span className="line-clamp-2 font-semibold wrap-anywhere">{copy.displayTitle}</span>
            <span className="block truncate text-muted">
              {copy.loan ? <span className="font-semibold text-accent">Chez {copy.loan.borrower}</span> : about}
            </span>
          </span>
        )}
      </Link>
    </li>
  );
}
