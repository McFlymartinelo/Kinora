import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit.js';

const RESUME = 'Une poignée de rêveurs refuse de croire que la dernière lumière s’est éteinte. '.repeat(3).trim();

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
  await page.addInitScript(() => localStorage.getItem('kinora-theme') === 'galerie' && localStorage.setItem('kinora-theme', 'salle'));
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
          if (classList?.contains('drape')) titles.push((node as Element).querySelector('.star')!.textContent!);
          if (classList?.contains('passage')) seen.push(classList.contains('overall') ? 'rideau' : 'pellicule');
        }
    }).observe(document.body, { childList: true, subtree: true });
  });
const passages = (page: Page) => page.evaluate(() => (window as unknown as { passages: string[] }).passages);
/** Affiches passées sous le projecteur. */
const titles = (page: Page) => page.evaluate(() => (window as unknown as { titles: string[] }).titles);
const settled = async (page: Page) => {
  await expect(page.locator('.passage')).toHaveCount(0);
  expect(await page.locator('main').evaluate((el) => el.getAnimations().length)).toBe(0);
};
const cover = (page: Page, name: RegExp) => page.getByRole('main').getByRole('link', { name }).locator('.cover');
const ticket = (page: Page, name: RegExp) => cover(page, name).locator('.ticket');

test('Salle obscure : le rideau se lève sur la fiche, retour à la même place, pellicule entre onglets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/?vue=tout');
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
  expect(await passages(page)).toEqual(['rideau', 'rideau']);
  expect(await titles(page)).toEqual(['Horizon Perdu', 'Horizon Perdu']);

  // Des appuis rapprochés ne laissent rien derrière eux.
  for (const name of ['Envies', 'Prêts', 'Étagères', 'Collection'])
    await page.getByRole('link', { name, exact: true }).evaluate((el: HTMLElement) => el.click());
  await settled(page);
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  expect((await passages(page)).slice(2)).toContain('pellicule');
  await expect(page.locator('.torch')).toHaveCount(0);
  expect(await page.locator('main').getAttribute('style')).toBeFalsy();
});

test('Salle obscure : un ticket couvre un film prêté, jusqu’à son retour', async ({ page }) => {
  await page.goto('/?vue=tout');
  await expect(ticket(page, /^Mer de Cendres/)).toHaveCount(1);
  await expect(ticket(page, /^Mer de Cendres/)).not.toHaveAttribute('data-neuf');
  await expect(ticket(page, /^Zone Rouge/)).toHaveCount(0);
  await page.goto('/films/2');
  const card = page.locator('.film-cover .ticket');
  await page.getByRole('button', { name: 'Prêter à un ami' }).click();
  await page.getByLabel('À qui ?').fill('Camille');
  await page.getByRole('dialog').getByRole('button', { name: 'Noter le prêt' }).click();
  await expect(card).toHaveAttribute('data-neuf');
  await expect(card).toContainText('Camille');
  await page.goto('/prets');
  await expect(page.locator('.cover[data-loan] .ticket')).toHaveCount(2);
  await page.getByRole('button', { name: 'On me l\'a rendu : Horizon Perdu' }).click();
  await expect(page.locator('.cover[data-loan] .ticket')).toHaveCount(1);
});

test('Salle obscure : le public s’agite au défilement, sans couvrir les boutons', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  const crowd = page.locator('.crowd');
  await expect(crowd).toBeVisible();
  await expect(crowd).not.toHaveClass(/stirred/);
  const [row, open] = await Promise.all([crowd.boundingBox(), page.getByRole('link', { name: 'Voir la fiche' }).boundingBox()]);
  expect(row!.y).toBeGreaterThanOrEqual(open!.y + open!.height - 1);
  await page.evaluate(() => window.scrollBy(0, 60));
  await expect(crowd).toHaveClass(/stirred/);
  await expect.poll(() => page.locator('main .beam').evaluate((el: HTMLElement) => Math.abs(parseFloat(el.style.rotate)))).toBeGreaterThan(0.2);
  await expect(crowd).not.toHaveClass(/stirred/);
  // Une fois la page immobile, le faisceau revient droit et plus rien ne calcule.
  await expect(page.locator('main .beam')).toHaveCSS('rotate', '0deg', { timeout: 15_000 });
  await audit(page);
});

test('Salle obscure : l’image d’un film garde son affiche, son ticket et le film muet', async ({ page }) => {
  await page.route('**/api/images/**', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><path d="M0 0h16v9H0z" fill="#357"/></svg>' }));
  await page.route(/\/api\/films\/\d+$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), overview: RESUME, backdropPath: '/fond.jpg' } });
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 640 });
    await page.goto('/films/4');
    await expect(page.locator('.film-cover .ticket')).toContainText('Alex');
    await expect(page.locator('.crowd')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Résumé en film muet' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.locator('.cover[data-affiche]').waitFor({ state: 'detached' });
    await audit(page);
  }
});

