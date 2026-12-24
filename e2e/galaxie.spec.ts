import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit.js';

const RESUME = 'Une poignée de rêveurs refuse de croire que la dernière lumière s’est éteinte. '.repeat(3).trim();

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
  await page.addInitScript(() => localStorage.setItem('kinora-theme', 'galaxie'));
  // Les films de démonstration n'ont pas de résumé.
  await page.route(/\/api\/films\/\d+$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), overview: RESUME } });
  });
});

/** Retient les transitions jouées, trop brèves pour être attrapées à coup sûr. */
const watchPassages = (page: Page) =>
  page.evaluate(() => {
    const seen = ((window as unknown as { passages: number[] }).passages = []) as number[];
    new MutationObserver((records) => {
      for (const { addedNodes } of records)
        for (const node of addedNodes) if ((node as Element).className === 'passage') seen.push(document.querySelectorAll('.passage').length);
    }).observe(document.body, { childList: true });
  });
const passages = (page: Page) => page.evaluate(() => (window as unknown as { passages: number[] }).passages);
const settled = async (page: Page) => {
  await expect(page.locator('.passage')).toHaveCount(0);
  expect(await page.locator('main').evaluate((el) => el.getAnimations().length)).toBe(0);
};

test('Galaxie : saut vers une fiche, retour à la même place, volet entre onglets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/');
  await watchPassages(page);
  const tile = page.getByRole('main').getByRole('link', { name: /^Horizon Perdu/ });
  await tile.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 150));
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await tile.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Horizon Perdu' })).toBeFocused();
  await settled(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole('link', { name: 'Retour' }).click();
  await expect(tile).toBeVisible();
  await settled(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  expect(await passages(page)).toEqual([1, 1]);

  // Des appuis rapprochés ne laissent aucune copie derrière eux.
  for (const name of ['Envies', 'Prêts', 'Étagères', 'Collection'])
    await page.getByRole('link', { name, exact: true }).evaluate((el: HTMLElement) => el.click());
  await settled(page);
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  expect(Math.max(...(await passages(page)))).toBe(1);
  expect((await passages(page)).length).toBeGreaterThan(2);
});

test('Galaxie : sabre éteint et hologramme pour un film prêté', async ({ page }) => {
  await page.goto('/');
  const cover = (name: RegExp) => page.getByRole('main').getByRole('link', { name }).locator('.cover');
  await expect(cover(/^Mer de Cendres/).locator('.hologram')).toHaveCount(1);
  await expect(cover(/^Zone Rouge/).locator('.hologram')).toHaveCount(0);
  const blade = (name: RegExp) => cover(name).evaluate((el) => getComputedStyle(el, '::after').scale);
  await cover(/^Zone Rouge/).scrollIntoViewIfNeeded();
  await expect.poll(() => blade(/^Zone Rouge/)).toBe('none');
  expect(await blade(/^Mer de Cendres/)).toBe('0 1');
  await page.goto('/prets');
  await expect(page.locator('.hologram')).toHaveCount(1);
});

test('Galaxie : le résumé défile en générique, que l’on peut passer', async ({ page }) => {
  await page.goto('/films/2');
  const start = page.getByRole('button', { name: 'Lancer le générique' });
  const show = page.getByRole('dialog', { name: 'Générique de Horizon Perdu' });
  await start.click();
  await expect(show.getByText(RESUME)).toBeAttached();
  await expect(page.getByRole('link', { name: 'Collection' })).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(show).toHaveCount(0);
  await expect(start).toBeFocused();
  await start.click();
  await show.getByRole('button', { name: 'Passer' }).click();
  await expect(show).toHaveCount(0);
});

test('Galaxie : tout reste fixe et lisible quand les animations sont réduites', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await watchPassages(page);
  await page.getByRole('main').getByRole('link', { name: /^Horizon Perdu/ }).click();
  await page.getByRole('button', { name: 'Lancer le générique' }).click();
  await expect(page.getByRole('dialog').getByText(RESUME)).toBeInViewport();
  await audit(page);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).length)).toBe(0);
  expect(await passages(page)).toEqual([]);
});

test('Galaxie : le cockpit mène à un autre thème', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.getByRole('radio', { name: 'Galaxie lointaine' })).toBeChecked();
  await expect(page.getByText('Tu es ici')).toBeVisible();
  await page.getByRole('button', { name: 'Thème suivant' }).click();
  await expect(page.getByRole('radio', { name: 'Noël' })).toBeChecked();
  // Au clavier, comme tout groupe de choix.
  await page.getByRole('radio', { name: 'Noël' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Dune' })).toBeChecked();
  // Au doigt : la planète arrêtée au centre est choisie.
  await page.waitForTimeout(700);
  await page.getByRole('radiogroup', { name: 'Thème' }).evaluate((el) => {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    el.scrollLeft = el.scrollWidth;
  });
  await expect(page.getByRole('radio', { name: 'Terre du Milieu' })).toBeChecked();
  await page.getByRole('button', { name: 'Mettre le cap sur Terre du Milieu' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'terre');
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Terre du Milieu' })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Saut en hyperespace' })).toHaveCount(0);
});

test('Galaxie : chaque effet se coupe, et le choix reste', async ({ page }) => {
  await page.goto('/reglages');
  const effect = (name: string) => page.getByRole('switch', { name });
  await page.getByRole('button', { name: 'Croisière' }).click();
  await expect(effect('Saut en hyperespace')).not.toBeChecked();
  await expect(effect('Hologrammes')).toBeChecked();
  await effect('Hologrammes').uncheck();
  await effect('Générique').uncheck();
  await effect('Sabres animés').uncheck();
  await expect(page.getByRole('button', { name: 'Croisière' })).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(effect('Hologrammes')).not.toBeChecked();
  await expect(effect('Ciel vivant')).toBeChecked();

  await watchPassages(page);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  const loaned = page.getByRole('main').getByRole('link', { name: /^Mer de Cendres/ });
  await expect(loaned).toBeVisible();
  await expect(page.locator('.hologram')).toHaveCount(0);
  await expect(page.locator('[data-sabre]')).toHaveCount(0);
  await loaned.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mer de Cendres' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lancer le générique' })).toHaveCount(0);
  expect(await passages(page)).toEqual([]);
});

test('Galaxie : la carte des genres mène aux films', async ({ page }) => {
  const genres = ['Drame', 'Action', 'Science-Fiction', 'Documentaire', 'Aventure', 'Fantastique', 'Animation', 'Western'];
  let first = 0;
  await page.route('**/api/stats', async (route) => {
    const response = await route.fetch();
    const stats = await response.json();
    first = stats.genres[0].id;
    // Le cas le plus serré : huit planètes de la plus grande taille.
    await route.fulfill({ response, json: { ...stats, genres: genres.map((label, i) => ({ id: i ? 900 + i : first, label, count: 12 })) } });
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/statistiques');
    await expect(page.locator('.world')).toHaveCount(8);
    await audit(page);
    const overlaps = await page.locator('.world-ball, .world-name').evaluateAll((els) => {
      const boxes = els.map((el) => el.getBoundingClientRect());
      return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)).length;
    });
    expect(overlaps).toBe(0);
  }
  await page.getByRole('button', { name: 'Action, 12 films' }).click();
  await expect(page.getByRole('status')).toContainText('Action');
  await page.getByRole('button', { name: 'Drame, 12 films' }).click();
  await page.getByRole('link', { name: 'Voir les films' }).click();
  await expect(page).toHaveURL(new RegExp(`genre=${first}`));
});
