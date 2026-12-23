import { expect, type Page, test } from '@playwright/test';
import { audit } from './audit';

// La 3D a besoin du Chromium complet, qui la calcule ici sans carte graphique.
test.use({ channel: 'chromium', launchOptions: { args: ['--enable-unsafe-swiftshader'] } });
test.beforeEach(({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
});

const row = (page: Page, n: number) => page.getByRole('region', { name: new RegExp(`^Rangée ${n} `) });
const pile = (page: Page) => page.getByRole('region', { name: /^À ranger/ });
const titles = (page: Page, n: number) =>
  row(page, n).getByRole('button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')!.split(',')[0]));
const spine = (page: Page, title: string) => page.getByRole('button', { name: new RegExp(`^${title}, `) });
const start = async (page: Page) => {
  await page.goto('/etageres');
  await expect(row(page, 1)).toBeVisible();
};
/** Remet l'étagère de démonstration dans son état d'origine. */
async function restore(page: Page) {
  const get = async () => (await page.request.get('/api/shelves')).json();
  const { shelves, unplaced } = await get();
  await page.request.post(`/api/shelves/${shelves[0].id}/sort`, { data: { addUnplaced: unplaced.length > 0 } });
  for (const c of (await get()).shelves[0].rows[2].copies.slice(-2))
    await page.request.post('/api/shelves/move', { data: { copyId: c.id, rowId: null, index: 0 } });
}
test.afterEach(({ page }) => restore(page));

async function drag(page: Page, from: string, to: string) {
  const a = (await spine(page, from).boundingBox())!;
  const b = (await spine(page, to).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + 40);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + 40, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + 40, { steps: 12 });
  await page.waitForTimeout(300);
  await page.mouse.up();
}

