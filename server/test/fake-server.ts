/** Kinora complet, avec une base jetable et un faux TMDB. Pour les essais d'interface. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/index.js';
import { passwordAuth } from '../src/middleware/password.js';
import { AccountService } from '../src/services/accounts.js';
import { createServices } from '../src/services/index.js';
import { FakeTmdb } from './tmdb-fixtures.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinora-fake-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(0));

const db = openDatabase(path.join(dir, 'kinora.db'), path.resolve(import.meta.dirname, '../migrations'));
const services = createServices(db, { DATA_DIR: dir, TMDB_TOKEN: 'faux' }, new FakeTmdb().fetch);
// Collection fictive de la maquette.
const DEMO = [
  ['Nuit Blanche', 2019, 'uhd4k', 'Camille Rivière', 'Thriller'],
  ['Horizon Perdu', 2016, 'bluray', 'Camille Rivière', 'Drame'],
  ['Le Dernier Convoi', 2021, 'uhd4k', 'Inès Boyer', 'Guerre'],
  ['Mer de Cendres', 2012, 'bluray', 'Théo Lambert', 'Aventure'],
  ['Les Veilleurs', 2018, 'bluray', 'Camille Rivière', 'Thriller'],
  ['Zone Rouge', 2023, 'uhd4k', 'Inès Boyer', 'Action'],
  ['Orbite 9', 2020, 'uhd4k', 'Théo Lambert', 'Science-fiction'],
  ['Silence Radio', 2017, 'dvd', 'Élise Marchand', 'Drame'],
  ['Quai 13', 2009, 'dvd', 'Camille Rivière', 'Policier'],
] as const;
for (const [title, year, format, director, genre] of DEMO)
  await services.copies.create({
    format,
    isSteelbook: title === 'Nuit Blanche',
    edition: title === 'Nuit Blanche' ? 'Steelbook collector' : null,
    films: [{ manual: { title, year, directors: [director], genres: [genre] } }],
  });

// « Chambre » reste vide, et deux boîtiers attendent d'être rangés.
const salon = services.shelves.create({ room: 'Salon', name: 'Étagère 1', rows: 3, capacity: 13 });
services.shelves.create({ room: 'Chambre', name: 'Étagère 1', rows: 2, capacity: 30 });
services.shelves.sort(salon, true);
for (const copy of services.shelves.all().shelves[0]!.rows[2]!.copies.slice(-2))
  services.shelves.move({ copyId: copy.id, rowId: null, index: 0 });

const [, , , cendres] = services.copies.everything();
services.loans.create({ copyId: cendres!.id, borrower: 'Alex', loanedOn: '2025-11-02' });
await services.wishlist.create({ film: { filmId: cendres!.films[0]!.id }, format: 'uhd4k', priority: 1, notes: 'Édition limitée' });
await services.wishlist.create({ film: { manual: { title: 'La Dune blanche', year: 1987 } }, format: null, priority: 3 });

// DEMO_LOGIN=1 : essai de la page de connexion avec un compte factice.
let password;
if (process.env.DEMO_LOGIN) {
  const accounts = new AccountService(db);
  await accounts.save('demo@example.com', 'demo-seulement-1234');
  password = passwordAuth(accounts, { secureCookie: false });
}

const port = Number(process.env.PORT ?? 3000);
createApp({ db, services, webDir: path.resolve(import.meta.dirname, '../../web/dist'), auth: null, password }).listen(
  port,
  '127.0.0.1',
  () => console.log(`Faux Kinora sur http://127.0.0.1:${port}`),
);
