import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit.js';

const RESUME = 'Une poignée de rêveurs refuse de croire que la dernière lumière s’est éteinte. '.repeat(3).trim();

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
  await page.addInitScript(() => localStorage.getItem('kinora-theme') === 'galerie' && localStorage.setItem('kinora-theme', 'bibliotheque'));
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
    const titles: string[] = ((window as unknown as { titles: string[] }).titles = []);
    new MutationObserver((records) => {
      for (const { addedNodes } of records)
        for (const node of addedNodes) {
          const { classList } = node as Element;
          if (classList?.contains('secret')) titles.push((node as Element).querySelector('.tome b')!.textContent!);
          if (classList?.contains('passage')) seen.push(classList.contains('overall') ? 'passage' : 'fiches');
        }
    }).observe(document.body, { childList: true, subtree: true });
  });
const passages = (page: Page) => page.evaluate(() => (window as unknown as { passages: string[] }).passages);
/** Titres écrits sur les livres tirés. */
const titles = (page: Page) => page.evaluate(() => (window as unknown as { titles: string[] }).titles);
const settled = async (page: Page) => {
  await expect(page.locator('.passage')).toHaveCount(0);
  expect(await page.locator('main').evaluate((el) => el.getAnimations().length)).toBe(0);
};
const cover = (page: Page, name: RegExp) => page.getByRole('main').getByRole('link', { name }).locator('.cover');
const ghost = (page: Page, name: RegExp) => cover(page, name).locator('.ghost');

test('Bibliothèque : un passage secret ouvre la fiche, retour à la même place, fiches entre onglets', async ({ page }) => {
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
  expect(await passages(page)).toEqual(['passage', 'passage']);
  expect(await titles(page)).toEqual(['Horizon Perdu', 'Horizon Perdu']);

  // Des appuis rapprochés ne laissent rien derrière eux.
  for (const name of ['Envies', 'Prêts', 'Étagères', 'Collection'])
    await page.getByRole('link', { name, exact: true }).evaluate((el: HTMLElement) => el.click());
  await settled(page);
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  expect((await passages(page)).slice(2)).toContain('fiches');
  await expect(page.locator('.seal')).toHaveCount(0);
  expect(await page.locator('main').getAttribute('style')).toBeFalsy();
});

test('Bibliothèque : un carton remplace un film prêté, jusqu’à son retour', async ({ page }) => {
  await page.goto('/');
  await expect(ghost(page, /^Mer de Cendres/)).toHaveCount(1);
  await expect(ghost(page, /^Mer de Cendres/)).not.toHaveAttribute('data-neuf');
  await expect(ghost(page, /^Zone Rouge/)).toHaveCount(0);
  await page.goto('/films/2');
  const card = page.locator('.film-cover .ghost');
  await page.getByRole('button', { name: 'Prêter à un ami' }).click();
  await page.getByLabel('À qui ?').fill('Camille');
  await page.getByRole('dialog').getByRole('button', { name: 'Noter le prêt' }).click();
  await expect(card).toHaveAttribute('data-neuf');
  await expect(card).toContainText('Camille');
  await page.goto('/prets');
  await expect(page.locator('.cover[data-loan] .ghost')).toHaveCount(2);
  await page.getByRole('button', { name: 'On me l\'a rendu : Horizon Perdu' }).click();
  await expect(page.locator('.cover[data-loan] .ghost')).toHaveCount(1);
});

test('Bibliothèque : la lampe se balance et le chat se réveille au défilement', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/');
  await expect(cover(page, /^Mer de Cendres/)).toBeVisible();
  const cat = page.locator('.page-head .cat');
  await expect(cat).not.toHaveClass(/awake/);
  // Le chat dort sous la recherche, sans la couvrir.
  const [asleep, search] = await Promise.all([cat.boundingBox(), page.getByRole('searchbox').boundingBox()]);
  expect(asleep!.y).toBeGreaterThanOrEqual(search!.y + search!.height - 1);
  await page.evaluate(() => window.scrollBy(0, 60));
  await expect(cat).toHaveClass(/awake/);
  await expect.poll(() => page.locator('.lamp').evaluate((el: HTMLElement) => Math.abs(parseFloat(el.style.rotate)))).toBeGreaterThan(0.2);
  await expect(cat).not.toHaveClass(/awake/);
  // La poussière flotte sur tout l'écran.
  const lit = await page.locator('.dust').evaluate((el: HTMLCanvasElement) =>
    el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data.filter((v, i) => i % 4 === 3 && v > 80).length);
  expect(lit).toBeGreaterThan(300);
});

