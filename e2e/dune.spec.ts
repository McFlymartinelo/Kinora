import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit.js';

const RESUME = 'Une poignée de rêveurs refuse de croire que la dernière lumière s’est éteinte. '.repeat(3).trim();

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
  await page.addInitScript(() => localStorage.getItem('kinora-theme') === 'galerie' && localStorage.setItem('kinora-theme', 'dune'));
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
          // Le ver se déclare juste après l'ajout du voile, avant cet appel.
          if (classList?.contains('passage')) seen.push(classList.contains('overall') ? 'sable' : 'rafale');
        }
    }).observe(document.body, { childList: true });
  });
const passages = (page: Page) => page.evaluate(() => (window as unknown as { passages: string[] }).passages);
const settled = async (page: Page) => {
  await expect(page.locator('.passage')).toHaveCount(0);
  expect(await page.locator('main').evaluate((el) => el.getAnimations().length)).toBe(0);
};
const cover = (page: Page, name: RegExp) => page.getByRole('main').getByRole('link', { name }).locator('.cover');
const depth = (page: Page, name: RegExp) => cover(page, name).evaluate((el) => getComputedStyle(el.firstElementChild!).translate);

test('Dune : le ver ouvre une fiche, retour à la même place, rafale entre onglets', async ({ page }) => {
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
  expect(await passages(page)).toEqual(['sable', 'sable']);

  // Des appuis rapprochés ne laissent rien derrière eux.
  for (const name of ['Envies', 'Prêts', 'Étagères', 'Collection'])
    await page.getByRole('link', { name, exact: true }).evaluate((el: HTMLElement) => el.click());
  await settled(page);
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  expect((await passages(page)).slice(2)).toContain('rafale');
  await expect(page.locator('.ripple')).toHaveCount(0);
});

test('Dune : les films sortent du sable, un film prêté s’y enfonce', async ({ page }) => {
  await page.goto('/');
  await cover(page, /^Zone Rouge/).scrollIntoViewIfNeeded();
  await expect.poll(() => depth(page, /^Zone Rouge/)).toBe('0px 5%');
  await cover(page, /^Mer de Cendres/).scrollIntoViewIfNeeded();
  await expect.poll(() => depth(page, /^Mer de Cendres/)).toBe('1% 46%');
  await page.goto('/prets');
  await expect(page.locator('.cover[data-loan]')).toHaveCount(1);
});

test('Dune : le soleil descend avec le défilement', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/');
  await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible();
  const dusk = () => page.locator('.page-head').first().evaluate((el) => Number(el.style.getPropertyValue('--soir')));
  expect(await dusk()).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 200));
  await expect.poll(dusk).toBe(1);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(dusk).toBe(0);
});

