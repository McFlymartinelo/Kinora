import path from 'node:path';
import type { Copy, EanLookup } from '@kinora/shared';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { type Db, migrate, openDatabase } from '../src/db/index.js';
import { discTitle } from '../src/services/bnf.js';
import { parseProductTitle } from '../src/services/ean.js';
import { createServices } from '../src/services/index.js';
import { bnfResponse, FakeTmdb } from './tmdb-fixtures.js';

const STEELBOOK = '3333297313544';
let db: Db;
let net: FakeTmdb;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  db = openDatabase(':memory:', path.resolve(import.meta.dirname, '../migrations'));
  net = new FakeTmdb();
  const services = createServices(db, { DATA_DIR: '/inexistant', TMDB_TOKEN: 'jeton' }, net.fetch);
  app = createApp({ db, services, webDir: '/inexistant', auth: null });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  db.close();
});
const lookup = async (ean: string): Promise<EanLookup> => (await request(app).get(`/api/ean/${ean}`).expect(200)).body;
const add = async (body: object): Promise<Copy> => (await request(app).post('/api/copies').send(body).expect(201)).body;
const calls = () => net.calls.filter((c) => c.startsWith('api.upcitemdb.com')).length;

it('propose le film, sans rien enregistrer, et garde la réponse', async () => {
  const found = await lookup(STEELBOOK);
  expect(found).toMatchObject({
    status: 'suggested', query: 'Cœur de verre', format: 'uhd4k', isSteelbook: true, owned: 0, films: [],
    match: { tmdbId: 103, title: 'Cœur de verre' },
  });
  expect(db.prepare('SELECT count(*) FROM films').pluck().get()).toBe(0);
  await lookup(STEELBOOK);
  expect(calls()).toBe(1);
});

it('cherche d’abord à la BnF, sans toucher au quota d’UPCitemdb', async () => {
  net.bnf['8717418574390'] = {
    title: [['a', 'Le Phare éteint'], ['b', 'Images animées'], ['f', 'Zoé Réal, réal.']],
    support: '2 BD vidéo (1 h 50 min)', note: 'Film sur supports 4K ultra HD et Blu-ray',
  };
  expect(await lookup('8717418574390')).toMatchObject({
    status: 'suggested', productTitle: 'Le Phare éteint [4K Ultra HD]', query: 'Le Phare éteint', format: 'uhd4k',
    match: { tmdbId: 101 },
  });
  await lookup('8717418574390');
  expect(net.calls.filter((c) => c.startsWith('catalogue.bnf.fr'))).toHaveLength(1);
  expect(calls()).toBe(0);
});

it('se rabat sur le titre principal si le titre complet ne donne rien', async () => {
  net.bnf['8717418549893'] = { title: [['a', 'Cœur'], ['e', 'de-verre']], support: '1 BD vidéo' };
  expect(await lookup('8717418549893')).toMatchObject({ query: 'Cœur', format: 'bluray', match: { tmdbId: 103 } });
  net.bnf['8717418574383'] = { title: [['a', 'Le Phare éteint'], ['e', 'le retour']], support: '1 DVD vidéo' };
  expect(await lookup('8717418574383')).toMatchObject({ query: 'Le Phare éteint', format: 'dvd', match: null });
});

it('ne dit pas « inconnu » quand la BnF est en panne', async () => {
  const respond = net.fetch;
  const app2 = createApp({
    db, webDir: '/inexistant', auth: null,
    services: createServices(db, { DATA_DIR: '/inexistant', TMDB_TOKEN: 'jeton' }, async (input, init) =>
      String(input).includes('bnf.fr') ? new Response('', { status: 503 }) : respond(input, init)),
  });
  const status = async (ean: string) => (await request(app2).get(`/api/ean/${ean}`).expect(200)).body.status;
  expect(await status('73513537')).toBe('unavailable');
  expect(await status(STEELBOOK)).toBe('suggested');
});