test('Salle obscure : le film muet finit en texte lisible', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 });
  await page.goto('/films/2');
  const start = page.getByRole('button', { name: 'Résumé en film muet' });
  const show = page.getByRole('dialog', { name: 'Film muet : Horizon Perdu' });
  await start.click();
  await expect(show.locator('.countdown')).toBeVisible();
  await expect(show.locator('.intertitle')).toContainText('Horizon Perdu');
  await expect(show.locator('.intertitle')).toContainText('rêveurs');
  // Le carton tient dans son cadre.
  expect(await show.locator('.intertitle').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
  await expect(show.locator('.silent-reel')).toHaveCount(0, { timeout: 30_000 });
  await expect(show.getByText(RESUME)).toBeInViewport();
  await audit(page);
  await page.keyboard.press('Escape');
  await expect(show).toHaveCount(0);
  await expect(start).toBeFocused();
});

test('Salle obscure : tout reste fixe et lisible quand les animations sont réduites', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/?vue=tout');
  await watchPassages(page);
  await expect(ticket(page, /^Mer de Cendres/)).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: /^Horizon Perdu/ }).click();
  await page.getByRole('button', { name: 'Résumé en film muet' }).click();
  await expect(page.getByRole('dialog').getByText('poignée')).toBeInViewport();
  await audit(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await passages(page)).toEqual([]);
});

test('Salle obscure : un fauteuil du plan de salle mène à un autre thème', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.getByRole('radio', { name: 'Salle obscure' })).toBeChecked();
  await expect(page.getByText('Ton thème actuel')).toBeVisible();
  await page.getByRole('radio', { name: 'Salle obscure' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Vidéoclub' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'salle');
  // Quitter la page pendant que le rideau se ferme annule le changement.
  await page.getByRole('button', { name: 'Prendre cette place : Vidéoclub' }).evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => document.querySelector<HTMLElement>('a[href="/envies"]')!.click(), 100);
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Mes envies' })).toBeVisible();
  await settled(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'salle');

  await page.getByRole('link', { name: 'Réglages' }).click();
  await settled(page);
  await page.locator('.seat').filter({ hasText: 'Terre du Milieu' }).click();
  await page.getByRole('button', { name: 'Prendre cette place : Terre du Milieu' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'terre');
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeFocused();
  await expect(page.locator('.passage')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Lever de rideau' })).toHaveCount(0);
});

test('Salle obscure : chaque effet se coupe, le choix reste, et Dune garde les siens', async ({ page }) => {
  await page.goto('/reglages');
  const effect = (name: string) => page.getByRole('switch', { name });
  await page.getByRole('button', { name: 'Séance calme' }).click();
  await expect(effect('Lever de rideau')).not.toBeChecked();
  await expect(effect('Affiches et tickets')).toBeChecked();
  await page.getByRole('button', { name: 'Relâche' }).click();
  await page.reload();
  await expect(effect('Lampe de l\'ouvreuse')).not.toBeChecked();
  await expect(page.locator('.beam, .crowd, .taps')).toHaveCount(0);
  await audit(page);

  await watchPassages(page);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await expect(page.locator('.crowd')).toHaveCount(0);
  await page.getByRole('link', { name: 'Voir tous mes films' }).click();
  await expect(cover(page, /^Mer de Cendres/)).toBeVisible();
  await expect(page.locator('.ticket')).toHaveCount(0);
  await cover(page, /^Mer de Cendres/).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mer de Cendres' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Résumé en film muet' })).toHaveCount(0);
  expect(await passages(page)).toEqual([]);

  await page.evaluate(() => localStorage.setItem('kinora-theme', 'dune'));
  await page.goto('/reglages');
  await expect(page.getByRole('button', { name: 'Tempête' })).toHaveAttribute('aria-pressed', 'true');
});

test('Salle obscure : les rangées des genres mènent aux films', async ({ page }) => {
  const genres = ['Drame', 'Action', 'Science-Fiction', 'Documentaire', 'Aventure', 'Fantastique', 'Animation', 'Western'];
  let first = 0;
  await page.route('**/api/stats', async (route) => {
    const response = await route.fetch();
    const stats = await response.json();
    first = stats.genres[0].id;
    // Le cas le plus serré : huit rangées pleines.
    await route.fulfill({ response, json: { ...stats, genres: genres.map((label, i) => ({ id: i ? 900 + i : first, label, count: 12 })) } });
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/statistiques');
    await expect(page.locator('.stall')).toHaveCount(8);
    // Une fois le public assis.
    await page.locator('main').evaluate((el) => Promise.all(el.getAnimations({ subtree: true })
      // Le projecteur, lui, ne s'arrête jamais.
      .filter((a) => a.effect!.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
    await audit(page);
    const overlaps = await page.locator('.stall').evaluateAll((els) => {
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
