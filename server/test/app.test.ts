import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { openDatabase, type Db } from '../src/db/index.js';
import { cloudflareAccess } from '../src/middleware/auth.js';
import { createServices, type Services } from '../src/services/index.js';

const access = {
  ACCESS_TEAM_DOMAIN: 'equipe.cloudflareaccess.com',
  ACCESS_AUD: 'aud-kinora',
  ACCESS_ALLOWED_EMAILS: ['moi@example.com'],
};
let db: Db;
let services: Services;
let webDir: string;
let key: CryptoKey;
let otherKey: CryptoKey;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  db = openDatabase(':memory:', path.resolve(import.meta.dirname, '../migrations'));
  webDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinora-web-'));
  fs.writeFileSync(path.join(webDir, 'index.html'), '<title>Kinora</title>');
  services = createServices(db, { DATA_DIR: webDir, TMDB_TOKEN: '' });
  const pair = await generateKeyPair('RS256');
  key = pair.privateKey;
  otherKey = (await generateKeyPair('RS256')).privateKey;
  const jwks = { keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' }] };
  app = createApp({ db, services, webDir, auth: cloudflareAccess(access, createLocalJWKSet(jwks)) });
});
afterAll(() => {
  db.close();
  fs.rmSync(webDir, { recursive: true, force: true });
});

interface TokenOptions { email?: string; aud?: string; iss?: string; exp?: string | number; key?: CryptoKey }
function token(o: TokenOptions = {}) {
  return new SignJWT({ email: o.email ?? 'moi@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(o.iss ?? `https://${access.ACCESS_TEAM_DOMAIN}`)
    .setAudience(o.aud ?? access.ACCESS_AUD)
    .setExpirationTime(o.exp ?? '1h')
    .sign(o.key ?? key);
}
const get = (url: string, jwt?: string) => {
  const r = request(app).get(url);
  return jwt ? r.set('Cf-Access-Jwt-Assertion', jwt) : r;
};

describe('accès', () => {
  it('laisse public le seul contrôle de santé', async () => {
    const res = await get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', schemaVersion: 3 });
    await get('/api/me').expect(401);
    await get('/').expect(401);
  });

  it('accepte un jeton Access valide', async () => {
    const res = await get('/api/me', await token({ email: 'Moi@Example.com' })).expect(200);
    expect(res.body).toEqual({ email: 'Moi@Example.com' });
  });

  it.each([
    ['mauvaise audience', { aud: 'autre-app' }],
    ['mauvais émetteur', { iss: 'https://pirate.cloudflareaccess.com' }],
    ['expiré', { exp: 1_000_000_000 }],
  ])('refuse un jeton : %s', async (_nom, options) => {
    await get('/api/me', await token(options)).expect(401);
  });

  it('refuse une mauvaise signature et un jeton illisible', async () => {
    await get('/api/me', await token({ key: otherKey })).expect(401);
    await get('/api/me', 'nimporte.quoi.ici').expect(401);
    await get('/api/me', 'abc').expect(401);
  });

  it('refuse une adresse non autorisée', async () => {
    await get('/api/me', await token({ email: 'autre@example.com' })).expect(403);
  });

  it('reste fermé si les clés Cloudflare sont injoignables', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const down = createApp({
      db,
      services,
      webDir,
      auth: cloudflareAccess(access, () => Promise.reject(new TypeError('fetch failed'))),
    });
    await request(down).get('/api/me').set('Cf-Access-Jwt-Assertion', await token()).expect(503);
    log.mockRestore();
  });
});

describe('application', () => {
  it('sert le front et ses routes, mais répond 404 en JSON sur une API inconnue', async () => {
    const jwt = await token();
    expect((await get('/films/12', jwt).expect(200)).text).toContain('Kinora');
    expect((await get('/api/inconnu', jwt).expect(404)).body.error.code).toBe('not_found');
    await get('/assets/absent.js', jwt).expect(404);
  });

  it('laisse publics les icônes et le manifeste, et rien de plus', async () => {
    fs.mkdirSync(path.join(webDir, 'icons'));
    fs.writeFileSync(path.join(webDir, 'icons', 'a.png'), 'x');
    fs.writeFileSync(path.join(webDir, 'manifest.webmanifest'), '{}');
    await get('/icons/a.png').expect(200);
    await get('/manifest.webmanifest').expect(200);
    await get('/icons/..%2Findex.html').expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
    await get('/icons/absente.png').expect(404);
  });

  it('revient à la page demandée après connexion, jamais sur un autre site', async () => {
    const jwt = await token();
    await get('/connexion?retour=/').expect(401);
    const back = async (to: string) =>
      (await get(`/connexion?retour=${encodeURIComponent(to)}`, jwt).expect(302)).headers.location;
    expect(await back('/films/3?q=a')).toBe('/films/3?q=a');
    for (const bad of ['//pirate.example', '/\\pirate.example', 'https://pirate.example', '/a\nb', ''])
      expect(await back(bad)).toBe('/');
  });

  it('refuse les écritures venant d’un autre site et le JSON invalide', async () => {
    const jwt = await token();
    const post = () => request(app).post('/api/x').set('Cf-Access-Jwt-Assertion', jwt);
    expect((await post().set('Sec-Fetch-Site', 'cross-site').expect(403)).body.error.code).toBe('cross_site');
    await post().set('Sec-Fetch-Site', 'same-origin').expect(404);
    await post().type('json').send('{').expect(400);
  });
});

describe('configuration', () => {
  const env = {
    ACCESS_TEAM_DOMAIN: access.ACCESS_TEAM_DOMAIN,
    ACCESS_AUD: 'x',
    ACCESS_ALLOWED_EMAILS: ' Moi@Example.com , b@example.com ',
  };
  it('normalise les adresses autorisées', () => {
    expect(loadConfig(env).ACCESS_ALLOWED_EMAILS).toEqual(['moi@example.com', 'b@example.com']);
  });
  it('refuse de démarrer sans protection complète', () => {
    expect(() => loadConfig({})).toThrow(/ACCESS_TEAM_DOMAIN[\s\S]*ACCESS_AUD[\s\S]*ACCESS_ALLOWED_EMAILS/);
    expect(() => loadConfig({ AUTH_MODE: 'none', NODE_ENV: 'production' })).toThrow(/interdit/);
    expect(loadConfig({ AUTH_MODE: 'none' }).AUTH_MODE).toBe('none');
  });
});
