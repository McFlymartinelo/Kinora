import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit.js';

const RESUME = 'Une poignée de rêveurs refuse de croire que la dernière lumière s’est éteinte. '.repeat(3).trim();

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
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
          if (classList?.contains('room')) seen.push('salles');
          else if (classList?.contains('wall') && (node as Element).parentElement?.classList.contains('passage')) seen.push('approche');
        }
    }).observe(document.body, { childList: true, subtree: true });
  });
const passages = (page: Page) => page.evaluate(() => (window as unknown as { passages: string[] }).passages);
const settled = async (page: Page) => {
  await expect(page.locator('.passage')).toHaveCount(0);
  expect(await page.locator('main').evaluate((el) => el.getAnimations().length)).toBe(0);
};
const cover = (page: Page, name: RegExp) => page.getByRole('main').getByRole('link', { name }).locator('.cover');
const cartel = (page: Page, name: RegExp) => cover(page, name).locator('.cartel');

test('Galerie claire : on s’approche de l’affiche, retour à la même place, salle suivante entre onglets', async ({ page }) => {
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
  expect(await passages(page)).toEqual(['approche', 'approche']);

  // Des appuis rapprochés ne laissent rien derrière eux.
  for (const name of ['Envies', 'Prêts', 'Étagères', 'Collection'])
    await page.getByRole('link', { name, exact: true }).evaluate((el: HTMLElement) => el.click());
  await settled(page);
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  expect((await passages(page)).slice(2)).toContain('salles');
  await expect(page.locator('.gommette')).toHaveCount(0);
  expect(await page.locator('main').getAttribute('style')).toBeFalsy();
});

test('Galerie claire : un cartel garde la place d’un film prêté, jusqu’à son retour', async ({ page }) => {
  await page.goto('/');
  await expect(cartel(page, /^Mer de Cendres/)).toHaveCount(1);
  await expect(cartel(page, /^Mer de Cendres/)).not.toHaveAttribute('data-neuf');
  await expect(cartel(page, /^Zone Rouge/)).toHaveCount(0);
  await page.goto('/films/2');
  const card = page.locator('.film-cover .cartel');
  await page.getByRole('button', { name: 'Prêter à un ami' }).click();
  await page.getByLabel('À qui ?').fill('Camille');
  await page.getByRole('dialog').getByRole('button', { name: 'Noter le prêt' }).click();
  await expect(card).toHaveAttribute('data-neuf');
  await expect(card).toContainText('Camille');
  await page.goto('/prets');
  await expect(page.locator('.cover[data-loan] .cartel')).toHaveCount(2);
  await page.getByRole('button', { name: 'On me l\'a rendu : Horizon Perdu' }).click();
  await expect(page.locator('.cover[data-loan] .cartel')).toHaveCount(1);
});

test('Galerie claire : l’affiche arrive à sa place, même avant la fiche', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/api\/films\/2$/, async (route) => {
    await held;
    await route.fallback();
  });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await cover(page, /^Horizon Perdu/).waitFor();
    // Une fois les affiches immobiles.
    await expect(page.locator('[data-accrochage="vient"]')).toHaveCount(0);
    await page.getByRole('main').getByRole('link', { name: /^Horizon Perdu/ }).click();
    const spot = await page.evaluate(() => {
      const motion = document.querySelector('.passage main')!.getAnimations().find((a) => a instanceof Animation && a.effect!.getComputedTiming().duration === 820)!;
      motion.pause();
      motion.currentTime = 819.9;
      const { left, top, width: size } = document.querySelector('.passage a[href="/films/2"] .cover')!.getBoundingClientRect();
      motion.play();
      return [left, top, size];
    });
    release();
    await settled(page);
    await expect(page.locator('.film-cover')).toBeVisible();
    await expect(page.locator('[data-accrochage]')).toHaveCount(0);
    const real = await page.locator('.film-cover').evaluate((el) => {
      const { left, top, width: size } = el.getBoundingClientRect();
      return [left, top, size];
    });
    real.forEach((value, i) => expect(Math.abs(value - spot[i]!)).toBeLessThan(2));
  }
});

