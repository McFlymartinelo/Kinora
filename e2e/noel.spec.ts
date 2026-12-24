import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit.js';

const RESUME = 'Une poignée de rêveurs refuse de croire que la dernière lumière s’est éteinte. '.repeat(3).trim();

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
  await page.addInitScript(() => localStorage.getItem('kinora-theme') === 'galerie' && localStorage.setItem('kinora-theme', 'noel'));
  // Les films de démonstration n'ont pas de résumé.
  await page.route(/\/api\/films\/\d+$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), overview: RESUME } });
  });
});

/** Retient les transitions jouées, trop brèves pour être attrapées à coup sûr. */
const watchPassages = (page: Page) =>
  page.evaluate(() => {
    const seen: string[] = ((window as unknown as { passages: string[] }).passages = []);
    new MutationObserver((records) => {
      for (const { addedNodes } of records)
        for (const node of addedNodes) {
          const { classList } = node as Element;
          if (classList?.contains('passage')) seen.push(classList.contains('overall') ? 'cadeau' : 'traineau');
        }
    }).observe(document.body, { childList: true });
  });
const passages = (page: Page) => page.evaluate(() => (window as unknown as { passages: string[] }).passages);
const settled = async (page: Page) => {
  await expect(page.locator('.passage')).toHaveCount(0);
  expect(await page.locator('main').evaluate((el) => el.getAnimations().length)).toBe(0);
};
const cover = (page: Page, name: RegExp) => page.getByRole('main').getByRole('link', { name }).locator('.cover');
const pack = (page: Page, name: RegExp) => cover(page, name).locator('.pack');

test('Noël : un cadeau s’ouvre sur la fiche, retour à la même place, traîneau entre onglets', async ({ page }) => {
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
  expect(await passages(page)).toEqual(['cadeau', 'cadeau']);

  // Des appuis rapprochés ne laissent rien derrière eux.
  for (const name of ['Envies', 'Prêts', 'Étagères', 'Collection'])
    await page.getByRole('link', { name, exact: true }).evaluate((el: HTMLElement) => el.click());
  await settled(page);
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  expect((await passages(page)).slice(2)).toContain('traineau');
  await expect(page.locator('.crystal')).toHaveCount(0);
});

test('Noël : prêter un film l’emballe, le rendre le déballe', async ({ page }) => {
  await page.goto('/');
  await expect(pack(page, /^Mer de Cendres/)).toHaveCount(1);
  await expect(pack(page, /^Mer de Cendres/)).not.toHaveAttribute('data-neuf');
  await expect(pack(page, /^Zone Rouge/)).toHaveCount(0);
  await page.goto('/films/2');
  const wrapped = page.locator('.film-cover .pack');
  await page.getByRole('button', { name: 'Prêter à un ami' }).click();
  await page.getByLabel('À qui ?').fill('Camille');
  await page.getByRole('dialog').getByRole('button', { name: 'Noter le prêt' }).click();
  await expect(wrapped).toHaveAttribute('data-neuf');
  await page.goto('/prets');
  await expect(page.locator('.cover[data-loan] .pack')).toHaveCount(2);
  await page.getByRole('button', { name: 'On me l\'a rendu : Horizon Perdu' }).click();
  await expect(page.locator('.cover[data-loan] .pack')).toHaveCount(1);
});

test('Noël : la neige s’entasse sur la navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/');
  const nav = (await page.getByRole('navigation', { name: 'Navigation principale' }).boundingBox())!;
  // Au ras de la navigation, toute la largeur est blanche ; plus haut, la page reste visible.
  const filled = (y: number) => page.locator('.snow').evaluate((el: HTMLCanvasElement, top) => {
    const ratio = el.width / window.innerWidth;
    const { data } = el.getContext('2d')!.getImageData(0, Math.round(top * ratio), el.width, 1);
    return data.filter((v, i) => i % 4 === 3 && v > 250).length / el.width;
  }, y);
  await expect.poll(() => filled(nav.y - 2)).toBeGreaterThan(0.9);
  expect(await filled(nav.y - 40)).toBeLessThan(0.1);
});