test('Dune : la Voix dit le résumé et se laisse suivre jusqu’au bout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 });
  await page.goto('/films/2');
  const start = page.getByRole('button', { name: 'Écouter la Voix' });
  const show = page.getByRole('dialog', { name: 'La Voix : Horizon Perdu' });
  await start.click();
  await expect(show).toContainText(RESUME);
  // Le texte dépasse l'écran : il défile avec la Voix, et « Fermer » reste en place.
  await expect.poll(() => show.evaluate((el) => el.scrollTop), { timeout: 12_000 }).toBeGreaterThan(0);
  await expect(show.getByRole('button', { name: 'Fermer' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(show).toHaveCount(0);
  await expect(start).toBeFocused();
});

test('Dune : tout reste fixe et lisible quand les animations sont réduites', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await watchPassages(page);
  expect(await depth(page, /^Zone Rouge/)).toBe('0px 5%');
  await page.getByRole('main').getByRole('link', { name: /^Horizon Perdu/ }).click();
  await page.getByRole('button', { name: 'Écouter la Voix' }).click();
  await expect(page.getByRole('dialog').getByText('Une', { exact: true }).first()).toBeInViewport();
  await audit(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await passages(page)).toEqual([]);
});

test('Dune : une alcôve mène à un autre thème', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.getByRole('radio', { name: 'Dune' })).toBeChecked();
  await expect(page.getByText('Tu es ici')).toBeVisible();
  await page.getByRole('radio', { name: 'Dune' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Terre du Milieu' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dune');
  // Quitter la page pendant que le sable monte annule le changement.
  await page.getByRole('button', { name: 'Rejoindre cette alcôve : Terre du Milieu' }).evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => document.querySelector<HTMLElement>('a[href="/envies"]')!.click(), 100);
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Mes envies' })).toBeVisible();
  await settled(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dune');

  await page.getByRole('link', { name: 'Réglages' }).click();
  await settled(page);
  await page.getByText('Noël', { exact: true }).click();
  await page.getByRole('button', { name: 'Rejoindre cette alcôve : Noël' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'noel');
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeFocused();
  await expect(page.locator('.passage')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Ver des sables' })).toHaveCount(0);
});

test('Dune : chaque effet se coupe, le choix reste, et Galaxie garde les siens', async ({ page }) => {
  await page.goto('/reglages');
  const effect = (name: string) => page.getByRole('switch', { name });
  await page.getByRole('button', { name: 'Brise' }).click();
  await expect(effect('Ver des sables')).not.toBeChecked();
  await expect(effect('Films qui émergent')).toBeChecked();
  await page.getByRole('button', { name: 'Calme plat' }).click();
  await page.reload();
  await expect(effect('Ondes')).not.toBeChecked();
  await expect(page.locator('.wind, .taps')).toHaveCount(0);
  await audit(page);

  await watchPassages(page);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await expect(cover(page, /^Mer de Cendres/)).toBeVisible();
  expect(await depth(page, /^Mer de Cendres/)).toBe('none');
  await cover(page, /^Mer de Cendres/).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mer de Cendres' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Écouter la Voix' })).toHaveCount(0);
  expect(await passages(page)).toEqual([]);

  await page.evaluate(() => localStorage.setItem('kinora-theme', 'galaxie'));
  await page.goto('/reglages');
  await expect(page.getByRole('button', { name: 'Plein régime' })).toHaveAttribute('aria-pressed', 'true');
});

test('Dune : les dunes de genres mènent aux films', async ({ page }) => {
  const genres = ['Drame', 'Action', 'Science-Fiction', 'Documentaire', 'Aventure', 'Fantastique', 'Animation', 'Western'];
  let first = 0;
  let shown = 8;
  await page.route('**/api/stats', async (route) => {
    const response = await route.fetch();
    const stats = await response.json();
    first = stats.genres[0].id;
    // Le cas le plus serré : huit dunes de la plus grande hauteur.
    const all = genres.map((label, i) => ({ id: i ? 900 + i : first, label, count: 12 }));
    await route.fulfill({ response, json: { ...stats, genres: all.slice(0, shown) } });
  });
  for (const width of [320, 1280])
    for (shown of [1, 3, 5, 8]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/statistiques');
      await expect(page.locator('.dune')).toHaveCount(shown);
      if (shown === 8) await audit(page);
      const { overlaps, outside } = await page.locator('.dune').evaluateAll((els) => {
        const frame = document.querySelector('.erg')!.getBoundingClientRect();
        const boxes = els.map((el) => el.getBoundingClientRect());
        // Un demi-pixel d'arrondi entre deux colonnes voisines.
        const touch = (a: DOMRect, b: DOMRect) => a.left + 0.5 < b.right && b.left + 0.5 < a.right && a.top < b.bottom && b.top < a.bottom;
        return {
          overlaps: boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => touch(a, b))).length,
          outside: boxes.filter((b) => b.top < frame.top || b.left < frame.left - 0.5 || b.right > frame.right + 0.5).length,
        };
      });
      expect({ overlaps, outside }).toEqual({ overlaps: 0, outside: 0 });
    }
  await page.getByRole('button', { name: 'Action, 12 films' }).click();
  await expect(page.getByRole('status')).toContainText('Action');
  await page.getByRole('button', { name: 'Drame, 12 films' }).click();
  await page.getByRole('link', { name: 'Voir les films' }).click();
  await expect(page).toHaveURL(new RegExp(`genre=${first}`));
});