test('Galerie claire : les visiteurs se retournent au défilement, sans rien couvrir', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  const visitors = page.locator('.visitors');
  await expect(visitors).toBeVisible();
  const [row, search, tabs] = await Promise.all([visitors.boundingBox(), page.getByRole('searchbox').boundingBox(), page.getByRole('group', { name: 'Format' }).boundingBox()]);
  expect(row!.y).toBeGreaterThanOrEqual(search!.y + search!.height - 1);
  expect(tabs!.y).toBeGreaterThanOrEqual(row!.y + row!.height - 1);
  await page.evaluate(() => window.scrollBy(0, 100));
  await expect(visitors).toHaveClass(/awake/);
  await expect(page.locator('main .skylight > i')).toHaveCSS('translate', '35px');
  await expect(visitors).not.toHaveClass(/awake/);
});

test('Galerie claire : l’audioguide avance mot à mot, se met en pause et finit en texte lisible', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 });
  await page.goto('/films/2');
  const start = page.getByRole('button', { name: 'Écouter l\'audioguide' });
  const guide = page.getByRole('dialog', { name: 'Audioguide : Horizon Perdu' });
  await start.click();
  await expect.poll(() => guide.locator('.said').count()).toBeGreaterThan(3);
  await guide.getByRole('button', { name: 'Pause' }).click();
  const read = await guide.locator('.said').count();
  await expect(guide.getByRole('button', { name: 'Reprendre' })).toBeVisible();
  await page.waitForTimeout(700);
  expect(await guide.locator('.said').count()).toBe(read);
  await audit(page);
  await page.clock.install();
  await guide.getByRole('button', { name: 'Reprendre' }).click();
  for (let i = 0; i < 60 && (await guide.getByRole('button', { name: 'Réécouter' }).count()) === 0; i++) await page.clock.runFor(700);
  await expect(guide.getByRole('button', { name: 'Réécouter' })).toBeVisible();
  await expect(guide.locator('.saying')).toHaveCount(0);
  await page.clock.resume();
  await page.keyboard.press('Escape');
  await expect(guide).toHaveCount(0);
  await expect(start).toBeFocused();
});

test('Galerie claire : la voix dit une phrase à la fois, et son absence n’arrête pas le texte', async ({ page }) => {
  // Une fausse voix : elle annonce chaque mot, puis tombe en panne à la troisième phrase.
  await page.addInitScript(() => {
    const lines: string[] = ((window as unknown as { lines: string[] }).lines = []);
    Object.defineProperty(window, 'speechSynthesis', { value: {
      cancel() {},
      speak(line: SpeechSynthesisUtterance) {
        lines.push(line.text);
        if (lines.length === 3) return void setTimeout(() => line.onerror?.(new Event('error') as SpeechSynthesisErrorEvent), 50);
        setTimeout(() => line.onboundary?.({ name: 'word', charIndex: line.text.indexOf('rêveurs') } as SpeechSynthesisEvent), 100);
        setTimeout(() => line.onend?.(new Event('end') as SpeechSynthesisEvent), 700);
      },
    } });
  });
  await page.goto('/films/2');
  await page.getByRole('button', { name: 'Écouter l\'audioguide' }).click();
  const guide = page.getByRole('dialog');
  await guide.getByRole('button', { name: 'Activer la voix' }).click();
  await expect(guide.getByRole('button', { name: 'Couper la voix' })).toBeVisible();
  await expect(guide.locator('.saying')).toHaveText('rêveurs');
  await expect(guide.getByRole('button', { name: 'Voix indisponible' })).toBeDisabled();
  const lines = await page.evaluate(() => (window as unknown as { lines: string[] }).lines);
  expect(lines).toHaveLength(3);
  expect(lines[1]).toBe('Une poignée de rêveurs refuse de croire que la dernière lumière s’est éteinte.');
  const before = await guide.locator('.said').count();
  await expect.poll(() => guide.locator('.said').count()).toBeGreaterThan(before);
});

test('Galerie claire : tout reste fixe et lisible quand les animations sont réduites', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await watchPassages(page);
  await expect(cartel(page, /^Mer de Cendres/)).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: /^Horizon Perdu/ }).click();
  await page.getByRole('button', { name: 'Écouter l\'audioguide' }).click();
  await expect(page.getByRole('dialog').getByText('poignée').first()).toBeInViewport();
  await audit(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await passages(page)).toEqual([]);
});

