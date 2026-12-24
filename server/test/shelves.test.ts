import path from 'node:path';
import type { Copy, Shelf, Shelves } from '@kinora/shared';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { type Db, openDatabase } from '../src/db/index.js';
import { createServices } from '../src/services/index.js';
import { FakeTmdb } from './tmdb-fixtures.js';

let db: Db;
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  db = openDatabase(':memory:', path.resolve(import.meta.dirname, '../migrations'));
  const services = createServices(db, { DATA_DIR: '/inexistant', TMDB_TOKEN: 'jeton' }, new FakeTmdb().fetch);
  app = createApp({ db, services, webDir: '/inexistant', auth: null });
});
afterEach(() => {
  // Invariant : dans chaque rangée, les positions se suivent à partir de 0.
  expect(db.prepare(`SELECT row_id FROM copies WHERE row_id IS NOT NULL GROUP BY row_id
    HAVING min(position) <> 0 OR max(position) <> count(*) - 1 OR count(DISTINCT position) <> count(*)`).all()).toEqual([]);
  db.close();
});

const all = async (): Promise<Shelves> => (await request(app).get('/api/shelves').expect(200)).body;
const shelf = async (input: object = {}): Promise<Shelf> => {
  const { body } = await request(app).post('/api/shelves')
    .send({ room: 'Salon', name: 'Billy', rows: 2, capacity: 3, ...input }).expect(201);
  return body.shelves.find((s: Shelf) => s.id === body.id);
};
const add = async (title: string, extra: object = {}): Promise<Copy> =>
  (await request(app).post('/api/copies').send({ films: [{ manual: { title } }], format: 'dvd', ...extra }).expect(201)).body;
const move = (copyId: number, rowId: number | null, index = 0) =>
  request(app).post('/api/shelves/move').send({ copyId, rowId, index });
const titles = async () => {
  const { shelves, unplaced } = await all();
  return [...shelves.flatMap((s) => s.rows), { copies: unplaced }].map((r) => r.copies.map((c) => c.title).join(' '));
};

it('crée, nomme, agrandit et réduit une étagère sans perdre de boîtier', async () => {
  const billy = await shelf();
  expect(billy).toMatchObject({ room: 'Salon', name: 'Billy', label: 'Salon', rows: [{ capacity: 3, copies: [] }, {}] });
  const second = await shelf({ room: 'salon', name: 'Kallax' });
  expect((await all()).shelves.map((s) => s.label)).toEqual(['Salon · Billy', 'Salon · Kallax']);
  await request(app).post('/api/shelves').send({ room: 'Salon', name: 'BILLY', rows: 1, capacity: 1 }).expect(409);
  await request(app).post('/api/shelves').send({ room: 'Salon', name: 'X', rows: 0, capacity: 1 }).expect(400);

  await add('A', { row: billy.rows[0]!.id });
  await add('B', { row: billy.rows[1]!.id });
  const put = (body: object) => request(app).put(`/api/shelves/${billy.id}`).send({ room: 'Salon', name: 'Billy', capacity: 5, ...body });
  await put({ rows: 3 }).expect(200);
  expect((await all()).shelves[0]!.rows.map((r) => r.capacity)).toEqual([5, 5, 5]);
  await put({ rows: 1, room: 'Bureau' }).expect(200);
  expect((await all()).shelves.map((s) => s.label)).toEqual(['Salon', 'Bureau']);
  expect(await titles()).toEqual(['', '', 'A', 'B']);

  await request(app).delete(`/api/shelves/${billy.id}`).expect(200);
  await request(app).delete(`/api/shelves/${second.id}`).expect(200);
  expect(await titles()).toEqual(['A B']);
  expect(db.prepare('SELECT count(*) FROM rooms').pluck().get()).toBe(0);
  await request(app).delete(`/api/shelves/${second.id}`).expect(404);
});

it('choisit la place des étagères dans la pile, et la garde dans la sauvegarde', async () => {
  const [a, b, c] = [await shelf(), await shelf({ room: 'Chambre' }), await shelf({ room: 'Bureau' })];
  const reorder = (id: number, index: number) => request(app).post(`/api/shelves/${id}/position`).send({ index });
  const labels = async () => (await all()).shelves.map((s) => s.label);
  await reorder(c.id, 0).expect(200);
  expect(await labels()).toEqual(['Bureau', 'Salon', 'Chambre']);
  await reorder(a.id, 99).expect(200);
  expect(await labels()).toEqual(['Bureau', 'Chambre', 'Salon']);
  await reorder(b.id, -1).expect(400);
  await reorder(999, 0).expect(404);
  // Une nouvelle étagère se pose en bas, même dans une pièce déjà connue.
  await shelf({ room: 'Bureau', name: 'Kallax' });
  const order = ['Bureau · Billy', 'Chambre', 'Salon', 'Bureau · Kallax'];
  expect(await labels()).toEqual(order);
  const content = (await request(app).get('/api/export/json').expect(200)).text;
  await request(app).post('/api/import').send({ content, mode: 'replace', dryRun: false }).expect(200);
  expect(await labels()).toEqual(order);
});