test('Noël : la veillée se raconte et se laisse suivre', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 });
  await page.goto('/films/2');
  const start = page.getByRole('button', { name: 'Raconter au coin du feu' });
  const show = page.getByRole('dialog', { name: 'La veillée : Horizon Perdu' });
  await start.click();
  await expect(show).toContainText(RESUME);
  // Le texte dépasse l'écran : il défile avec le récit, et « Fermer » reste en place.
  await expect.poll(() => show.locator('.vigil-text').evaluate((el) => el.scrollTop), { timeout: 12_000 }).toBeGreaterThan(0);
  await expect(show.getByRole('button', { name: 'Fermer' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(show).toHaveCount(0);
  await expect(start).toBeFocused();
});

test('Noël : tout reste fixe et lisible quand les animations sont réduites', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await watchPassages(page);
  await expect(pack(page, /^Mer de Cendres/)).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: /^Horizon Perdu/ }).click();
  await page.getByRole('button', { name: 'Raconter au coin du feu' }).click();
  await expect(page.getByRole('dialog').getByText('poignée').first()).toBeInViewport();
  await audit(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await passages(page)).toEqual([]);
});

test('Noël : une fenêtre de la maison mène à un autre thème', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.getByRole('radio', { name: 'Noël' })).toBeChecked();
  await expect(page.getByText('Tu es ici')).toBeVisible();
  await page.getByRole('radio', { name: 'Noël' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Dune' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'noel');
  // Quitter la page pendant que le paquet se ferme annule le changement.
  await page.getByRole('button', { name: 'Entrer par cette fenêtre : Dune' }).evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => document.querySelector<HTMLElement>('a[href="/envies"]')!.click(), 100);
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Mes envies' })).toBeVisible();
  await settled(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'noel');

  await page.getByRole('link', { name: 'Réglages' }).click();
  await settled(page);
  await page.getByText('Terre du Milieu', { exact: true }).click();
  await page.getByRole('button', { name: 'Entrer par cette fenêtre : Terre du Milieu' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'terre');
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeFocused();
  await expect(page.locator('.passage')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Cadeau à ouvrir' })).toHaveCount(0);
});

test('Noël : chaque effet se coupe, le choix reste, et Dune garde les siens', async ({ page }) => {
  await page.goto('/reglages');
  const effect = (name: string) => page.getByRole('switch', { name });
  await page.getByRole('button', { name: 'Flânerie' }).click();
  await expect(effect('Cadeau à ouvrir')).not.toBeChecked();
  await expect(effect('Neige et papier cadeau')).toBeChecked();
  await page.getByRole('button', { name: 'Douce nuit' }).click();
  await page.reload();
  await expect(effect('Cristal de glace')).not.toBeChecked();
  await expect(page.locator('.snow, .taps')).toHaveCount(0);
  await audit(page);

  await watchPassages(page);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await expect(cover(page, /^Mer de Cendres/)).toBeVisible();
  await expect(page.locator('.pack')).toHaveCount(0);
  await cover(page, /^Mer de Cendres/).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mer de Cendres' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Raconter au coin du feu' })).toHaveCount(0);
  expect(await passages(page)).toEqual([]);

  await page.evaluate(() => localStorage.setItem('kinora-theme', 'dune'));
  await page.goto('/reglages');
  await expect(page.getByRole('button', { name: 'Tempête' })).toHaveAttribute('aria-pressed', 'true');
});

test('Noël : le sapin des genres mène aux films', async ({ page }) => {
  const genres = ['Drame', 'Action', 'Science-Fiction', 'Documentaire', 'Aventure', 'Fantastique', 'Animation', 'Western'];
  let first = 0;
  await page.route('**/api/stats', async (route) => {
    const response = await route.fetch();
    const stats = await response.json();
    first = stats.genres[0].id;
    // Le cas le plus serré : huit boules de la plus grande taille.
    await route.fulfill({ response, json: { ...stats, genres: genres.map((label, i) => ({ id: i ? 900 + i : first, label, count: 12 })) } });
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/statistiques');
    await expect(page.locator('.bauble-spot')).toHaveCount(8);
    await audit(page);
    const overlaps = await page.locator('.bauble-spot, .bauble-name').evaluateAll((els) => {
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