it('lit une notice de la BnF', () => {
  const read = (title: [string, string][], support: string, note?: string) =>
    discTitle(bnfResponse(STEELBOOK, { title, support, note }), STEELBOOK);
  expect(read([['a', 'Phare'], ['h', 'Vol. 2'], ['e', '3D']], '2 BD vidéo')).toBe('Phare Vol. 2 [Blu-ray]');
  expect(read([['a', 'Phare'], ['e', "l'intégrale"]], '4 DVD vidéo monofaces')).toBe('Phare [DVD]');
  expect(read([['a', 'Phare'], ['a', 'Phare 2']], '2 DVD vidéo')).toBe('Phare [DVD]');
  expect(read([['a', 'Monstres & merveilles']], '1 DVD vidéo')).toBe('Monstres & merveilles [DVD]');
  expect(read([['a', 'Phare']], '1 BD vidéo', 'Film également disponible sur Blu-ray 4K')).toBe('Phare [Blu-ray]');
  expect(read([['a', 'Phare']], '1 vol. (576 p.)')).toBeNull();
  expect(discTitle(bnfResponse('4006381333931', { title: [['a', 'Autre']], support: '1 DVD' }), STEELBOOK)).toBeNull();
  expect(discTitle(bnfResponse(STEELBOOK), STEELBOOK)).toBeNull();
});

it('ne propose rien d’office si le titre ne correspond pas exactement', async () => {
  expect(await lookup('4006381333931')).toMatchObject({
    status: 'suggested', query: 'Un Titre Absent de TMDB', format: 'dvd', match: null,
  });
});

it('traite un UPC à 12 chiffres et sa forme à 13 comme un seul code', async () => {
  expect(await lookup('036000291452')).toMatchObject({ ean: '0036000291452', match: { tmdbId: 101 } });
  await lookup('0036000291452');
  expect(calls()).toBe(1);
  expect((await add({ films: [{ tmdbId: 101 }], format: 'bluray', ean: '036000291452' })).ean).toBe('0036000291452');
});

it('retient le choix validé, le corrige, et survit à la suppression', async () => {
  const copy = await add({
    films: [{ tmdbId: 101 }, { tmdbId: 102 }], title: 'Intégrale', format: 'bluray', isSteelbook: true,
    edition: 'Collector', ean: STEELBOOK,
  });
  const known = {
    status: 'known', title: 'Intégrale', format: 'bluray', isSteelbook: true, edition: 'Collector',
    films: [{ tmdbId: 101 }, { tmdbId: 102 }],
  };
  expect(await lookup(STEELBOOK)).toMatchObject({ ...known, owned: 1 });
  await request(app).delete(`/api/copies/${copy.id}`).expect(204);
  expect(await lookup(STEELBOOK)).toMatchObject({ ...known, owned: 0 });
  // Le film reste en mémoire, mais n'est plus annoncé comme possédé.
  const search = await request(app).get('/api/tmdb/search').query({ q: 'phare' }).expect(200);
  expect(search.body.results.map((r: { filmId: number | null }) => r.filmId)).toEqual([null, null]);

  const again = await add({ films: [{ tmdbId: 101 }], format: 'dvd', ean: STEELBOOK });
  await request(app).patch(`/api/copies/${again.id}`).send({ films: [{ tmdbId: 103 }] }).expect(200);
  const corrected = await lookup(STEELBOOK);
  expect(corrected).toMatchObject({ format: 'dvd', title: null, edition: null, isSteelbook: false });
  expect(corrected.films.map((f) => f.tmdbId)).toEqual([103]);
  expect(calls()).toBe(0);
});

it('relie une fiche manuelle à un film gardé seulement pour son code', async () => {
  const scanned = await add({ films: [{ tmdbId: 103 }], format: 'dvd', ean: STEELBOOK });
  const manual = await add({ films: [{ manual: { title: 'Coeur' } }], format: 'dvd' });
  const link = () => request(app).post(`/api/films/${manual.films[0]!.id}/refresh`).send({ tmdbId: 103 });
  await link().expect(409);
  await request(app).delete(`/api/copies/${scanned.id}`).expect(204);
  await link().expect(200);
  expect((await lookup(STEELBOOK)).films.map((f) => f.id)).toEqual([manual.films[0]!.id]);
});

