import path from 'node:path';
import { isValidEan } from '@kinora/shared';
import { expect, it } from 'vitest';
import { openDatabase } from '../src/db/index.js';
import { RateLimiter } from '../src/services/cache.js';
import { fold, sortTitle } from '../src/text.js';

it('vérifie la clé des codes-barres', () => {
  for (const ok of ['4006381333931', '036000291452', '73513537']) expect(isValidEan(ok)).toBe(true);
  for (const ko of ['4006381333932', '036000291453', '400638133393', '', 'abc', '40063813339311'])
    expect(isValidEan(ko)).toBe(false);
});

it('normalise les textes et les titres de tri', () => {
  expect(fold('  CŒUR  Éternel ')).toBe('coeur eternel');
  expect(sortTitle('L’Été')).toBe('ete');
  expect(sortTitle('Les Fous')).toBe('fous');
  expect(sortTitle('Lestat')).toBe('lestat');
  expect(sortTitle('À bout')).toBe('a bout');
  expect(sortTitle('Le')).toBe('le');
  expect(sortTitle('[REC]')).toBe('rec]');
  expect(['Rocky 10', 'Rocky 2'].map(sortTitle).sort()[0]).toBe(sortTitle('Rocky 2'));
});

it('applique plusieurs limites et les conserve entre deux instances', () => {
  const db = openDatabase(':memory:', path.resolve(import.meta.dirname, '../migrations'));
  let now = 86_400 * 100;
  const limiter = () =>
    new RateLimiter(db, 'ean', [{ max: 2, seconds: 60 }, { max: 3, seconds: 86_400 }], () => now);
  limiter().take();
  limiter().take();
  now += 10;
  expect(() => limiter().take()).toThrow(expect.objectContaining({ status: 429, headers: { 'Retry-After': '50' } }));
  now += 50;
  limiter().take();
  expect(() => limiter().take()).toThrow(expect.objectContaining({ headers: { 'Retry-After': '86340' } }));
  now += 86_400;
  limiter().take();
  db.close();
});