it('déplace dans une rangée, entre rangées et hors des étagères', async () => {
  const [top, bottom] = (await shelf()).rows as unknown as [{ id: number }, { id: number }];
  const [a, b, c] = [await add('A', { row: top.id }), await add('B', { row: top.id }), await add('C', { row: top.id })];
  await move(a.id, top.id, 2).expect(200);
  expect(await titles()).toEqual(['B C A', '', '']);
  await move(c.id, bottom.id).expect(200);
  await move(b.id, bottom.id, 99).expect(200);
  expect(await titles()).toEqual(['A', 'C B', '']);
  const copy = (await request(app).get(`/api/copies/${b.id}`)).body as Copy;
  expect(copy.place).toEqual({ rowId: bottom.id, shelf: 'Salon', row: 2, position: 2 });
  await move(c.id, null).expect(200);
  expect(await titles()).toEqual(['A', 'B', 'C']);
  await request(app).delete(`/api/copies/${a.id}`).expect(204);
  await move(b.id, 999).expect(404);
  await move(999, top.id).expect(404);
  expect(await titles()).toEqual(['', 'B', 'C']);
});

it('range un nouvel exemplaire près de son voisin alphabétique', async () => {
  expect((await add('Zéro', { row: 'auto' })).place).toBeNull();
  const [top, bottom] = (await shelf()).rows as unknown as [{ id: number }, { id: number }];
  await add('Balise', { row: 'auto' });
  await add('Le Départ', { row: 'auto' });
  await add('Mirage', { row: bottom.id });
  await add('L’Écho', { row: 'auto' });
  await add('Acier', { row: 'auto' });
  const orbite = await add('Orbite', { row: 'auto' });
  expect(await titles()).toEqual(['Acier Balise Le Départ L’Écho', 'Mirage Orbite', 'Zéro']);
  expect(orbite.place).toMatchObject({ row: 2, position: 2 });
  // Modifier autre chose ne déplace rien ; changer de rangée, si.
  const patch = (body: object) => request(app).patch(`/api/copies/${orbite.id}`).send(body).expect(200);
  expect((await patch({ edition: 'X' })).body.place).toMatchObject({ row: 2, position: 2 });
  expect((await patch({ row: top.id })).body.place).toMatchObject({ row: 1, position: 5 });
  expect((await patch({ row: null })).body.place).toBeNull();
  await request(app).patch(`/api/copies/${orbite.id}`).send({ row: 999 }).expect(404);
});

it('trie de A à Z, répartit, et n’ajoute que ce qui tient', async () => {
  const billy = await shelf();
  const top = billy.rows[0]!.id;
  for (const title of ['Rocky 10', 'Rocky 2', 'Le Bal', 'Écume']) await add(title);
  const { unplaced } = await all();
  for (const c of unplaced) await move(c.id, top).expect(200);
  for (const title of ['Aube', 'Cobalt', 'Zénith']) await add(title);
  const sort = (addUnplaced: boolean) => request(app).post(`/api/shelves/${billy.id}/sort`).send({ addUnplaced }).expect(200);
  await sort(false);
  expect(await titles()).toEqual(['Le Bal Écume', 'Rocky 2 Rocky 10', 'Aube Cobalt Zénith']);
  await sort(true);
  expect(await titles()).toEqual(['Aube Le Bal Cobalt', 'Écume Rocky 2 Rocky 10', 'Zénith']);
  // Trop plein après une réduction : rien ne sort de l'étagère.
  await request(app).put(`/api/shelves/${billy.id}`).send({ room: 'Salon', name: 'Billy', rows: 2, capacity: 2 }).expect(200);
  await sort(true);
  expect(await titles()).toEqual(['Aube Le Bal Cobalt', 'Écume Rocky 2 Rocky 10', 'Zénith']);
});

it('reste rapide avec 1 500 exemplaires', async () => {
  const billy = await shelf({ rows: 12, capacity: 100 });
  db.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1500)
    INSERT INTO films (id, title, sort_title) SELECT i, 'Film ' || i, printf('film %06d', i) FROM n;
    INSERT INTO copies (id, format) SELECT id, 'dvd' FROM films;
    INSERT INTO copy_films (copy_id, film_id) SELECT id, id FROM films;`);
  const start = performance.now();
  await request(app).post(`/api/shelves/${billy.id}/sort`).send({ addUnplaced: true }).expect(200);
  await move(1, billy.rows[5]!.id).expect(200);
  const { shelves, unplaced } = await all();
  expect(performance.now() - start).toBeLessThan(1500);
  expect(shelves[0]!.rows.reduce((n, r) => n + r.copies.length, 0)).toBe(1200);
  expect(unplaced).toHaveLength(300);
});
