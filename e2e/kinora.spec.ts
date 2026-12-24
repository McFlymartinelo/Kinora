import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit';


test.beforeEach(({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
});

const grid = (page: Page) => page.getByRole('main').getByRole('list').getByRole('link');

test('filtre, cherche, trie, et retrouve tout après une fiche', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('9 exemplaires · 4 en 4K UHD')).toBeVisible();
  await expect(grid(page)).toHaveCount(9);
  await audit(page);

  await page.getByRole('button', { name: 'DVD' }).click();
  await expect(grid(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Steelbook' }).click();
  await expect(grid(page)).toHaveCount(1);
  await expect(grid(page)).toHaveAccessibleName('Nuit Blanche 2019, 4K UHD, Steelbook');
  await page.getByRole('button', { name: 'Tous' }).click();
  await page.getByRole('combobox', { name: 'Genre' }).selectOption({ label: 'Thriller (2)' });
  await expect(page.getByText('2 résultats')).toBeVisible();
  await page.getByRole('combobox', { name: 'Trier par' }).selectOption('Titre');
  await page.getByRole('searchbox').fill('riviere');
  await expect(grid(page).first()).toHaveAccessibleName(/^Nuit Blanche/);

  await grid(page).nth(1).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Les Veilleurs' })).toBeFocused();
  await page.getByRole('link', { name: 'Retour' }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('riviere');
  await expect(page.getByRole('combobox', { name: 'Trier par' })).toHaveValue('titre');
  await expect(grid(page)).toHaveCount(2);

  await page.getByRole('searchbox').fill('introuvable');
  await expect(page.getByText('Aucun exemplaire ne correspond.')).toBeVisible();
  await page.getByRole('button', { name: 'Effacer les filtres' }).click();
  await expect(grid(page)).toHaveCount(9);
});

test('garde tous les choix, même très rapprochés', async ({ page }) => {
  await page.goto('/');
  await expect(grid(page)).toHaveCount(9);
  // Trois changements dans la même tâche : aucun rendu n'a lieu entre eux.
  await page.evaluate(() => {
    const change = (label: string, pick: (o: HTMLOptionElement) => boolean) => {
      const select = document.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
      select.value = [...select.options].find(pick)!.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Blu-ray')!.click();
    change('Genre', (o) => o.text.startsWith('Thriller'));
    change('Trier par', (o) => o.text === 'Titre');
  });
  await expect(grid(page)).toHaveCount(1);
  await expect(grid(page)).toHaveAccessibleName(/^Les Veilleurs/);
  await expect(page).toHaveURL(/filtre=bluray.*tri=titre/);

  await page.getByRole('searchbox').fill('veil');
  await expect(page).toHaveURL(/q=veil/);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(grid(page)).toHaveCount(9);
  await expect(page).toHaveURL('/');
});

test('retrouve la position de défilement', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/');
  await expect(grid(page)).toHaveCount(9);
  await grid(page).last().scrollIntoViewIfNeeded();
  // Sans la molette : son élan continuerait sur la fiche et la décalerait de quelques pixels.
  await page.evaluate(() => window.scrollBy(0, 400));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  await page.waitForTimeout(200);
  const before = await page.evaluate(() => scrollY);
  await grid(page).nth(7).click();
  await expect(page.getByText('Mon exemplaire')).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(before);
});

test('ajoute un coffret, ouvre la fiche, modifie puis supprime', async ({ page }) => {
  await page.goto('/ajouter');
  await page.getByRole('searchbox').fill('phare');
  await page.getByRole('link', { name: /Le Phare éteint 1998/ }).click();
  await expect(page.getByText('De Zoé Réal')).toBeVisible();
  await page.getByRole('button', { name: /coffret/ }).click();
  await page.getByRole('searchbox').fill('phare');
  await expect(page.getByRole('button', { name: /Le Phare éteint 1998/ })).toBeDisabled();
  await audit(page);
  await page.getByRole('button', { name: /Le Phare éteint 2/ }).click();
  await page.getByLabel('Titre du coffret').fill('Intégrale du Phare');
  await page.getByText('4K UHD', { exact: true }).click();
  await page.getByText('Plus de détails').click();
  await page.getByLabel('Image').fill('2160p · HDR10');
  await audit(page);
  await page.getByRole('button', { name: 'Ajouter à ma collection' }).click();
  await expect(page.getByText('« Intégrale du Phare » est dans ta collection.')).toBeVisible();

  await page.getByRole('link', { name: /^Intégrale du Phare .*coffret de 2 films/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Le Phare éteint' })).toBeVisible();
  for (const text of ['7,8 /10', '-12', '2160p · HDR10', 'Premier Rôle', 'Toutes zones'])
    await expect(page.getByText(text).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Le Phare éteint 2', exact: true })).toBeVisible();
  await audit(page);

  // YouTube n'est contacté qu'à la demande.
  await page.route('https://www.youtube-nocookie.com/**', (r) => r.fulfill({ contentType: 'text/html', body: 'lecteur' }));
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.getByRole('button', { name: 'Bande-annonce' }).click();
  await expect(page.frameLocator('iframe').getByText('lecteur')).toBeVisible();

  await page.getByRole('link', { name: 'Modifier : Mon exemplaire' }).click();
  await expect(page.getByLabel('Titre du coffret')).toHaveValue('Intégrale du Phare');
  await page.getByRole('button', { name: 'Retirer Le Phare éteint 2' }).click();
  await page.getByLabel('Titre du coffret').fill('');
  await page.getByLabel('Édition').fill('Simple');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Simple', { exact: true })).toBeVisible();
  await expect(page.getByText('2160p · HDR10')).toBeVisible();
  await expect(page.getByText(/Coffret/)).toHaveCount(0);

  await page.getByRole('link', { name: "Modifier l'exemplaire" }).click();
  await page.getByRole('button', { name: 'Supprimer cet exemplaire' }).click();
  await audit(page);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: 'Supprimer cet exemplaire' }).click();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByText('« Le Phare éteint » a été supprimé.')).toBeVisible();
  await expect(grid(page)).toHaveCount(9);
});

test('modifie une fiche manuelle, puis la relie à TMDB', async ({ page }) => {
  await page.goto('/ajouter/manuel?titre=Coeur');
  await page.getByRole('button', { name: 'Ajouter à ma collection' }).click();
  await page.getByRole('link', { name: 'Coeur Blu-ray' }).click();
  await page.getByRole('link', { name: 'Modifier la fiche du film' }).click();
  await page.getByLabel('Année').fill('12');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByLabel('Année')).toBeFocused();
  await audit(page);
  await page.getByLabel('Année').fill('1999');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('1999')).toBeVisible();
  await page.getByRole('link', { name: 'Relier à TMDB' }).click();
  await page.getByRole('searchbox').fill('cœur');
  await page.getByRole('button', { name: /Cœur de verre/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Cœur de verre' })).toBeVisible();
  await page.getByRole('button', { name: 'Actualiser depuis TMDB' }).click();
  await expect(page.getByRole('button', { name: 'Actualiser depuis TMDB' })).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);

  // La base est partagée : on la rend comme on l'a trouvée.
  await page.getByRole('link', { name: "Modifier l'exemplaire" }).click();
  await page.getByRole('button', { name: 'Supprimer cet exemplaire' }).click();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByText('« Cœur de verre » a été supprimé.')).toBeVisible();
});

