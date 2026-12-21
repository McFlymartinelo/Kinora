import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { fold, sortTitle } from '../text.js';

export type Db = Database.Database;

export function openDatabase(file: string, migrationsDir: string): Db {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  try {
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    db.pragma('busy_timeout = 5000');
    // Utilisables dans les requêtes, mais pas dans le schéma : un autre outil ne les connaît pas.
    for (const [name, fn] of Object.entries({ fold, sort_title: sortTitle }))
      db.function(name, { deterministic: true }, (v: unknown) => (typeof v === 'string' ? fn(v) : null));
    migrate(db, migrationsDir);
    return db;
  } catch (err) {
    db.close();
    throw err;
  }
}

/**
 * Applique les fichiers NNN_nom.sql dans l'ordre, chacun dans sa transaction.
 * Une migration déjà appliquée ne doit plus changer : son empreinte est vérifiée.
 */
export function migrate(db: Db, dir: string): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    checksum TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  ) STRICT`);
  const applied = new Map(
    (
      db.prepare('SELECT version, checksum FROM schema_migrations').all() as {
        version: number;
        checksum: string;
      }[]
    ).map((r) => [r.version, r.checksum]),
  );

  const files = fs.readdirSync(dir).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
  if (files.length === 0) throw new Error(`Aucune migration trouvée dans ${dir}`);
  const versions = files.map((f) => Number(f.slice(0, 3)));
  if (new Set(versions).size !== versions.length) throw new Error('Numéro de migration en double');
  for (const version of applied.keys()) {
    if (!versions.includes(version))
      throw new Error(`La base est plus récente que l'application (migration ${version} inconnue)`);
  }

  for (const [i, name] of files.entries()) {
    const version = versions[i]!;
    const sql = fs.readFileSync(path.join(dir, name), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const known = applied.get(version);
    if (known === checksum) continue;
    if (known) throw new Error(`La migration ${name} a été modifiée après son application`);
    db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version, name, checksum) VALUES (?, ?, ?)').run(
        version,
        name,
        checksum,
      );
    })();
  }
}

export function schemaVersion(db: Db): number {
  return db.prepare('SELECT max(version) FROM schema_migrations').pluck().get() as number;
}
