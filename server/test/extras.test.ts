import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Backup, Copy, ImportReport, Loans, Stats, Wish } from '@kinora/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { readCsv, writeCsv } from '../src/csv.js';
import { type Db, openDatabase } from '../src/db/index.js';
import { createServices } from '../src/services/index.js';
import { FakeTmdb } from './tmdb-fixtures.js';

interface World { db: Db; app: ReturnType<typeof createApp>; dir: string }
const worlds: World[] = [];
function world(token = ''): World {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinora-extras-'));
  const db = openDatabase(':memory:', path.resolve(import.meta.dirname, '../migrations'));
  const services = createServices(db, { DATA_DIR: dir, TMDB_TOKEN: token }, new FakeTmdb().fetch);
  const w = { db, app: createApp({ db, services, webDir: '/inexistant', auth: null }), dir };
  worlds.push(w);
  return w;
}
let w: World;
beforeEach(() => {
  w = world();
});
afterEach(() => {
  for (const { db, dir } of worlds.splice(0)) {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const add = async (title: string, extra: object = {}, to = w): Promise<Copy> =>
  (await request(to.app).post('/api/copies').send({ films: [{ manual: { title, year: 2001 } }], format: 'dvd', ...extra }).expect(201)).body;
const get = async <T>(url: string, to = w): Promise<T> => (await request(to.app).get(`/api${url}`).expect(200)).body as T;
const lend = (copyId: number, borrower = 'Alex', loanedOn = '2025-01-10') =>
  request(w.app).post('/api/loans').send({ copyId, borrower, loanedOn });
const load = (content: string, mode = 'add', dryRun = false, to = w) =>
  request(to.app).post('/api/import').send({ content, mode, dryRun });

describe('prêts', () => {
  it('prête, refuse un second prêt, puis enregistre le retour', async () => {
    const copy = await add('Nuit');
    const loans: Loans = (await lend(copy.id).expect(201)).body;
    expect(loans.open).toMatchObject([{ copyId: copy.id, title: 'Nuit', borrower: 'Alex', loanedOn: '2025-01-10' }]);
    await lend(copy.id, 'Sam').expect(409);
    expect((await get<Copy>(`/copies/${copy.id}`)).loan).toMatchObject({ borrower: 'Alex' });
    expect(await get('/copies/summary')).toMatchObject({ loaned: 1 });
    const id = loans.open[0]!.id;
    await request(w.app).post(`/api/loans/${id}/return`).send({ returnedOn: '2025-01-09' }).expect(400);
    await request(w.app).post(`/api/loans/${id}/return`).send({ returnedOn: '2025-02-01' }).expect(200);
    await request(w.app).post(`/api/loans/${id}/return`).send({ returnedOn: '2025-03-01' }).expect(200);
    const after = await get<Loans>('/loans');
    expect(after).toMatchObject({ open: [], returned: [{ returnedOn: '2025-02-01' }], borrowers: ['Alex'] });
    await lend(copy.id, 'Sam').expect(201);
  });
  it('valide la date, le nom et l’exemplaire', async () => {
    const copy = await add('Nuit');
    await lend(copy.id, ' ').expect(400);
    await lend(copy.id, 'Alex', '2999-01-01').expect(400);
    await lend(copy.id, 'Alex', '2025-02-30').expect(400);
    await lend(999).expect(404);
    await request(w.app).post('/api/loans/9/return').send({ returnedOn: '2025-01-01' }).expect(404);
  });
});

describe('envies', () => {
  const wish = (body: object) => request(w.app).post('/api/wishlist').send({ priority: 2, format: null, ...body });
  it('ajoute, modifie, refuse un doublon, retire', async () => {
    const [first] = (await wish({ film: { manual: { title: 'Zone' } } }).expect(201)).body as Wish[];
    const film = { filmId: first!.film.id };
    await wish({ film }).expect(409);
    await wish({ film, format: 'uhd4k', priority: 1 }).expect(201);
    expect((await get<Wish[]>('/wishlist')).map((x) => x.priority)).toEqual([1, 2]);
    await request(w.app).put(`/api/wishlist/${first!.id}`).send({ format: 'uhd4k', priority: 2 }).expect(409);
    await request(w.app).put(`/api/wishlist/${first!.id}`).send({ format: 'dvd', priority: 3, notes: 'x' }).expect(200);
    for (const { id } of await get<Wish[]>('/wishlist')) await request(w.app).delete(`/api/wishlist/${id}`).expect(200);
    await request(w.app).get(`/api/films/${film.filmId}`).expect(404); // plus rien ne s'en sert
    await request(w.app).delete('/api/wishlist/1').expect(404);
  });
  it('disparaît quand le bon format entre dans la collection', async () => {
    const [{ film }] = (await wish({ film: { manual: { title: 'Zone' } }, format: 'uhd4k' })).body as [Wish];
    const films = [{ filmId: film.id }];
    await add('', { films, format: 'dvd' });
    expect(await get('/wishlist')).toMatchObject([{ format: 'uhd4k', owned: ['dvd'] }]);
    expect(await get(`/films/${film.id}`)).toMatchObject({ wishes: [{ format: 'uhd4k' }] });
    await add('', { films, format: 'uhd4k' });
    expect(await get('/wishlist')).toEqual([]);
  });
});

it('calcule les statistiques sans compter deux fois un film', async () => {
  expect(await get('/stats')).toMatchObject({ copies: 0, films: 0, minutes: 0, averageRating: null, formats: [] });
  const films = [{ manual: { title: 'A', year: 1999, runtimeMinutes: 90, genres: ['Drame'], directors: ['Inès Boyer'] } }];
  const a = await add('', { films });
  await add('', { films: [{ filmId: a.films[0]!.id }], format: 'uhd4k', isSteelbook: true });
  await add('B', { format: 'uhd4k' });
  await request(w.app).post('/api/wishlist').send({ film: { manual: { title: 'C', year: 1950, runtimeMinutes: 60 } }, format: null, priority: 1 });
  const stats = await get<Stats>('/stats');
  expect(stats).toMatchObject({
    copies: 3, films: 2, steelbooks: 1, minutes: 90, loaned: 0, wishes: 1,
    formats: [{ format: 'uhd4k', count: 2 }, { format: 'dvd', count: 1 }],
    genres: [{ label: 'Drame', count: 1 }], decades: [{ label: 'Années 2000', count: 1 }, { label: 'Années 1990', count: 1 }],
    directors: [{ label: 'Inès Boyer', count: 1 }],
  });
});

describe('export et import', () => {
  async function fill() {
    const { body } = await request(w.app).post('/api/shelves').send({ room: 'Salon', name: 'Billy', rows: 2, capacity: 9 });
    const rows = body.shelves[0].rows.map((r: { id: number }) => r.id);
    const a = await add('Été "vif"; =x', { edition: '=1+1', ean: '3333297313544', row: rows[1], audio: ['fr', 'en'], notes: 'ligne 1\nligne 2', condition: 'good', region: '2' });
    await add('Bis', { row: rows[1], isSteelbook: true });
    await add('', { title: 'Coffret', films: [{ manual: { title: 'Un' } }, { manual: { title: 'Deux', directors: ['X', 'Y'], genres: ['Drame'] } }] });
    w.db.prepare("INSERT INTO films (tmdb_id, title, sort_title, release_year) VALUES (101, 'Phare', 'phare', 1998)").run();
    await add('', { films: [{ filmId: w.db.prepare('SELECT id FROM films WHERE tmdb_id = 101').pluck().get() }] });
    // Deux boîtiers identiques, ajoutés dans la même seconde.
    await add('Double');
    await add('Double');
    w.db.prepare("UPDATE copies SET added_at = '2025-05-05T05:05:05Z' WHERE id > 4").run();
    await lend(a.id).expect(201);
    await request(w.app).post('/api/wishlist').send({ film: { manual: { title: 'Rêve' } }, format: 'uhd4k', priority: 1, notes: 'n' }).expect(201);
  }
  /** Tout, sauf la date d'export et les numéros propres à chaque base. */
  function comparable(b: Backup) {
    const name = (k: number) => {
      const { key: _, ...film } = b.films.find((f) => f.key === k)!;
      return film;
    };
    return {
      ...b, exportedAt: null, films: b.films.map((f) => f.title).sort(),
      copies: b.copies.map((c) => ({ ...c, films: c.films.map(name) })),
      wishlist: b.wishlist.map((x) => ({ ...x, film: name(x.film) })),
      eans: b.eans.map((e) => ({ ...e, films: e.films.map(name) })),
    };
  }

  it('la sauvegarde JSON recrée la même collection ailleurs, puis ne crée aucun doublon', async () => {
    await fill();
    const backup = await get<Backup>('/export/json');
    const other = world();
    await add('Intrus', {}, other);
    const report: ImportReport = (await load(JSON.stringify(backup), 'replace', false, other).expect(200)).body;
    expect(report).toMatchObject({ kind: 'json', copies: 6, skipped: 0, loans: 1 });
    const again = await get<Backup>('/export/json', other);
    expect(comparable(again)).toEqual(comparable(backup));
    expect(fs.readdirSync(path.join(other.dir, 'sauvegardes'))).toHaveLength(1);
    expect((await load(JSON.stringify(again), 'add', false, other).expect(200)).body)
      .toMatchObject({ copies: 0, skipped: 6, films: 0, shelves: 0, loans: 0, wishes: 0 });
    expect(comparable(await get('/export/json', other))).toEqual(comparable(backup));
  });

  it('garde les codes-barres de la sauvegarde, sans écraser un choix plus récent', async () => {
    await add('Nuit', { ean: '3333297313544', edition: 'Boîtier' });
    // Le code a été corrigé après l'ajout : il ne dit plus la même chose que le boîtier.
    w.db.prepare("UPDATE ean_mappings SET edition = 'Corrigée', validated_at = '2025-05-05T05:05:05Z'").run();
    const backup = await get<Backup>('/export/json');
    const other = world();
    await load(JSON.stringify(backup), 'replace', false, other).expect(200);
    const kept = (await get<Backup>('/export/json', other)).eans;
    expect(kept).toMatchObject([{ edition: 'Corrigée', validatedAt: '2025-05-05T05:05:05Z' }]);

    const recent = world();
    await add('Autre', { ean: '3333297313544', edition: 'Récente' }, recent);
    await load(JSON.stringify(backup), 'add', false, recent).expect(200);
    expect((await get<Backup>('/export/json', recent)).eans).toMatchObject([{ edition: 'Récente' }]);
  });

  it('un essai à blanc ou un fichier fautif ne change rien', async () => {
    await fill();
    const before = await get<Backup>('/export/json');
    const content = JSON.stringify({ ...before, copies: before.copies.map((c) => ({ ...c, addedAt: '2020-01-01T00:00:00Z' })) });
    expect((await load(content, 'replace', true).expect(200)).body).toMatchObject({ copies: 6 });
    expect((await load(content, 'add', true).expect(200)).body).toMatchObject({ copies: 6, films: 0, shelves: 0 });
    for (const bad of ['{"a":', '{}', '[]', JSON.stringify({ ...before, version: 9 }), JSON.stringify({ ...before, films: [] }),
      JSON.stringify({ ...before, copies: [{ ...before.copies[0], format: 'vhs' }] })])
      expect((await load(bad, 'replace').expect(400)).body.error.code).toBe('invalid_file');
    expect(comparable(await get('/export/json'))).toEqual(comparable(before));
    expect(fs.existsSync(path.join(w.dir, 'sauvegardes'))).toBe(false);
  });

  it('le CSV se relit, coffrets et caractères spéciaux compris', async () => {
    await fill();
    const res = await request(w.app).get('/api/export/csv').expect(200).expect('Content-Type', /csv/);
    expect(res.headers['content-disposition']).toMatch(/kinora-\d{4}-\d\d-\d\d\.csv/);
    expect(res.text).toContain("'=1+1");
    expect((await load(res.text).expect(200)).body).toMatchObject({ kind: 'csv', copies: 0, skipped: 6 });
    const other = world();
    expect((await load(res.text, 'add', false, other).expect(200)).body).toMatchObject({ copies: 6, films: 6, loans: 1 });
    const pick = (b: Backup) => comparable(b).copies.map(({ place: _p, films, ...c }) => ({ ...c, films: films.map((f) => [f.title, f.year, f.tmdbId]) }));
    expect(pick(await get('/export/json', other))).toEqual(pick(await get('/export/json')));
    await load(res.text, 'replace').expect(400);
  });

  it('importe une liste simple, et explique ce qui ne va pas ligne par ligne', async () => {
    const list = 'title,Year,Format,UPC\r\n"Alien, le retour",1986,4K Ultra HD,\nBrazil,1985,Blu-Ray Steelbook,3333297313544\nVide,,,\n\n';
    expect((await load(list).expect(200)).body).toMatchObject({ copies: 3, films: 3 });
    const { copies } = await get<Backup>('/export/json');
    expect(copies.map((c) => [c.format, c.isSteelbook, c.ean])).toEqual([
      ['uhd4k', false, null], ['bluray', true, '3333297313544'], ['bluray', false, null]]);
    const message = async (csv: string) => (await load(csv).expect(400)).body.error.message as string;
    expect(await message('Nom complet;Format\nA;DVD')).toContain('« Titre »');
    expect(await message('Titre;Format;Année;Code-barres\nA;VHS;;\nB;DVD;abc;\nC;DVD;;123')).toMatch(/Ligne 2 .*VHS[^]*Ligne 3 .*abc/);
    expect(await message('Titre;Code-barres\nA;123')).toMatch(/Ligne 2, Code-barres/);
    expect((await get<Backup>('/export/json')).copies).toHaveLength(3);
  });

  it('complète ensuite les fiches depuis TMDB', async () => {
    const online = world('jeton');
    await load('Titre;TMDB\nTitre provisoire;101', 'add', false, online).expect(200);
    await expect.poll(async () => (await get<Backup>('/export/json', online)).films[0]!.title).toBe('Le Phare éteint');
  });

  it('lit et écrit le CSV sans perte', () => {
    const rows = [['a', ';"', "'=x", '=x'], ['-1', ' b ', 'l\nm', "it's"], ['@', "''+", '', 'z']];
    expect(readCsv(writeCsv(rows)).map((r) => r.cells)).toEqual(rows);
  });
});
