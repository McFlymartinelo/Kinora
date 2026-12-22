import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Copy, CopyList, FilmDetail } from '@kinora/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase, type Db } from '../src/db/index.js';
import { createServices, type Services } from '../src/services/index.js';
import { FakeTmdb } from './tmdb-fixtures.js';

let db: Db;
let dir: string;
let tmdb: FakeTmdb;
let services: Services;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinora-'));
  db = openDatabase(':memory:', path.resolve(import.meta.dirname, '../migrations'));
  tmdb = new FakeTmdb();
  start('jeton-test');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
function start(token: string) {
  services = createServices(db, { DATA_DIR: dir, TMDB_TOKEN: token }, tmdb.fetch);
  app = createApp({ db, services, webDir: dir, auth: null });
}

const count = (table: string) => db.prepare(`SELECT count(*) FROM ${table}`).pluck().get();
const age = (days: number) =>
  db.exec(`UPDATE api_cache SET fetched_at = fetched_at - ${days * 86400}, expires_at = expires_at - ${days * 86400}`);
async function add(body: object): Promise<Copy> {
  const res = await request(app).post('/api/copies').send(body);
  expect(res.body.error).toBeUndefined();
  expect(res.status).toBe(201);
  return res.body;
}
const film = async (id: number): Promise<FilmDetail> =>
  (await request(app).get(`/api/films/${id}`).expect(200)).body;
const titles = async (query: string) => {
  const res = await request(app).get(`/api/copies?${query}`).expect(200);
  return (res.body as CopyList).items.map((c) => c.displayTitle);
};

describe('TMDB', () => {
  it('cherche avec le jeton, met en cache et signale les films déjà connus', async () => {
    const copy = await add({ films: [{ tmdbId: 101 }], format: 'bluray' });
    tmdb.calls = [];
    const search = () => request(app).get('/api/tmdb/search').query({ q: 'phare' }).expect(200);
    const { results } = (await search()).body;
    await search();
    expect(tmdb.calls).toEqual(['api.themoviedb.org/3/search/movie']);
    expect(tmdb.headers.at(-1)!.get('authorization')).toBe('Bearer jeton-test');
    expect(results).toMatchObject([
      { tmdbId: 101, year: 1998, filmId: copy.films[0]!.id },
      { tmdbId: 102, year: 2002, filmId: null },
    ]);
  });

  it('normalise une fiche : bande-annonce française, casting trié, synopsis de repli', async () => {
    const first = (await request(app).get('/api/tmdb/movies/101').expect(200)).body;
    expect(first.trailerYoutubeKey).toBe('trailerFR1');
    expect(first.cast.map((c: { name: string }) => c.name)).toEqual(['Premier Rôle', 'Second Rôle']);
    expect(first.directors).toHaveLength(1);
    expect(first.rating).toBe(7.8);
    const second = (await request(app).get('/api/tmdb/movies/102').expect(200)).body;
    expect(second).toMatchObject({ overview: 'English overview', rating: null });
  });

  it('regroupe les appels simultanés', async () => {
    await Promise.all([services.tmdb.film(101), services.tmdb.film(101)]);
    expect(tmdb.calls).toHaveLength(1);
  });

  it('réutilise une réponse périmée pendant une panne, mais jamais après 6 mois', async () => {
    const get = () => request(app).get('/api/tmdb/movies/101');
    await get().expect(200);
    tmdb.override = () => new Response('', { status: 503 });
    age(40);
    await get().expect(200);
    expect(tmdb.calls).toHaveLength(2);
    age(141);
    await get().expect(502);
    services.cache.purge();
    expect(count('api_cache')).toBe(0);
  });

  it('distingue les erreurs et ne les met pas en cache', async () => {
    const get = (id: number) => request(app).get(`/api/tmdb/movies/${id}`);
    await get(999).expect(404);
    tmdb.override = () => new Response('', { status: 401 });
    expect((await get(101).expect(502)).body.error.code).toBe('tmdb_auth');
    tmdb.override = () => new Response('', { status: 429, headers: { 'retry-after': '7' } });
    expect((await get(101).expect(429)).headers['retry-after']).toBe('7');
    tmdb.override = () => Response.json({ inattendu: true });
    expect((await get(101).expect(502)).body.error.code).toBe('tmdb_invalid');
    tmdb.override = () => {
      throw new TypeError('fetch failed');
    };
    await get(101).expect(502);
    expect(count('api_cache')).toBe(0);
  });

  it('sans jeton, la saisie manuelle reste possible', async () => {
    start('');
    const res = await request(app).get('/api/tmdb/search?q=x').expect(503);
    expect(res.body.error.code).toBe('tmdb_not_configured');
    await add({ films: [{ manual: { title: 'Film rare' } }], format: 'dvd' });
    expect(tmdb.calls).toEqual([]);
  });
});