test('affiche, choisit et déplace sans glisser', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Étagères' }).click();
  await expect(page.getByText('Salon · 3 rangées · 7 boîtiers')).toBeVisible();
  expect(await titles(page, 1)).toEqual(['Le Dernier Convoi', 'Horizon Perdu', 'Mer de Cendres']);
  await audit(page);

  await spine(page, 'Horizon Perdu').click();
  const card = page.getByRole('region', { name: 'Boîtier choisi' });
  await expect(card).toContainText('Salon · Rangée 1 · Position 2');
  await audit(page);
  await card.getByRole('button', { name: 'Déplacer vers la gauche' }).click();
  await card.getByRole('button', { name: 'Déplacer vers la gauche' }).click({ force: true }); // déjà au bord
  await expect(card).toContainText('Position 1');
  await card.getByRole('button', { name: 'Déplacer vers la droite' }).click();
  await card.getByRole('button', { name: 'Déplacer vers la droite' }).click();
  await expect(card).toContainText('Position 3');
  const third = (await card.getByRole('combobox', { name: 'Rangée' }).locator('optgroup[label=Salon] option').nth(2).getAttribute('value'))!;
  await card.getByRole('combobox', { name: 'Rangée' }).selectOption(third);
  await expect(card).toContainText('Salon · Rangée 3 · Position');
  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect(card).toContainText('Horizon Perdu');
  expect(await titles(page, 1)).toEqual(['Le Dernier Convoi', 'Mer de Cendres']);

  // La fiche connaît l'emplacement, et y ramène.
  await card.getByRole('link', { name: 'Voir la fiche' }).click();
  await expect(page.getByText(/Salon · Rangée 3 · Position/)).toBeVisible();
  await page.getByRole('link', { name: /Voir sur l'étagère/ }).click();
  await expect(card).toContainText('Horizon Perdu');
});

test('glisse à la souris, dans une rangée puis vers une autre', async ({ page }) => {
  await start(page);
  await drag(page, 'Le Dernier Convoi', 'Mer de Cendres');
  await expect.poll(() => titles(page, 1)).toEqual(['Horizon Perdu', 'Mer de Cendres', 'Le Dernier Convoi']);
  const second = await titles(page, 2);
  await drag(page, 'Horizon Perdu', second[1]!);
  await expect.poll(() => titles(page, 1)).toEqual(['Mer de Cendres', 'Le Dernier Convoi']);
  await expect.poll(async () => (await titles(page, 2)).indexOf('Horizon Perdu')).toBeGreaterThan(-1);
  const after = await titles(page, 2);
  await page.waitForLoadState('networkidle');
  await page.goto('/etageres');
  await expect.poll(() => titles(page, 2)).toEqual(after);
  // Depuis la pile « à ranger ».
  const waiting = (await pile(page).getByRole('button').first().getAttribute('aria-label'))!.split(',')[0]!;
  await expect(page.getByRole('region', { name: 'Boîtier choisi' })).toHaveCount(0);
  await pile(page).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(200);
  await drag(page, waiting, 'Mer de Cendres');
  await expect.poll(() => titles(page, 1)).toContain(waiting);
});

test('se déplace au clavier et s’annule', async ({ page }) => {
  await start(page);
  await spine(page, 'Le Dernier Convoi').focus();
  await page.keyboard.press('Space');
  await expect(page.getByText('Le Dernier Convoi : Salon · Rangée 1 · Position 1.', { exact: true })).toBeAttached();
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Le Dernier Convoi : Salon · Rangée 1 · Position 2.', { exact: true })).toBeAttached();
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await expect.poll(() => titles(page, 1)).toEqual(['Horizon Perdu', 'Le Dernier Convoi', 'Mer de Cendres']);
  await spine(page, 'Horizon Perdu').focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await expect(page.getByText('Déplacement annulé.')).toBeAttached();
  expect(await titles(page, 1)).toEqual(['Horizon Perdu', 'Le Dernier Convoi', 'Mer de Cendres']);
});

test('au doigt : un appui long déplace, un glissement rapide non', async ({ page }) => {
  await start(page);
  const touch = await page.context().newCDPSession(page);
  const swipe = async (hold: number) => {
    const a = (await spine(page, 'Le Dernier Convoi').boundingBox())!;
    const point = (x: number) => [{ x: a.x + 12 + x, y: a.y + 40 }];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(0) });
    await page.waitForTimeout(hold);
    for (let x = 10; x <= 60; x += 10) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x) });
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(250);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await swipe(0);
  await page.waitForTimeout(300);
  expect((await titles(page, 1))[0]).toBe('Le Dernier Convoi');
  await swipe(400);
  await expect.poll(async () => (await titles(page, 1))[0]).toBe('Horizon Perdu');
});

