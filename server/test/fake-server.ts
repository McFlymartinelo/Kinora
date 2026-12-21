/** Kinora complet, avec une base jetable et un faux TMDB. Pour les essais d'interface. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/index.js';
import { createServices } from '../src/services/index.js';
import { FakeTmdb } from './tmdb-fixtures.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinora-fake-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(0));

const db = openDatabase(path.join(dir, 'kinora.db'), path.resolve(import.meta.dirname, '../migrations'));
const services = createServices(db, { DATA_DIR: dir, TMDB_TOKEN: 'faux' }, new FakeTmdb().fetch);
const port = Number(process.env.PORT ?? 3000);
createApp({ db, services, webDir: path.resolve(import.meta.dirname, '../../web/dist'), auth: null }).listen(
  port,
  '127.0.0.1',
  () => console.log(`Faux Kinora sur http://127.0.0.1:${port}`),
);