it('reste utilisable si le code est inconnu, le quota atteint ou le service en panne', async () => {
  expect(await lookup('73513537')).toMatchObject({ status: 'unknown', match: null });
  const respond = async (res: () => Response) => {
    net.override = res;
    return (await lookup('4006381333931')).status;
  };
  expect(await respond(() => Response.json({ code: 'EXCEED_LIMIT' }, { status: 429 }))).toBe('quota');
  expect(await respond(() => Response.json({ code: 'SERVER_ERR' }, { status: 500 }))).toBe('unavailable');
  expect(await respond(() => new Response('<html>'))).toBe('unavailable');
  expect(await respond(() => Response.json({ surprise: 1 }))).toBe('unavailable');
  net.override = null;
  expect((await lookup('4006381333931')).status).toBe('suggested');
});

it('redemande un code inconnu après une semaine, pas avant', async () => {
  await lookup('73513537');
  const age = (days: number) => db.exec(`UPDATE api_cache SET fetched_at = fetched_at - ${days * 86400}, expires_at = expires_at - ${days * 86400}`);
  age(6);
  await lookup('73513537');
  expect(calls()).toBe(1);
  age(2);
  await lookup('73513537');
  expect(calls()).toBe(2);
});

it('s’arrête avant de dépasser le quota de la minute', async () => {
  vi.useFakeTimers({ now: 60_000 * 1000, toFake: ['Date'] });
  try {
    const statuses = [];
    for (let i = 0; i < 7; i++) {
      const body = `20000000000${i}`;
      const sum = [...body].reduce((a, d, j) => a + Number(d) * (j % 2 ? 3 : 1), 0);
      statuses.push((await lookup(body + ((10 - (sum % 10)) % 10))).status);
    }
    expect(statuses).toEqual([...Array(6).fill('unknown'), 'quota']);
    expect(calls()).toBe(6);
  } finally {
    vi.useRealTimers();
  }
});

it('refuse un code invalide', async () => {
  for (const bad of ['123', 'abc', '3333297313545']) await request(app).get(`/api/ean/${bad}`).expect(400);
  expect(calls()).toBe(0);
});

it('extrait le titre d’un nom commercial', () => {
  const parse = (raw: string) => {
    const { query, year, format, isSteelbook } = parseProductTitle(raw);
    return [query, year, format, isSteelbook];
  };
  expect(parse('Nuit Blanche (2019) [4K Ultra HD + Blu-ray]')).toEqual(['Nuit Blanche', 2019, 'uhd4k', false]);
  expect(parse('Nuit Blanche - Édition Collector Blu-ray + DVD')).toEqual(['Nuit Blanche', null, 'bluray', false]);
  expect(parse('Nuit Blanche 4K Ultra HD + Blu-ray Steelbook')).toEqual(['Nuit Blanche', null, 'uhd4k', true]);
  expect(parse('Nuit Blanche: Limited Edition (Blu-ray)')).toEqual(['Nuit Blanche', null, 'bluray', false]);
  expect(parse('Coffret Le Phare - DVD Zone 2')).toEqual(['Le Phare', null, 'dvd', false]);
  expect(parse('Star Wars: Episode IV')).toEqual(['Star Wars: Episode IV', null, null, false]);
  expect(parse('2012 [Blu-ray]')).toEqual(['2012', null, 'bluray', false]);
  expect(parse('[DVD]')).toEqual(['[DVD]', null, 'dvd', false]);
});

it('reprend les codes déjà saisis lors de la migration', () => {
  const old = openDatabase(':memory:', path.resolve(import.meta.dirname, '../migrations'));
  old.exec(`DELETE FROM schema_migrations WHERE version = 3;
    INSERT INTO films (id, title, sort_title) VALUES (1, 'A', 'a'), (2, 'B', 'b');
    INSERT INTO copies (id, ean, format) VALUES (1, '036000291452', 'dvd'), (2, '0036000291452', 'bluray'), (3, NULL, 'dvd');
    INSERT INTO copy_films (copy_id, film_id) VALUES (1, 1), (2, 2), (3, 1);`);
  migrate(old, path.resolve(import.meta.dirname, '../migrations'));
  expect(old.prepare('SELECT ean, format FROM ean_mappings').all()).toEqual([{ ean: '0036000291452', format: 'bluray' }]);
  expect(old.prepare('SELECT film_id FROM ean_mapping_films').pluck().all()).toEqual([2]);
  old.close();
});
