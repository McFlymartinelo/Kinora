/**
 * Réponses simulées, au format documenté par TMDB. Films et personnes fictifs.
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

export class FakeTmdb {
  calls: string[] = [];
  headers: Headers[] = [];
  /** Si défini, remplace toutes les réponses. */
  override: (() => Response) | null = null;

  fetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    this.calls.push(url.host + url.pathname);
    this.headers.push(new Headers(init?.headers));
    if (this.override) return this.override();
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