test('Bibliothèque : le résumé tapé à la machine finit en page lisible', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 });
  await page.goto('/films/2');
  const start = page.getByRole('button', { name: 'Taper le résumé à la machine' });
  const show = page.getByRole('dialog', { name: 'À la machine : Horizon Perdu' });
  await start.click();
  await expect(show.locator('.sr-only')).toHaveText(RESUME);
  // La ligne en cours reste visible, au-dessus de la machine.
  await expect.poll(() => show.locator('.typed').count()).toBeGreaterThan(40);
  const [letter, machine] = await Promise.all([show.locator('.typed').last().boundingBox(), show.locator('.machine').boundingBox()]);
  expect(letter!.y).toBeGreaterThan(0);
  expect(letter!.y + letter!.height).toBeLessThan(machine!.y + machine!.height * 0.2);
  expect(letter!.x).toBeGreaterThanOrEqual(0);
  expect(letter!.x).toBeLessThan(320);
  await expect(show.locator('.machine')).toHaveCount(0, { timeout: 25_000 });
  await expect(show.getByText(RESUME)).toBeInViewport();
  await audit(page);
  await page.keyboard.press('Escape');
  await expect(show).toHaveCount(0);
  await expect(start).toBeFocused();
});

test('Bibliothèque : tout reste fixe et lisible quand les animations sont réduites', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await watchPassages(page);
  await expect(ghost(page, /^Mer de Cendres/)).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: /^Horizon Perdu/ }).click();
  await page.getByRole('button', { name: 'Taper le résumé à la machine' }).click();
  await expect(page.getByRole('dialog').getByText('poignée')).toBeInViewport();
  await audit(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await passages(page)).toEqual([]);
});

test('Bibliothèque : un tiroir du meuble mène à un autre thème', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.getByRole('radio', { name: 'Bibliothèque' })).toBeChecked();
  await expect(page.getByText('Ton thème actuel')).toBeVisible();
  await page.getByRole('radio', { name: 'Bibliothèque' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Galaxie lointaine' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'bibliotheque');
  // Quitter la page pendant que les rayonnages se ferment annule le changement.
  await page.getByRole('button', { name: 'Choisir cette fiche : Galaxie lointaine' }).evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => document.querySelector<HTMLElement>('a[href="/envies"]')!.click(), 100);
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Mes envies' })).toBeVisible();
  await settled(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'bibliotheque');

  await page.getByRole('link', { name: 'Réglages' }).click();
  await settled(page);
  await page.locator('.drawer').filter({ hasText: 'Terre du Milieu' }).click();
  await page.getByRole('button', { name: 'Choisir cette fiche : Terre du Milieu' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'terre');
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeFocused();
  await expect(page.locator('.passage')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Passage secret' })).toHaveCount(0);
});

test('Bibliothèque : chaque effet se coupe, le choix reste, et Dune garde les siens', async ({ page }) => {
  await page.goto('/reglages');
  const effect = (name: string) => page.getByRole('switch', { name });
  await page.getByRole('button', { name: 'Lecture calme' }).click();
  await expect(effect('Passage secret')).not.toBeChecked();
  await expect(effect('Livres et fantômes')).toBeChecked();
  await page.getByRole('button', { name: 'Silence' }).click();
  await page.reload();
  await expect(effect('Coup de cachet')).not.toBeChecked();
  await expect(page.locator('.lamp, .cat, .dust, .taps')).toHaveCount(0);
  await audit(page);

  await watchPassages(page);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await expect(cover(page, /^Mer de Cendres/)).toBeVisible();
  await expect(page.locator('.ghost')).toHaveCount(0);
  await cover(page, /^Mer de Cendres/).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mer de Cendres' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Taper le résumé à la machine' })).toHaveCount(0);
  expect(await passages(page)).toEqual([]);

  await page.evaluate(() => localStorage.setItem('kinora-theme', 'dune'));
  await page.goto('/reglages');
  await expect(page.getByRole('button', { name: 'Tempête' })).toHaveAttribute('aria-pressed', 'true');
});

test('Bibliothèque : les livres des genres mènent aux films', async ({ page }) => {
  const genres = ['Drame', 'Action', 'Science-Fiction', 'Documentaire', 'Aventure', 'Fantastique', 'Animation', 'Western'];
  let first = 0;
  await page.route('**/api/stats', async (route) => {
    const response = await route.fetch();
    const stats = await response.json();
    first = stats.genres[0].id;
    // Le cas le plus serré : huit livres de la plus grande taille.
    await route.fulfill({ response, json: { ...stats, genres: genres.map((label, i) => ({ id: i ? 900 + i : first, label, count: 12 })) } });
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/statistiques');
    await expect(page.locator('.book')).toHaveCount(8);
    // Une fois les livres rangés.
    await page.locator('main').evaluate((el) => Promise.all(el.getAnimations({ subtree: true })
      // Le chat, lui, ne s'arrête jamais.
      .filter((a) => a.effect!.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
    await audit(page);
    const overlaps = await page.locator('.book').evaluateAll((els) => {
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
