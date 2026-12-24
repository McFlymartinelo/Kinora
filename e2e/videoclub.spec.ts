import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit.js';

const RESUME = 'Une poignée de rêveurs refuse de croire que la dernière lumière s’est éteinte. '.repeat(3).trim();

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
  await page.addInitScript(() => localStorage.getItem('kinora-theme') === 'galerie' && localStorage.setItem('kinora-theme', 'videoclub'));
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
          if (classList?.contains('deck')) titles.push((node as Element).querySelector('.cassette b')!.textContent!);
          if (classList?.contains('passage')) seen.push(classList.contains('overall') ? 'cassette' : 'rembobinage');
        }
    }).observe(document.body, { childList: true, subtree: true });
  });
const passages = (page: Page) => page.evaluate(() => (window as unknown as { passages: string[] }).passages);
/** Titres écrits sur les cassettes. */
const titles = (page: Page) => page.evaluate(() => (window as unknown as { titles: string[] }).titles);
const settled = async (page: Page) => {
  await expect(page.locator('.passage')).toHaveCount(0);
  expect(await page.locator('main').evaluate((el) => el.getAnimations().length)).toBe(0);
};
const cover = (page: Page, name: RegExp) => page.getByRole('main').getByRole('link', { name }).locator('.cover');
const stamp = (page: Page, name: RegExp) => cover(page, name).locator('.stamped');

test('Vidéoclub : une cassette ouvre la fiche, retour à la même place, rembobinage entre onglets', async ({ page }) => {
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
  expect(await passages(page)).toEqual(['cassette', 'cassette']);
  expect(await titles(page)).toEqual(['Horizon Perdu', 'Horizon Perdu']);

  // Des appuis rapprochés ne laissent rien derrière eux.
  for (const name of ['Envies', 'Prêts', 'Étagères', 'Collection'])
    await page.getByRole('link', { name, exact: true }).evaluate((el: HTMLElement) => el.click());
  await settled(page);
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  expect((await passages(page)).slice(2)).toContain('rembobinage');
  await expect(page.locator('.pop, .confetti')).toHaveCount(0);
  expect(await page.locator('main').getAttribute('style')).toBeFalsy();
});

test('Vidéoclub : prêter un film le tamponne, le rendre efface le tampon', async ({ page }) => {
  await page.goto('/');
  await expect(stamp(page, /^Mer de Cendres/)).toHaveCount(1);
  await expect(stamp(page, /^Mer de Cendres/)).not.toHaveAttribute('data-neuf');
  await expect(stamp(page, /^Zone Rouge/)).toHaveCount(0);
  await page.goto('/films/2');
  const stamped = page.locator('.film-cover .stamped');
  await page.getByRole('button', { name: 'Prêter à un ami' }).click();
  await page.getByLabel('À qui ?').fill('Camille');
  await page.getByRole('dialog').getByRole('button', { name: 'Noter le prêt' }).click();
  await expect(stamped).toHaveAttribute('data-neuf');
  await page.goto('/prets');
  await expect(page.locator('.cover[data-loan] .stamped')).toHaveCount(2);
  await page.getByRole('button', { name: 'On me l\'a rendu : Horizon Perdu' }).click();
  await expect(page.locator('.cover[data-loan] .stamped')).toHaveCount(1);
});