test('Galerie claire : une salle du plan mène à un autre thème', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.getByRole('radio', { name: 'Galerie claire' })).toBeChecked();
  await expect(page.getByText('Ton thème actuel')).toBeVisible();
  await page.getByRole('radio', { name: 'Galerie claire' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Bibliothèque' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'galerie');
  // Quitter la page pendant qu'on tourne la tête annule le changement.
  await page.getByRole('button', { name: 'Entrer dans cette salle : Bibliothèque' }).evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => document.querySelector<HTMLElement>('a[href="/envies"]')!.click(), 100);
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Mes envies' })).toBeVisible();
  await settled(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'galerie');

  await page.getByRole('link', { name: 'Réglages' }).click();
  await settled(page);
  // Le plan garde sa salle choisie après la transition.
  await expect(page.getByRole('radio', { name: 'Galerie claire' })).toBeChecked();
  await page.locator('.room-spot').filter({ hasText: 'Terre du Milieu' }).click();
  await page.getByRole('button', { name: 'Entrer dans cette salle : Terre du Milieu' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'terre');
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeFocused();
  await expect(page.locator('.passage')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'S\'approcher du mur' })).toHaveCount(0);
});

test('Galerie claire : chaque effet se coupe, le choix reste, et Dune garde les siens', async ({ page }) => {
  await page.goto('/reglages');
  const effect = (name: string) => page.getByRole('switch', { name });
  await page.getByRole('button', { name: 'Visite calme' }).click();
  await expect(effect('S\'approcher du mur')).not.toBeChecked();
  await expect(effect('Accrochage')).toBeChecked();
  await page.getByRole('button', { name: 'Mur blanc' }).click();
  await page.reload();
  await expect(effect('Pastille rouge')).not.toBeChecked();
  await expect(page.locator('.skylight, .visitors, .taps')).toHaveCount(0);
  await audit(page);

  await watchPassages(page);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await expect(cover(page, /^Mer de Cendres/)).toBeVisible();
  await expect(page.locator('.cartel')).toHaveCount(0);
  await cover(page, /^Mer de Cendres/).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mer de Cendres' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Écouter l\'audioguide' })).toHaveCount(0);
  expect(await passages(page)).toEqual([]);

  await page.evaluate(() => localStorage.setItem('kinora-theme', 'dune'));
  await page.goto('/reglages');
  await expect(page.getByRole('button', { name: 'Tempête' })).toHaveAttribute('aria-pressed', 'true');
});

test('Galerie claire : les surfaces du tableau mènent aux films', async ({ page }) => {
  const genres = ['Drame', 'Action', 'Science-Fiction', 'Documentaire', 'Aventure', 'Fantastique', 'Animation', 'Western'];
  let first = 0;
  await page.route('**/api/stats', async (route) => {
    const response = await route.fetch();
    const stats = await response.json();
    first = stats.genres[0].id;
    // Le cas le plus serré : des noms longs dans de petites surfaces.
    await route.fulfill({ response, json: { ...stats, genres: genres.map((label, i) => ({ id: i ? 900 + i : first, label, count: i ? 9 - i : 60 })) } });
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/statistiques');
    await expect(page.locator('.patch')).toHaveCount(8);
    // Une fois le tableau peint.
    await page.locator('main').evaluate((el) => Promise.all(el.getAnimations({ subtree: true })
      // Les visiteurs, eux, ne s'arrêtent jamais.
      .filter((a) => a.effect!.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
    await audit(page);
    const overlaps = await page.locator('.patch').evaluateAll((els) => {
      const boxes = els.map((el) => el.getBoundingClientRect());
      return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length;
    });
    expect(overlaps).toBe(0);
    // Chaque nom tient dans sa surface, assez grande pour le doigt.
    const cramped = await page.locator('.patch').evaluateAll((els) => els.filter((el) => {
      const { width: w, height: h } = el.getBoundingClientRect();
      return w < 44 || h < 44 || el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight;
    }).map((el) => el.textContent));
    expect(cramped).toEqual([]);
  }
  await page.getByRole('button', { name: 'Action, 8 films' }).click();
  await expect(page.getByRole('status')).toContainText('Action');
  await page.getByRole('button', { name: 'Drame, 60 films' }).click();
  await page.getByRole('link', { name: 'Voir les films' }).click();
  await expect(page).toHaveURL(new RegExp(`genre=${first}`));
});
