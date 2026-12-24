import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { audit } from './audit';

test.beforeEach(({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
});

test('prête un boîtier, le retrouve partout, puis note son retour', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /^Quai 13/ }).click();
  await page.getByRole('button', { name: 'Prêter à un ami' }).click();
  await audit(page);
  await page.getByRole('button', { name: 'Noter le prêt' }).click();
  await expect(page.getByText('Indique à qui tu prêtes ce film.')).toBeVisible();
  await page.getByLabel('À qui ?').fill('Sacha');
  await page.getByRole('button', { name: 'Noter le prêt' }).click();
  await expect(page.getByText(/Prêté à Sacha depuis le .*aujourd'hui/)).toBeVisible();
  await audit(page);
  await page.getByRole('link', { name: 'Collection' }).click();
  await expect(page.getByRole('link', { name: /^Quai 13.*prêté à Sacha/ })).toBeVisible();
  await page.getByRole('link', { name: '2 prêtés' }).click();
  await expect(page.getByRole('heading', { name: 'Mes prêts' })).toBeVisible();
  await expect(page.locator('#root').getByText('Chez Alex')).toBeVisible();
  await audit(page);
  await page.getByRole('button', { name: "On me l'a rendu : Quai 13" }).click();
  await expect(page.getByText('« Quai 13 » est revenu.')).toBeVisible();
  await page.getByText('Historique : 1 retour').click();
  await expect(page.getByRole('link', { name: 'Quai 13' })).toBeVisible();
  await audit(page);
});

test('note une envie, la modifie, puis la transforme en exemplaire', async ({ page }) => {
  await page.goto('/envies');
  await expect(page.getByText('Déjà en Blu-ray')).toBeVisible();
  await audit(page);
  await page.getByRole('link', { name: 'Ajouter une envie' }).click();
  await page.getByLabel('Titre du film').fill('phare');
  await page.getByRole('button', { name: /^Le Phare éteint 1998/ }).click();
  await page.getByLabel('Format voulu').selectOption('4K UHD');
  await audit(page);
  await page.getByRole('button', { name: 'Ajouter à mes envies' }).click();
  await expect(page.getByText('« Le Phare éteint » est dans tes envies.')).toBeVisible();
  await page.getByRole('button', { name: 'Modifier : Le Phare éteint' }).click();
  await page.getByLabel('Priorité').selectOption('Très envie');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Le Phare éteint' })).toContainText('Très envie');
  await page.getByRole('link', { name: "Je l'ai trouvé : Le Phare éteint" }).click();
  await expect(page.getByRole('radio', { name: '4K UHD' })).toBeChecked();
  await audit(page);
  await page.getByRole('button', { name: 'Ajouter à ma collection' }).click();
  await expect(page.getByText('« Le Phare éteint » est dans ta collection.')).toBeVisible();
  await page.getByRole('link', { name: 'Envies' }).click();
  await expect(page.getByRole('link', { name: 'Mer de Cendres', exact: true })).toBeVisible();
  await expect(page.getByText('Le Phare éteint')).toHaveCount(0);

  await page.getByRole('link', { name: 'Ajouter une envie' }).click();
  await page.getByText('Saisir le film à la main').click();
  await page.getByLabel('Titre', { exact: true }).fill('Film perdu');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Ajouter à mes envies' }).click();
  await page.getByRole('button', { name: 'Modifier : Film perdu' }).click();
  await page.getByRole('button', { name: 'Retirer de mes envies' }).click();
  await page.getByRole('button', { name: 'Confirmer : retirer cette envie' }).click();
  await expect(page.getByRole('button', { name: 'Modifier : Film perdu' })).toHaveCount(0);

  // La base est commune à tous les fichiers : ils comptent sur neuf exemplaires.
  const { items } = await (await page.request.get('/api/copies?q=phare')).json();
  for (const copy of items) await page.request.delete(`/api/copies/${copy.id}`);
});

test('montre les statistiques, qui mènent à la collection filtrée', async ({ page }) => {
  await page.goto('/statistiques');
  await expect(page.getByRole('heading', { name: 'Formats' })).toBeVisible();
  await audit(page);
  await page.getByRole('link', { name: /^DVD 2/ }).click();
  await expect(page.getByText('2 résultats')).toBeVisible();
});

test('exporte, refuse un mauvais fichier, puis restaure après confirmation', async ({ page }) => {
  await page.goto('/reglages');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter en JSON' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^kinora-.*\.json$/);
  const backup = fs.readFileSync(await file.path());
  const count = JSON.parse(backup.toString()).copies.length;
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter en CSV' }).click()]);
  expect(fs.readFileSync(await csv.path(), 'utf8')).toContain('Nuit Blanche;2019');

  const choose = (name: string, buffer: Buffer) => page.getByLabel('Fichier à importer').setInputFiles({ name, mimeType: 'text/plain', buffer });
  await choose('faux.csv', Buffer.from('Titre;Format\nA;VHS'));
  await expect(page.getByRole('alert')).toContainText('Ligne 2 : format « VHS » inconnu');
  await audit(page);
  // Ancien Excel : pas d'UTF-8.
  await choose('liste.csv', Buffer.from('Titre;Année\nLe Départ élargi;1999', 'latin1'));
  await expect(page.getByText('À importer : 1 exemplaire.')).toBeVisible();
  await page.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(page.getByText('Import terminé : 1 exemplaire.')).toBeVisible();
  await page.goto('/?q=élargi');
  await expect(page.getByRole('link', { name: /Le Départ élargi/ })).toBeVisible();

  await page.goto('/reglages');
  await choose('sauvegarde.json', backup);
  await expect(page.getByText(`${count} exemplaires déjà présents, ignorés.`)).toBeVisible();
  await page.getByLabel('Tout remplacer par cette sauvegarde').click();
  await expect(page.getByText(new RegExp(`À importer : ${count} exemplaires`))).toBeVisible();
  await audit(page);
  await page.getByRole('button', { name: 'Importer', exact: true }).click();
  await audit(page);
  await page.getByRole('button', { name: 'Tout remplacer' }).click();
  await expect(page.getByText(new RegExp(`Import terminé : ${count} exemplaires`))).toBeVisible();
  await page.getByRole('link', { name: 'Collection' }).click();
  await expect(page.getByText(new RegExp(`^${count} exemplaires`))).toBeVisible();
});
