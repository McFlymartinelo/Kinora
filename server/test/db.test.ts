import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CONDITIONS, FORMATS } from '@kinora/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate, openDatabase, schemaVersion, type Db } from '../src/db/index.js';

const MIGRATIONS = path.resolve(import.meta.dirname, '../migrations');
let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinora-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('migrations', () => {
  it('conserve les données à la réouverture', () => {
    const file = path.join(dir, 'sub', 'kinora.db');
    const first = openDatabase(file, MIGRATIONS);
    first.exec("INSERT INTO rooms (name) VALUES ('Salon')");
    first.close();
    const second = openDatabase(file, MIGRATIONS);
    expect(second.prepare('SELECT name FROM rooms').pluck().all()).toEqual(['Salon']);
    expect(schemaVersion(second)).toBe(3);
    second.close();
  });

  it('annule entièrement une migration en échec', () => {
    const migrations = path.join(dir, 'm');
    fs.mkdirSync(migrations);
    fs.writeFileSync(path.join(migrations, '001_a.sql'), 'CREATE TABLE a (x);');
    fs.writeFileSync(path.join(migrations, '002_b.sql'), 'CREATE TABLE b (x); ERREUR;');
    const file = path.join(dir, 'k.db');
    expect(() => openDatabase(file, migrations)).toThrow();
    fs.rmSync(path.join(migrations, '002_b.sql'));
    const db = openDatabase(file, migrations);
    expect(schemaVersion(db)).toBe(1);
    expect(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'b'").get()).toBeUndefined();
    db.close();
  });

  it('refuse une migration modifiée ou disparue', () => {
    const migrations = path.join(dir, 'm');
    fs.mkdirSync(migrations);
    fs.writeFileSync(path.join(migrations, '001_a.sql'), 'CREATE TABLE a (x);');
    fs.writeFileSync(path.join(migrations, '002_b.sql'), 'CREATE TABLE b (x);');
    const db = openDatabase(':memory:', migrations);
    fs.writeFileSync(path.join(migrations, '001_a.sql'), 'CREATE TABLE a (y);');
    expect(() => migrate(db, migrations)).toThrow(/modifiée/);
    fs.writeFileSync(path.join(migrations, '001_a.sql'), 'CREATE TABLE a (x);');
    fs.rmSync(path.join(migrations, '002_b.sql'));
    expect(() => migrate(db, migrations)).toThrow(/plus récente/);
    db.close();
  });
});

describe('schéma', () => {
  let db: Db;
  beforeEach(() => {
    db = openDatabase(':memory:', MIGRATIONS);
    db.exec(`
      INSERT INTO films (id, title, sort_title) VALUES (1, 'Film A', 'film a'), (2, 'Film B', 'film b');
      INSERT INTO rooms (id, name) VALUES (1, 'Salon');
      INSERT INTO shelves (id, room_id, name) VALUES (1, 1, 'Billy');
      INSERT INTO shelf_rows (id, shelf_id, position) VALUES (1, 1, 0);
      INSERT INTO copies (id, format, row_id, position) VALUES (1, 'bluray', 1, 0);
      INSERT INTO copy_films (copy_id, film_id, position) VALUES (1, 1, 0), (1, 2, 1);
    `);
  });
  afterEach(() => db.close());

  it('accepte exactement les formats et états partagés avec le front', () => {
    const insert = db.prepare('INSERT INTO copies (format, condition) VALUES (?, ?)');
    for (const f of FORMATS) for (const c of CONDITIONS) insert.run(f, c);
    expect(() => insert.run('vhs', 'new')).toThrow(/CHECK/);
    expect(() => insert.run('dvd', 'neuf')).toThrow(/CHECK/);
  });

  it("refuse deux prêts en cours pour un exemplaire, mais garde l'historique", () => {
    const lend = db.prepare("INSERT INTO loans (copy_id, borrower, loaned_on) VALUES (1, ?, '2026-01-10')");
    lend.run('Camille');
    expect(() => lend.run('Sacha')).toThrow(/UNIQUE/);
    db.exec("UPDATE loans SET returned_on = '2026-02-01'");
    lend.run('Sacha');
    expect(db.prepare('SELECT count(*) FROM loans').pluck().get()).toBe(2);
  });

  it('supprimer une pièce ne supprime pas les exemplaires rangés dedans', () => {
    db.exec('DELETE FROM rooms');
    expect(db.prepare('SELECT row_id FROM copies WHERE id = 1').get()).toEqual({ row_id: null });
  });

  it('protège un film encore présent dans la collection', () => {
    expect(() => db.exec('DELETE FROM films WHERE id = 1')).toThrow(/FOREIGN KEY/);
    db.exec('DELETE FROM copies; DELETE FROM films WHERE id = 1');
    expect(db.prepare('SELECT count(*) FROM copy_films').pluck().get()).toBe(0);
  });

  it('valide les codes-barres', () => {
    const insert = db.prepare("INSERT INTO copies (format, ean) VALUES ('dvd', ?)");
    insert.run('3700000000000');
    expect(() => insert.run('37000abc00000')).toThrow(/CHECK/);
    expect(() => insert.run('123')).toThrow(/CHECK/);
  });
});
