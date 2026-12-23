import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { audit } from './audit';
import { writeBarcodeVideo } from './barcode-video';

// Chromium lit cette vidéo à la place d'une caméra : tout est réel, sauf l'optique.
const EAN = '3333297313544';
const video = path.join(os.tmpdir(), `kinora-${process.pid}.y4m`);
writeBarcodeVideo(video, EAN);
process.on('exit', () => fs.rmSync(video, { force: true }));
interface Cameras {
  cameras: MediaStreamTrack[];
}
test.use({
  // Le Chromium allégé, utilisé par défaut sans écran, ne gère pas les caméras.
  channel: 'chromium',
  permissions: ['camera'],
  launchOptions: { args: ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`] },
});

test('scanne, confirme, enchaîne, puis reconnaît le même boîtier', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.url())) outside.push(r.url());
  });
  await page.addInitScript(() => {
    const cameras: MediaStreamTrack[] = ((window as unknown as Cameras).cameras = []);
    const media = navigator.mediaDevices;
    const original = media.getUserMedia.bind(media);
    media.getUserMedia = async (constraints) => {
      const stream = await original(constraints);
      cameras.push(...stream.getTracks());
      return stream;
    };
  });
  await page.goto('/');
  await page.getByRole('link', { name: 'Ajouter un film' }).click();
  await expect(page.getByText('Correspondance probable')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('heading', { name: 'Cœur de verre' })).toBeVisible();
  await expect(page.getByText(`EAN ${EAN}`)).toBeVisible();
  await expect(page.getByRole('radio', { name: '4K UHD' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Boîtier Steelbook' })).toBeChecked();
  await expect(page.getByLabel('Zone')).toHaveValue('Toutes');
  await audit(page);
  await page.getByRole('button', { name: 'Ajouter à ma collection' }).click();

  // Le même boîtier est encore devant la caméra : il ne doit pas repartir en boucle.
  await expect(page.getByText('« Cœur de verre » est dans ta collection.')).toBeVisible();
  await expect(page.getByText(/dans le cadre/)).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL('/scanner');
  await audit(page);

  await page.getByRole('link', { name: 'Fermer le scan' }).click();
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  // La caméra a été ouverte deux fois, et elle est bien éteinte.
  await expect.poll(() => page.evaluate(() => (window as unknown as Cameras).cameras.map((t) => t.readyState)))
    .toEqual(['ended', 'ended']);
  await page.getByRole('link', { name: 'Ajouter un film' }).click();
  await expect(page.getByRole('heading', { name: 'Boîtier reconnu' })).toBeVisible();
  await expect(page.getByText('Tu as déjà 1 exemplaire de ce boîtier.')).toBeVisible();
  await page.getByRole('link', { name: "Ce n'est pas le bon film" }).click();
  await expect(page.getByText(/il remplacera celui retenu/)).toBeVisible();
  expect(outside).toEqual([]);

  // La base est commune à tous les fichiers : les étagères comptent sur leur état d'origine.
  const { items } = await (await page.request.get('/api/copies?q=verre')).json();
  for (const copy of items) await page.request.delete(`/api/copies/${copy.id}`);
});