describe('exemplaires', () => {
  it('ajoute un film TMDB avec tous les détails', async () => {
    const copy = await add({
      films: [{ tmdbId: 101 }],
      format: 'uhd4k',
      isSteelbook: true,
      ean: '4006381333931',
      edition: 'Collector',
      region: 'A/B/C',
      condition: 'new',
      video: '2160p · HDR10',
      audioDetails: 'Dolby Atmos (EN)',
      contents: '2 disques',
      extras: 'Making-of',
      notes: 'Cadeau',
      audio: ['fr', 'en', 'fr'],
      subtitles: ['fr'],
    });
    expect(copy).toMatchObject({
      displayTitle: 'Le Phare éteint', format: 'uhd4k', isSteelbook: true, ean: '4006381333931',
      condition: 'new', video: '2160p · HDR10', audioDetails: 'Dolby Atmos (EN)', contents: '2 disques', audio: ['en', 'fr'], subtitles: ['fr'],
    });
    const detail = await film(copy.films[0]!.id);
    expect(detail).toMatchObject({ year: 1998, runtimeMinutes: 110, certification: '12', trailerYoutubeKey: 'trailerFR1' });
    expect(detail.genres.map((g) => g.name)).toEqual(['Thriller']);
    expect(detail.copies.map((c) => c.id)).toEqual([copy.id]);
  });

  it('gère un coffret mêlant films TMDB, connus et manuels, sans doublon', async () => {
    const known = await add({ films: [{ tmdbId: 101 }], format: 'dvd' });
    const box = await add({
      title: "L'intégrale du Phare",
      format: 'bluray',
      films: [{ tmdbId: 102 }, { filmId: known.films[0]!.id }, { manual: { title: 'Bonus' } }, { tmdbId: 101 }],
    });
    expect(box.displayTitle).toBe("L'intégrale du Phare");
    expect(box.films.map((f) => f.title)).toEqual(['Le Phare éteint 2', 'Le Phare éteint', 'Bonus']);
    expect(count('films')).toBe(3);
  });

  it("n'enregistre rien si l'un des films échoue", async () => {
    await request(app).post('/api/copies').send({ films: [{ tmdbId: 101 }, { tmdbId: 999 }], format: 'dvd' }).expect(404);
    await request(app)
      .post('/api/copies')
      .send({ films: [{ tmdbId: 101 }, { filmId: 12345 }], format: 'dvd' })
      .expect(404);
    expect([count('copies'), count('films'), count('people')]).toEqual([0, 0, 0]);
  });

  it.each([
    ['sans film', { films: [], format: 'dvd' }],
    ['format inconnu', { films: [{ tmdbId: 101 }], format: 'vhs' }],
    ['clé EAN fausse', { films: [{ tmdbId: 101 }], format: 'dvd', ean: '4006381333932' }],
    ['champ inconnu', { films: [{ tmdbId: 101 }], format: 'dvd', id: 5 }],
    ['corps absent', undefined],
  ])('refuse une saisie : %s', async (_nom, body) => {
    const res = await request(app).post('/api/copies').send(body).expect(400);
    expect(res.body.error.code).toBe('validation');
  });

  it("précise le champ fautif d'un film saisi à la main", async () => {
    const films = [{ manual: { title: 'X', year: 12 } }];
    const res = await request(app).post('/api/copies').send({ films, format: 'dvd' }).expect(400);
    expect(res.body.error.message).toMatch(/^films\.0\.manual\.year : /);
  });

  it('une modification partielle ne touche pas au reste', async () => {
    const copy = await add({
      films: [{ tmdbId: 101 }], format: 'bluray', isSteelbook: true, notes: 'x', audio: ['fr'],
    });
    const patch = (body: object) => request(app).patch(`/api/copies/${copy.id}`).send(body);
    const updated = (await patch({ notes: null, edition: 'Simple' }).expect(200)).body;
    expect(updated).toMatchObject({ isSteelbook: true, notes: null, edition: 'Simple', audio: ['fr'] });
    expect(updated.films).toHaveLength(1);
    await patch({}).expect(400);
    await request(app).patch('/api/copies/999').send({ notes: 'x' }).expect(404);
  });

  it('remplacer ou supprimer nettoie les films, personnes et genres inutilisés', async () => {
    const copy = await add({ films: [{ tmdbId: 101 }], format: 'bluray' });
    await request(app).patch(`/api/copies/${copy.id}`).send({ films: [{ tmdbId: 103 }] }).expect(200);
    expect([count('films'), count('people'), count('genres')]).toEqual([1, 1, 1]);
    await request(app).delete(`/api/copies/${copy.id}`).expect(204);
    expect([count('films'), count('people'), count('genres')]).toEqual([0, 0, 0]);
    await request(app).delete(`/api/copies/${copy.id}`).expect(404);
  });

  it('garde un film supprimé de la collection mais présent dans les envies', async () => {
    const copy = await add({ films: [{ tmdbId: 101 }], format: 'dvd' });
    db.prepare('INSERT INTO wishlist (film_id) VALUES (?)').run(copy.films[0]!.id);
    await request(app).delete(`/api/copies/${copy.id}`).expect(204);
    expect(count('films')).toBe(1);
  });
});

