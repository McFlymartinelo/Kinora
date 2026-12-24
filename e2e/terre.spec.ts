import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit.js';

const RESUME = 'Une poignée de rêveurs refuse de croire que la dernière lumière s’est éteinte. '.repeat(3).trim();

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
  await page.addInitScript(() => localStorage.getItem('kinora-theme') === 'galerie' && localStorage.setItem('kinora-theme', 'terre'));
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
          if (classList?.contains('passage')) seen.push(classList.contains('overall') ? 'porte' : 'page');
        }
    }).observe(document.body, { childList: true });
  });
const passages = (page: Page) => page.evaluate(() => (window as unknown as { passages: string[] }).passages);
const settled = async (page: Page) => {
  await expect(page.locator('.passage')).toHaveCount(0);
  expect(await page.locator('main').evaluate((el) => el.getAnimations().length)).toBe(0);
};
const cover = (page: Page, name: RegExp) => page.getByRole('main').getByRole('link', { name }).locator('.cover');
const fillet = (page: Page, name: RegExp) => cover(page, name).evaluate((el) => getComputedStyle(el.querySelector('.fillet rect')!).strokeDashoffset);
const fade = (page: Page, name: RegExp) => cover(page, name).evaluate((el) => getComputedStyle(el.firstElementChild!).opacity);

test('Terre du Milieu : la porte ouvre une fiche, retour à la même place, page tournée entre onglets', async ({ page }) => {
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
  expect(await passages(page)).toEqual(['porte', 'porte']);

  // Des appuis rapprochés ne laissent rien derrière eux.
  for (const name of ['Envies', 'Prêts', 'Étagères', 'Collection'])
    await page.getByRole('link', { name, exact: true }).evaluate((el: HTMLElement) => el.click());
  await settled(page);
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  expect((await passages(page)).slice(2)).toContain('page');
  await expect(page.locator('.gold-ring')).toHaveCount(0);
});

test('Terre du Milieu : le filet d’or se trace, un film prêté s’efface', async ({ page }) => {
  await page.goto('/');
  await cover(page, /^Zone Rouge/).scrollIntoViewIfNeeded();
  await expect.poll(() => fillet(page, /^Zone Rouge/)).toBe('0px');
  await expect.poll(() => fade(page, /^Mer de Cendres/)).toBe('0.5');
  expect(await fade(page, /^Zone Rouge/)).toBe('1');
  await page.goto('/prets');
  await expect(page.locator('.cover[data-loan] .fillet')).toHaveCount(1);
});

test('Terre du Milieu : les feux s’allument avec le défilement', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/');
  await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible();
  // Largeur de chaque feu, éteint quand elle est nulle.
  const lit = () => page.locator('.page-head').first().evaluate((el) =>
    getComputedStyle(el, '::after').backgroundSize.split(',').filter((size) => parseFloat(size) > 0).length);
  expect(await lit()).toBe(1);
  await page.evaluate(() => window.scrollTo(0, 200));
  await expect.poll(lit).toBe(4);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(lit).toBe(1);
});

test('Terre du Milieu : le Conte s’écrit et se laisse suivre', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 });
  await page.goto('/films/2');
  const start = page.getByRole('button', { name: 'Lire le Conte' });
  const show = page.getByRole('dialog', { name: 'Le Conte : Horizon Perdu' });
  await start.click();
  await expect(show).toContainText(RESUME);
  // Le texte dépasse l'écran : il défile avec la Voix, et « Fermer » reste en place.
  await expect.poll(() => show.locator('.sheet').evaluate((el) => el.scrollTop), { timeout: 12_000 }).toBeGreaterThan(0);
  await expect(show.getByRole('button', { name: 'Fermer' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(show).toHaveCount(0);
  await expect(start).toBeFocused();
});

test('Terre du Milieu : tout reste fixe et lisible quand les animations sont réduites', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await watchPassages(page);
  expect(await fillet(page, /^Zone Rouge/)).toBe('0px');
  await page.getByRole('main').getByRole('link', { name: /^Horizon Perdu/ }).click();
  await page.getByRole('button', { name: 'Lire le Conte' }).click();
  await expect(page.getByRole('dialog').getByText('poignée').first()).toBeInViewport();
  await audit(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await passages(page)).toEqual([]);
});

test('Terre du Milieu : la carte mène à un autre thème', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.getByRole('radio', { name: 'Terre du Milieu' })).toBeChecked();
  await expect(page.getByText('Tu es ici')).toBeVisible();
  await expect(page.locator('.route')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Terre du Milieu' }).focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('radio', { name: 'Dune' })).toBeChecked();
  await expect(page.locator('.route')).toHaveCount(1);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'terre');
  // Quitter la page pendant que la porte se dessine annule le changement.
  await page.getByRole('button', { name: 'Prendre la route : Dune' }).evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => document.querySelector<HTMLElement>('a[href="/envies"]')!.click(), 100);
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Mes envies' })).toBeVisible();
  await settled(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'terre');

  await page.getByRole('link', { name: 'Réglages' }).click();
  await settled(page);
  await page.getByText('Noël', { exact: true }).click();
  await page.getByRole('button', { name: 'Prendre la route : Noël' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'noel');
  // La porte garde ses styles pendant qu'elle s'ouvre sur l'autre thème.
  expect(await page.locator('.leaf').first().evaluate((el) => getComputedStyle(el).position)).toBe('absolute');
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeFocused();
  await expect(page.locator('.passage')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Porte de pierre' })).toHaveCount(0);
});

test('Terre du Milieu : chaque effet se coupe, le choix reste, et Dune garde les siens', async ({ page }) => {
  await page.goto('/reglages');
  const effect = (name: string) => page.getByRole('switch', { name });
  await page.getByRole('button', { name: 'Promenade' }).click();
  await expect(effect('Porte de pierre')).not.toBeChecked();
  await expect(effect('Reliures et anneau')).toBeChecked();
  await page.getByRole('button', { name: 'Coin du feu' }).click();
  await page.reload();
  await expect(effect('Anneau d\'or')).not.toBeChecked();
  await expect(page.locator('.embers, .taps')).toHaveCount(0);
  await audit(page);

  await watchPassages(page);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await expect(cover(page, /^Mer de Cendres/)).toBeVisible();
  await expect(page.locator('.fillet')).toHaveCount(0);
  expect(await fade(page, /^Mer de Cendres/)).toBe('1');
  await cover(page, /^Mer de Cendres/).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mer de Cendres' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lire le Conte' })).toHaveCount(0);
  expect(await passages(page)).toEqual([]);

  await page.evaluate(() => localStorage.setItem('kinora-theme', 'dune'));
  await page.goto('/reglages');
  await expect(page.getByRole('button', { name: 'Tempête' })).toHaveAttribute('aria-pressed', 'true');
});

test('Terre du Milieu : l’arbre des genres mène aux films', async ({ page }) => {
  const genres = ['Drame', 'Action', 'Science-Fiction', 'Documentaire', 'Aventure', 'Fantastique', 'Animation', 'Western'];
  let first = 0;
  await page.route('**/api/stats', async (route) => {
    const response = await route.fetch();
    const stats = await response.json();
    first = stats.genres[0].id;
    // Le cas le plus serré : huit feuillages de la plus grande taille.
    await route.fulfill({ response, json: { ...stats, genres: genres.map((label, i) => ({ id: i ? 900 + i : first, label, count: 12 })) } });
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/statistiques');
    await expect(page.locator('.bough')).toHaveCount(8);
    await audit(page);
    const overlaps = await page.locator('.bough, .bough-name').evaluateAll((els) => {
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