test('Vidéoclub : l’enseigne suit le bandeau jaune', async ({ page }) => {
  for (const [width, place] of [[390, '.page-head'], [1280, '.app-nav']] as const) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/envies');
    const lit = page.locator('.sign .lit:visible').last();
    await expect(lit).toHaveCount(1);
    const [bulbs, band] = await Promise.all([lit.boundingBox(), page.locator(place).boundingBox()]);
    expect(Math.abs(bulbs!.y + bulbs!.height - band!.y - band!.height)).toBeLessThan(1);
    expect(bulbs!.width).toBe(width);
    // Les ampoules sur les bords ne font pas défiler la page de côté.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('Vidéoclub : le résumé en bande-annonce finit sur le texte entier', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 });
  await page.goto('/films/2');
  const start = page.getByRole('button', { name: 'Résumé en bande-annonce' });
  const show = page.getByRole('dialog', { name: 'Résumé en bande-annonce : Horizon Perdu' });
  await start.click();
  await expect(show).toContainText(RESUME.slice(0, 60));
  await expect(show.locator('.leader')).toHaveText('3');
  // Chaque carton tient dans l'écran.
  await expect(show.locator('.card')).toBeVisible();
  for (let i = 0; i < 4; i++) {
    const box = (await show.locator('.card > span').evaluate((el: HTMLElement) => ({ w: el.offsetWidth, h: el.offsetHeight })))!;
    expect(box.w).toBeLessThanOrEqual(320);
    expect(box.h).toBeLessThanOrEqual(420);
    await page.waitForTimeout(820);
  }
  // On accélère : le film s'efface tout seul à la fin.
  await expect(async () => {
    await page.evaluate(() => document.getAnimations().forEach((a) => {
      const slam = (a as CSSAnimation).animationName?.startsWith('claque');
      if (slam) a.finish();
    }));
    await expect(show.locator('.reel')).toHaveCount(0, { timeout: 50 });
  }).toPass({ timeout: 10_000, intervals: [50] });
  await expect(show.getByRole('heading', { name: 'Horizon Perdu' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(show).toHaveCount(0);
  await expect(start).toBeFocused();
});

test('Vidéoclub : tout reste fixe et lisible quand les animations sont réduites', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await watchPassages(page);
  await expect(stamp(page, /^Mer de Cendres/)).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: /^Horizon Perdu/ }).click();
  await page.getByRole('button', { name: 'Résumé en bande-annonce' }).click();
  await expect(page.getByRole('dialog').getByText('poignée')).toBeInViewport();
  await audit(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await passages(page)).toEqual([]);
});

test('Vidéoclub : une chaîne de la télécommande mène à un autre thème', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.getByRole('radio', { name: 'Vidéoclub' })).toBeChecked();
  await expect(page.getByText('Tu regardes cette chaîne')).toBeVisible();
  await page.getByRole('radio', { name: 'Vidéoclub' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Galerie claire' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'videoclub');
  // Quitter la page pendant que le lecteur se ferme annule le changement.
  await page.getByRole('button', { name: 'Passer sur cette chaîne : Galerie claire' }).evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => document.querySelector<HTMLElement>('a[href="/envies"]')!.click(), 100);
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Mes envies' })).toBeVisible();
  await settled(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'videoclub');

  await page.getByRole('link', { name: 'Réglages' }).click();
  await settled(page);
  await page.locator('.channel').filter({ hasText: 'Terre du Milieu' }).click();
  await page.getByRole('button', { name: 'Passer sur cette chaîne : Terre du Milieu' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'terre');
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeFocused();
  await expect(page.locator('.passage')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Cassette dans le lecteur' })).toHaveCount(0);
});

test('Vidéoclub : chaque effet se coupe, le choix reste, et Dune garde les siens', async ({ page }) => {
  await page.goto('/reglages');
  const effect = (name: string) => page.getByRole('switch', { name });
  await page.getByRole('button', { name: 'Séance calme' }).click();
  await expect(effect('Cassette dans le lecteur')).not.toBeChecked();
  await expect(effect('Boîtiers et tampon')).toBeChecked();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.reload();
  await expect(effect('Pop')).not.toBeChecked();
  await expect(page.locator('.sign, .taps')).toHaveCount(0);
  await audit(page);

  await watchPassages(page);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await expect(cover(page, /^Mer de Cendres/)).toBeVisible();
  await expect(page.locator('.stamped')).toHaveCount(0);
  await cover(page, /^Mer de Cendres/).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mer de Cendres' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Résumé en bande-annonce' })).toHaveCount(0);
  expect(await passages(page)).toEqual([]);

  await page.evaluate(() => localStorage.setItem('kinora-theme', 'dune'));
  await page.goto('/reglages');
  await expect(page.getByRole('button', { name: 'Tempête' })).toHaveAttribute('aria-pressed', 'true');
});

test('Vidéoclub : la pile des genres mène aux films', async ({ page }) => {
  const genres = ['Drame', 'Action', 'Science-Fiction', 'Documentaire', 'Aventure', 'Fantastique', 'Animation', 'Western'];
  let first = 0;
  await page.route('**/api/stats', async (route) => {
    const response = await route.fetch();
    const stats = await response.json();
    first = stats.genres[0].id;
    // Le cas le plus serré : huit cassettes de la plus grande taille.
    await route.fulfill({ response, json: { ...stats, genres: genres.map((label, i) => ({ id: i ? 900 + i : first, label, count: 12 })) } });
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/statistiques');
    await expect(page.locator('.spine')).toHaveCount(8);
    // Une fois la pile tombée.
    await page.locator('.pile').evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    await audit(page);
    const overlaps = await page.locator('.spine').evaluateAll((els) => {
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