describe('liste', () => {
  beforeEach(async () => {
    await add({ films: [{ tmdbId: 103 }], format: 'dvd' });
    await add({ films: [{ tmdbId: 102 }], format: 'bluray', isSteelbook: true });
    await add({ films: [{ tmdbId: 101 }], format: 'uhd4k', ean: '4006381333931' });
    await add({ films: [{ manual: { title: 'À bout de nerfs' } }], format: 'dvd' });
  });

  it('trie en ignorant articles et accents, valeurs absentes à la fin', async () => {
    const alpha = ['À bout de nerfs', 'Cœur de verre', 'Le Phare éteint', 'Le Phare éteint 2'];
    expect(await titles('')).toEqual(alpha);
    expect(await titles('order=desc')).toEqual(alpha.toReversed());
    expect(await titles('sort=year&order=desc')).toEqual([
      'Cœur de verre', 'Le Phare éteint 2', 'Le Phare éteint', 'À bout de nerfs',
    ]);
    expect((await titles('sort=rating&order=desc'))[0]).toBe('Le Phare éteint');
  });

  it('cherche sans accents, par personne et par code-barres', async () => {
    expect(await titles('q=coeur')).toEqual(['Cœur de verre']);
    expect(await titles('q=zoe eteint')).toEqual(['Le Phare éteint', 'Le Phare éteint 2']);
    expect(await titles('q=4006381333931')).toEqual(['Le Phare éteint']);
    expect(await titles('q=%25')).toEqual([]);
  });

  it('résume toute la collection', async () => {
    const { body } = await request(app).get('/api/copies/summary').expect(200);
    expect(body).toMatchObject({ total: 4, uhd4k: 1 });
    expect(body.genres.map((g: { name: string; count: number }) => [g.name, g.count])).toEqual([
      ['Drame', 1], ['Thriller', 2],
    ]);
  });

  it('filtre et pagine', async () => {
    expect(await titles('format=dvd,uhd4k')).toEqual(['À bout de nerfs', 'Cœur de verre', 'Le Phare éteint']);
    expect(await titles('steelbook=true')).toEqual(['Le Phare éteint 2']);
    const drama = db.prepare("SELECT id FROM genres WHERE name = 'Drame'").pluck().get();
    expect(await titles(`genre=${drama}`)).toEqual(['Cœur de verre']);
    const page = (await request(app).get('/api/copies?limit=2&offset=1&format=dvd').expect(200)).body;
    expect(page.total).toBe(2);
    expect(page.items).toHaveLength(1);
    await request(app).get('/api/copies?format=vhs').expect(400);
  });
});

