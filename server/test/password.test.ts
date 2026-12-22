import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase, type Db } from '../src/db/index.js';
import { passwordAuth } from '../src/middleware/password.js';
import { AccountService } from '../src/services/accounts.js';
import { createServices } from '../src/services/index.js';

const good = { email: 'moi@example.com', password: 'un-mot-de-passe-factice' };
let db: Db;
let dir: string;
let accounts: AccountService;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  db = openDatabase(':memory:', path.resolve(import.meta.dirname, '../migrations'));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinora-web-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<title>Kinora</title>');
  accounts = new AccountService(db);
  await accounts.save(good.email, good.password);
  const services = createServices(db, { DATA_DIR: dir, TMDB_TOKEN: '' });
  app = createApp({ db, services, webDir: dir, auth: null, password: passwordAuth(accounts, { secureCookie: true }) });
});
afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const logIn = (body: object = good, ip = '192.0.2.1') => request(app).post('/api/login').set('CF-Connecting-IP', ip).send(body);
const cookieOf = async () => (await logIn().expect(204)).headers['set-cookie']![0]!;

describe('connexion par mot de passe', () => {
  it('protège l’API mais sert la page de connexion', async () => {
    await request(app).get('/se-connecter').expect(200);
    for (const url of ['/api/me', '/api/copies', '/api/export/json', '/API/copies', '/api/images/w342/a.jpg']) {
      const res = await request(app).get(url).expect(401);
      expect(res.body.error.code).toBe('login_required');
    }
    await request(app).post('/api/import').send({}).expect(401);
  });

  it('ouvre une session avec un cookie protégé, puis la ferme', async () => {
    const cookie = await cookieOf();
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Lax/);
    const me = await request(app).get('/api/me').set('Cookie', cookie).expect(200);
    expect(me.body).toEqual({ email: good.email, account: true });
    await request(app).post('/api/logout').set('Cookie', cookie).expect(204);
    await request(app).get('/api/me').set('Cookie', cookie).expect(401);
  });

  it('répond pareil pour une adresse inconnue et un mauvais mot de passe', async () => {
    const wrong = await logIn({ ...good, password: 'faux' }).expect(401);
    const unknown = await logIn({ ...good, email: 'autre@example.com' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('bloque après cinq échecs, sans gêner les autres visiteurs', async () => {
    for (let i = 0; i < 5; i++) await logIn({ ...good, password: 'faux' }).expect(401);
    const res = await logIn().expect(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    await logIn(good, '192.0.2.2').expect(204);
  });

  it('ferme les sessions quand le mot de passe change, et refuse un mot de passe court', async () => {
    const cookie = await cookieOf();
    expect(await accounts.save(good.email, 'un-autre-mot-de-passe')).toBe('updated');
    await request(app).get('/api/me').set('Cookie', cookie).expect(401);
    await expect(accounts.save(good.email, 'court')).rejects.toThrow('trop court');
  });

  it('refuse une connexion lancée depuis un autre site', async () => {
    await logIn().set('Sec-Fetch-Site', 'cross-site').expect(403);
  });
});
