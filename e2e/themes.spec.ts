import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit.js';

const PAGES = ['/', '/films/1', '/films/4', '/etageres?boitier=1', '/envies', '/prets', '/statistiques', '/reglages', '/ajouter/manuel'];

/** Les essais partent de Galerie claire : on y choisit une salle sur le plan, puis on y entre. */
async function choose(page: Page, theme: string, label: string) {
  await page.goto('/reglages');
  await page.getByRole('radio', { name: label }).check();
  if (theme !== 'galerie') await page.getByRole('button', { name: `Entrer dans cette salle : ${label}` }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.locator('.passage')).toHaveCount(0);
}

for (const [theme, label] of [
  ['salle', 'Salle obscure'], ['videoclub', 'Vidéoclub'], ['galerie', 'Galerie claire'], ['bibliotheque', 'Bibliothèque'],
  ['galaxie', 'Galaxie lointaine'], ['noel', 'Noël'], ['dune', 'Dune'], ['terre', 'Terre du Milieu'],
] as const)
  test(`${label} : choix gardé, écrans accessibles et sans débordement`, async ({ page }) => {
    test.setTimeout(60_000);
    await choose(page, theme, label);
    await page.reload();
    await expect(page.getByRole('radio', { name: label })).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      for (const url of PAGES) {
        await page.goto(url);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.waitForLoadState('networkidle');
        await audit(page);
      }
    }
  });

test('Salle obscure : vitrine, puis grille et recherche', async ({ page }) => {
  await choose(page, 'salle', 'Salle obscure');
  await page.goto('/');
  const hero = page.getByRole('region', { name: 'Dernier ajout' });
  await expect(hero).toBeVisible();
  await expect(page.getByRole('region', { name: 'En 4K UHD' }).getByRole('link')).toHaveCount(4);

  await hero.getByRole('button', { name: 'Prêter' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Annuler' }).click();

  const search = page.getByRole('searchbox');
  await search.fill('horizon');
  await expect(page.getByText('1 résultat')).toBeVisible();
  await expect(hero).toHaveCount(0);
  await search.fill('');
  await expect(hero).toBeVisible();

  await page.getByRole('link', { name: 'Voir tous mes films' }).click();
  await expect(page.getByRole('button', { name: 'Tous', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(9);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await expect(hero).toBeVisible();
});