test('reste lisible sur un très petit écran', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const url of ['/', '/films/1', '/exemplaires/1', '/prets', '/envies', '/envies/ajouter', '/envies/1/achete', '/statistiques', '/etageres', '/etageres?boitier=1', '/etageres/3d', '/scanner', '/ajouter', '/ajouter/manuel', '/reglages', '/nulle-part']) {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await audit(page);
  }
  await page.goto('/films/99999');
  await expect(page.getByRole('alert')).toContainText('Film introuvable');
});

test("s'installe et laisse la connexion au réseau", async ({ page, context }) => {
  await page.goto('/');
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).status()).toBe(200);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // Sans ce passage par le réseau, une session Access expirée bloquerait l'application installée.
  const response = await page.goto('/connexion?retour=/reglages');
  expect(response!.request().redirectedFrom()?.url()).toContain('/connexion');
  await expect(page).toHaveURL('/reglages');

  await context.setOffline(true);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  await expect(page.getByRole('alert').first()).toContainText('Serveur injoignable');
  await context.setOffline(false);
});

test('sans caméra, le code se tape à la main', async ({ page }) => {
  await page.goto('/scanner');
  await expect(page.getByRole('alert')).toBeVisible();
  await audit(page);
  const code = page.getByLabel(/Tape ses chiffres/);
  await code.fill('123');
  await page.getByRole('button', { name: 'Chercher' }).click();
  await expect(page.getByText(/Code invalide/)).toBeVisible();
  await expect(code).toBeFocused();

  // Code inconnu : il suit la recherche par titre jusqu'à l'enregistrement.
  await code.fill('7351 3537');
  await page.getByRole('button', { name: 'Chercher' }).click();
  await expect(page.getByText("Ce code n'est pas référencé.", { exact: false })).toBeVisible();
  await audit(page);
  await page.getByRole('searchbox').fill('phare');
  await page.getByRole('link', { name: /Le Phare éteint 2/ }).click();
  await expect(page.getByText('EAN 73513537')).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter à ma collection' }).click();
  await expect(page.getByText('« Le Phare éteint 2 » est dans ta collection.')).toBeVisible();

  await page.getByLabel(/Tape ses chiffres/).fill('73513537');
  await page.getByRole('button', { name: 'Chercher' }).click();
  await expect(page.getByText('Tu as déjà 1 exemplaire de ce boîtier.')).toBeVisible();
  await audit(page);
  await page.getByRole('link', { name: 'Voir la fiche' }).click();
  await page.getByRole('link', { name: "Modifier l'exemplaire" }).click();
  await page.getByRole('button', { name: 'Supprimer cet exemplaire' }).click();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByText('a été supprimé')).toBeVisible();
});
