import type { Copy } from '@kinora/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { FORMAT_LABELS } from '../labels';
import { Crowd } from './Audience';
import { CopyTile } from './CopyTile';
import { LoanForm } from './LoanPanel';
import { tint } from './Poster';
import { ErrorMessage, Loading, primaryButton, secondaryButton } from './ui';

const RAIL = '14';
const useRail = (query: Record<string, string>, enabled = true) => {
  const full = { sort: 'added', order: 'desc', limit: RAIL, ...query };
  return useQuery({ queryKey: ['copies', 'rail', full], queryFn: () => api.copies(full), enabled });
};

/** Accueil de la Salle obscure : le dernier film ajouté en grand, puis des rangées à faire défiler. */
export function Showcase({ genres }: { genres: { id: number; name: string; count: number }[] }) {
  const recent = useRail({});
  // Une rangée de moins de trois films n'apprend rien : elle ne s'affiche pas.
  const top = genres.filter((g) => g.count >= 3).sort((a, b) => b.count - a.count).slice(0, 3);
  if (recent.isPending) return <Loading />;
  if (recent.isError)
    return (
      <ErrorMessage error={recent.error}>
        <button type="button" className={secondaryButton} onClick={() => recent.refetch()}>Réessayer</button>
      </ErrorMessage>
    );
  const [first, ...others] = recent.data.items;
  if (!first) return null;
  return (
    <div className="flex flex-col gap-9">
      <div>
        <Hero copy={first} />
        <Crowd />
      </div>
      {others.length > 0 && <Rail title="Ajouts récents" copies={others} />}
      <QueryRail title="En 4K UHD" query={{ format: 'uhd4k' }} to="/?filtre=4k" />
      {top.map((g) => <QueryRail key={g.id} title={g.name} query={{ genre: String(g.id) }} to={`/?genre=${g.id}`} />)}
      <Link to="/?vue=tout" className={`${secondaryButton} mx-auto max-w-sm`}>Voir tous mes films</Link>
    </div>
  );
}

function Hero({ copy }: { copy: Copy }) {
  const [lending, setLending] = useState(false);
  const film = copy.films[0]!;
  const { data } = useQuery({ queryKey: ['film', String(film.id)], queryFn: () => api.film(String(film.id)) });
  const image = data?.backdropPath ?? film.posterPath;
  return (
    <section aria-label="Dernier ajout" className="flex min-h-[46svh] flex-col justify-end gap-4 max-sm:items-center max-sm:text-center lg:min-h-[52svh]">
      {/* L'image monte derrière la recherche, jusqu'en haut de la page. */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[calc(46svh+15rem)] overflow-hidden lg:h-[calc(52svh+15rem)]"
        style={{ backgroundColor: tint(copy.displayTitle) }}>
        {image && <img src={`/api/images/${data?.backdropPath ? 'w1280' : 'w780'}${image}`} alt="" className="size-full object-cover object-top" />}
        <div className="absolute inset-0 bg-linear-to-b from-black/75 via-black/25 to-black" />
        <div className="absolute inset-0 hidden bg-linear-to-r from-black/80 to-transparent to-60% lg:block" />
      </div>
      <div>
        <h2 className="font-display text-4xl leading-none font-bold wrap-anywhere lg:text-6xl">{copy.displayTitle}</h2>
        <p className="mt-3">Dernier ajout, en {FORMAT_LABELS[copy.format]}</p>
      </div>
      <div className="flex w-full max-w-xs gap-3">
        <Link to={`/films/${film.id}`} className={primaryButton}>Voir la fiche</Link>
        {!copy.loan && (
          <button type="button" className="min-h-13 shrink-0 rounded-xl bg-raised px-6 font-semibold hover:brightness-125" onClick={() => setLending(true)}>Prêter</button>
        )}
      </div>
      {lending && <LoanForm copyId={copy.id} title={copy.displayTitle} onClose={() => setLending(false)} />}
    </section>
  );
}

function QueryRail({ title, query, to }: { title: string; query: Record<string, string>; to: string }) {
  const { data } = useRail(query);
  if (!data || data.items.length < 3) return null;
  return <Rail title={title} copies={data.items} to={data.total > data.items.length ? to : undefined} />;
}

function Rail({ title, copies, to }: { title: string; copies: Copy[]; to?: string }) {
  return (
    <section aria-label={title}>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        {to && <Link to={to} aria-label={`Tout voir : ${title}`} className="font-medium text-muted hover:text-text">Tout voir</Link>}
      </div>
      <ul className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pt-1 pb-2 [scrollbar-width:none] *:w-[29%] *:max-w-44 *:shrink-0 *:snap-start sm:*:w-40 lg:-mx-10 lg:scroll-px-10 lg:gap-4 lg:px-10 lg:[scrollbar-width:thin]">
        {copies.map((copy) => <CopyTile key={copy.id} copy={copy} />)}
      </ul>
    </section>
  );
}
