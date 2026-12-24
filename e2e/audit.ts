import fs from 'node:fs';
import { createRequire } from 'node:module';
import { expect, type Page } from '@playwright/test';

const axeSource = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/** Accessibilité automatique et absence de défilement horizontal. */
export async function audit(page: Page) {
  // Un texte qui apparaît en fondu n'a pas encore son contraste ; un décor sans fin, ou qui suit le défilement, n'est pas attendu.
  await page.evaluate(() => Promise.allSettled(document.getAnimations()
    .filter((a) => a.playState === 'running' && a.timeline === document.timeline && a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
  await page.evaluate(axeSource);
  const violations = await page.evaluate(async () => {
    const { axe } = window as unknown as {
      axe: { run(): Promise<{ violations: { id: string; nodes: { target: unknown }[] }[] }> };
    };
    return (await axe.run()).violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target).join(', ')}`);
  });
  expect(violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
}