describe('films', () => {
  it('relie les films du même réalisateur, saisie manuelle comprise', async () => {
    const a = await add({ films: [{ tmdbId: 101 }], format: 'dvd' });
    await add({ films: [{ tmdbId: 102 }], format: 'dvd' });
    await add({ films: [{ tmdbId: 103 }], format: 'dvd' });
    await add({ films: [{ manual: { title: 'Court métrage', year: 1990, directors: ['zoe real'] } }], format: 'dvd' });
    const detail = await film(a.films[0]!.id);
    expect(detail.sameDirector.map((f) => f.title)).toEqual(['Court métrage', 'Le Phare éteint 2']);
  });

  it('modifie un film manuel, puis le relie à TMDB', async () => {
    const copy = await add({ films: [{ manual: { title: 'Phare', genres: ['thriller'] } }], format: 'dvd' });
    const id = copy.films[0]!.id;
    const patched = await request(app).patch(`/api/films/${id}`).send({ title: 'Le Phare', year: 1997 }).expect(200);
    expect(patched.body).toMatchObject({ title: 'Le Phare', year: 1997 });
    expect(patched.body.genres).toHaveLength(1);
    await request(app).post(`/api/films/${id}/refresh`).expect(400);
    const linked = await request(app).post(`/api/films/${id}/refresh`).send({ tmdbId: 101 }).expect(200);
    expect(linked.body).toMatchObject({ id, tmdbId: 101, title: 'Le Phare éteint' });
    expect(linked.body.copies).toHaveLength(1);
    expect(count('genres')).toBe(1);
    await request(app).patch(`/api/films/${id}`).send({ title: 'x' }).expect(409);
  });

  it('refuse de relier deux films à la même fiche', async () => {
    await add({ films: [{ tmdbId: 101 }], format: 'dvd' });
    const copy = await add({ films: [{ manual: { title: 'Doublon' } }], format: 'dvd' });
    await request(app).post(`/api/films/${copy.films[0]!.id}/refresh`).send({ tmdbId: 101 }).expect(409);
  });

  it('rafraîchit seulement les fiches de plus de 30 jours', async () => {
    await add({ films: [{ tmdbId: 101 }, { tmdbId: 102 }], format: 'dvd' });
    db.exec("UPDATE films SET tmdb_refreshed_at = '2020-01-01T00:00:00Z', title = 'Ancien' WHERE tmdb_id = 101");
    expect(await services.films.refreshStale()).toBe(1);
    expect(db.prepare('SELECT title FROM films WHERE tmdb_id = 101').pluck().get()).toBe('Le Phare éteint');
    expect(await services.films.refreshStale()).toBe(0);
  });
});

describe('images', () => {
  it('télécharge une seule fois, puis sert depuis le disque', async () => {
    const get = () => request(app).get('/api/images/w342/affiche101.jpg').expect(200);
    const [res] = await Promise.all([get(), get()]);
    await get();
    expect(tmdb.calls).toEqual(['image.tmdb.org/t/p/w342/affiche101.jpg']);
    expect(res.headers['content-type']).toMatch('image/jpeg');
    expect(res.headers['cache-control']).toBe('private, max-age=2592000, immutable');
  });

  it('refuse tailles et chemins inattendus sans appeler TMDB', async () => {
    for (const url of ['original/a.jpg', 'w342/..%2F..%2Fkinora.db', 'w342/a.svg', 'w342/..%5Ca.jpg'])
      await request(app).get(`/api/images/${url}`).expect(400);
    expect(tmdb.calls).toEqual([]);
  });

  it("ne garde ni image absente ni contenu qui n'est pas une image", async () => {
    await request(app).get('/api/images/w342/absente.jpg').expect(404);
    tmdb.override = () => new Response('<html>', { headers: { 'content-type': 'text/html' } });
    await request(app).get('/api/images/w342/page.jpg').expect(502);
    expect(fs.existsSync(path.join(dir, 'images', 'w342'))).toBe(false);
  });

  it('purge les images de plus de 6 mois', async () => {
    for (const f of ['vieille', 'recente']) await request(app).get(`/api/images/w92/${f}.jpg`).expect(200);
    const old = new Date(Date.now() - 181 * 86_400_000);
    fs.utimesSync(path.join(dir, 'images/w92/vieille.jpg'), old, old);
    await services.images.purge();
    expect(fs.readdirSync(path.join(dir, 'images/w92'))).toEqual(['recente.jpg']);
  });
});
