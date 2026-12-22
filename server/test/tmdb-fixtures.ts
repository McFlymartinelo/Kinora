/**
 * Réponses simulées, aux formats documentés par TMDB, UPCitemdb et la BnF. Films et personnes fictifs.
 */
const movies: Record<number, object> = {
  101: movie(101, 'Le Phare éteint', '1998-03-04', { vote_average: 7.8, vote_count: 120 }),
  102: movie(102, 'Le Phare éteint 2', '2002-10-11', {
    overview: '',
    vote_count: 0,
    vote_average: 0,
    translations: {
      translations: [
        { iso_639_1: 'de', data: { overview: 'Zusammenfassung' } },
        { iso_639_1: 'en', data: { overview: 'English overview' } },
      ],
    },
  }),
  103: movie(103, 'Cœur de verre', '2010-01-01', {
    genres: [{ id: 18, name: 'Drame' }],
    credits: { cast: [], crew: [{ id: 9, name: 'Autre Personne', profile_path: null, job: 'Director' }] },
  }),
};

function movie(id: number, title: string, release_date: string, extra: object = {}) {
  return {
    id,
    title,
    original_title: title,
    release_date,
    overview: `Synopsis de ${title}`,
    runtime: 110,
    vote_average: 6.5,
    vote_count: 10,
    poster_path: `/affiche${id}.jpg`,
    backdrop_path: null,
    genres: [{ id: 53, name: 'Thriller' }],
    credits: {
      cast: [
        { id: 2, name: 'Second Rôle', character: 'Le gardien', order: 1, profile_path: null },
        { id: 1, name: 'Premier Rôle', character: 'Alma', order: 0, profile_path: '/p1.jpg' },
      ],
      crew: [
        { id: 5, name: 'Zoé Réal', profile_path: null, job: 'Director' },
        { id: 5, name: 'Zoé Réal', profile_path: null, job: 'Writer' },
      ],
    },
    videos: {
      results: [
        { key: 'teaserFR01', site: 'YouTube', type: 'Teaser', official: true, iso_639_1: 'fr' },
        { key: 'trailerEN1', site: 'YouTube', type: 'Trailer', official: true, iso_639_1: 'en' },
        { key: 'trailerFR1', site: 'YouTube', type: 'Trailer', official: false, iso_639_1: 'fr' },
      ],
    },
    release_dates: {
      results: [
        { iso_3166_1: 'US', release_dates: [{ certification: 'R' }] },
        { iso_3166_1: 'FR', release_dates: [{ certification: '' }, { certification: '12' }] },
      ],
    },
    ...extra,
  };
}

/** Produits fictifs. */
export const PRODUCTS: Record<string, string> = {
  '3333297313544': 'Cœur de verre (2010) [4K Ultra HD + Blu-ray] - Boîtier SteelBook',
  '036000291452': 'Le Phare éteint - Edition Collector [Blu-ray]',
  '4006381333931': 'Un Titre Absent de TMDB [DVD]',
};

/** Notice UNIMARC réduite aux champs lus. `title` : sous-champs de la zone 200. */
export interface BnfRecord {
  title: [code: string, value: string][];
  support: string;
  note?: string;
}

export function bnfResponse(ean: string, record?: BnfRecord): string {
  const field = (tag: string, subfields: [string, string][]) =>
    `<mxc:datafield tag="${tag}" ind1=" " ind2=" ">\n${subfields
      .map(([code, value]) => `<mxc:subfield code="${code}">${value.replace(/&/g, '&amp;')}</mxc:subfield>\n`)
      .join('')}</mxc:datafield>\n`;
  const data = record && [
    field('073', [['a', ean]]), field('200', record.title), field('215', [['a', record.support]]),
    record.note ? field('300', [['a', record.note]]) : '',
  ].join('');
  return `<?xml version="1.0" encoding="UTF-8"?><srw:searchRetrieveResponse>
<srw:numberOfRecords>${data ? 1 : 0}</srw:numberOfRecords>
<srw:records>${data ? `<srw:record><srw:recordData><mxc:record>${data}</mxc:record></srw:recordData></srw:record>` : ''}</srw:records>
</srw:searchRetrieveResponse>`;
}

export class FakeTmdb {
  /** Notices de la BnF, par code-barres. */
  bnf: Record<string, BnfRecord> = {};
  calls: string[] = [];
  headers: Headers[] = [];
  /** Si défini, remplace toutes les réponses. */
  override: (() => Response) | null = null;

  fetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    this.calls.push(url.host + url.pathname);
    this.headers.push(new Headers(init?.headers));
    if (this.override) return this.override();
    if (url.host === 'api.upcitemdb.com') {
      const title = PRODUCTS[url.searchParams.get('upc')!];
      return Response.json({ code: 'OK', total: title ? 1 : 0, offset: 0, items: title ? [{ title }] : [] });
    }
    if (url.host === 'catalogue.bnf.fr') {
      const ean = /\d{8,13}/.exec(url.searchParams.get('query')!)![0];
      return new Response(bnfResponse(ean, this.bnf[ean]), { headers: { 'content-type': 'text/xml' } });
    }
    if (url.host === 'image.tmdb.org') {
      return url.pathname.includes('absente')
        ? new Response('', { status: 404 })
        : new Response('octets', { headers: { 'content-type': 'image/jpeg' } });
    }
    if (url.pathname === '/3/search/movie') {
      const q = url.searchParams.get('query')!.toLowerCase();
      const all = Object.values(movies) as { title: string }[];
      return Response.json({ page: 1, results: all.filter((m) => m.title.toLowerCase().includes(q)) });
    }
    const found = movies[Number(url.pathname.split('/').pop())];
    return found
      ? Response.json(found)
      : Response.json({ success: false, status_code: 34 }, { status: 404 });
  };
}