test('crée, trie, puis supprime une étagère', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: '+ Étagère' }).click();
  await audit(page);
  await page.getByLabel('Rangées').fill('99');
  await page.getByRole('button', { name: "Créer l'étagère" }).click();
  await expect(page.getByLabel('Rangées')).toBeFocused();
  await page.getByLabel('Rangées').fill('2');
  await page.getByRole('button', { name: "Créer l'étagère" }).click();
  await expect(page.getByText('Cette pièce a déjà une étagère de ce nom')).toBeVisible();
  await page.getByLabel("Nom de l'étagère").fill('Vitrine');
  await page.getByRole('button', { name: "Créer l'étagère" }).click();
  await expect(page.getByRole('button', { name: 'Salon · Vitrine' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Trier de A à Z' }).click();
  await expect(page.getByLabel(/Ajouter aussi 2 boîtiers/)).toBeChecked();
  await audit(page);
  await page.getByRole('button', { name: 'Trier', exact: true }).click();
  await expect(page.getByText('Salon · Vitrine · 2 rangées · 2 boîtiers')).toBeVisible();

  await page.getByRole('button', { name: "Modifier l'étagère" }).click();
  await page.getByRole('button', { name: 'Supprimer cette étagère' }).click();
  await expect(page.getByText(/2 boîtiers restent dans ta collection/)).toBeVisible();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Salon', exact: true })).toBeVisible();
  await expect(pile(page).getByRole('button')).toHaveCount(2);
});

test('propose une rangée en ajoutant un film', async ({ page }) => {
  await page.goto('/ajouter/tmdb/101');
  await expect(page.getByLabel('Rangement').locator('option:checked')).toHaveText('Salon · Rangée 2 (suggérée)');
  await page.getByRole('button', { name: 'Ajouter à ma collection' }).click();
  await page.getByRole('link', { name: /^Le Phare éteint/ }).click();
  await expect(page.getByText(/Salon · Rangée 2 · Position/)).toBeVisible();
  await page.getByRole('link', { name: "Modifier l'exemplaire" }).click();
  await page.getByLabel('Rangement').selectOption('À ranger plus tard');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Mon exemplaire')).toBeVisible();
  await expect(page.getByText('Rangement')).toHaveCount(0);
  const id = page.url().split('/').pop();
  const film = await (await page.request.get(`/api/films/${id}`)).json();
  await page.request.delete(`/api/copies/${film.copies[0].id}`);
});

test('en 3D : choisit par la liste, au doigt, et n’est chargée qu’à la demande', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (r) => scripts.push(r.url()));
  await start(page);
  expect(scripts.some((u) => u.includes('Shelf3D'))).toBe(false);
  await page.getByRole('link', { name: '3D' }).click();
  const scene = page.getByRole('img', { name: /2 étagères empilées en 3D : 7 boîtiers/ });
  await expect(scene.locator('canvas')).toBeVisible();
  expect(scripts.some((u) => u.includes('Shelf3D'))).toBe(true);
  await page.waitForTimeout(1000);
  await audit(page);

  const card = page.getByRole('region', { name: 'Boîtier choisi' });
  await page.getByRole('combobox', { name: 'Choisir un boîtier' }).selectOption('Nuit Blanche');
  await expect(card).toContainText('Salon · Rangée 2');
  await audit(page);
  await card.getByRole('button', { name: 'Reposer' }).click();
  await expect(card).toHaveCount(0);

  // Cherche une tranche par un toucher direct dans la scène.
  const box = (await scene.boundingBox())!;
  for (let x = 0.1; x < 0.5 && !(await card.count()); x += 0.02) {
    await page.mouse.click(box.x + box.width * x, box.y + box.height * 0.5);
    await page.waitForTimeout(60);
  }
  await expect(card).toBeVisible();
  // Tourner la vue ne change pas le choix.
  const chosen = await card.innerText();
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 90, { steps: 8 });
  await page.mouse.up();
  expect(await card.innerText()).toBe(chosen);
});

test('en 3D : empile les étagères, change leur ordre et range un boîtier', async ({ page }) => {
  await page.goto('/etageres/3d');
  const tabs = page.getByRole('group', { name: 'Étagère' }).getByRole('button');
  await expect(tabs).toHaveText(['Toutes', 'Salon', 'Chambre']);
  await expect(tabs.first()).toHaveAttribute('aria-pressed', 'true');
  await tabs.nth(2).click();
  await expect(tabs.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await tabs.first().click();

  await page.getByRole('button', { name: 'Monter Chambre' }).click();
  await expect(tabs).toHaveText(['Toutes', 'Chambre', 'Salon']);
  await expect(page.getByText('Chambre : position 1 sur 2.')).toBeAttached();
  await audit(page);
  await page.reload();
  await expect(tabs).toHaveText(['Toutes', 'Chambre', 'Salon']);
  await page.getByRole('button', { name: 'Descendre Chambre' }).click();
  await expect(tabs).toHaveText(['Toutes', 'Salon', 'Chambre']);

  await page.getByRole('combobox', { name: 'Choisir un boîtier' }).selectOption('Horizon Perdu');
  const card = page.getByRole('region', { name: 'Boîtier choisi' });
  await card.getByRole('button', { name: 'Déplacer vers la gauche' }).click();
  await expect(card).toContainText('Salon · Rangée 1 · Position 1');
  await page.waitForLoadState('networkidle');
});
