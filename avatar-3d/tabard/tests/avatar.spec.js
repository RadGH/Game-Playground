// Tabard Avatar tab (round G, G12): the portrait draws, its controls change it, the outfit / helmet steppers walk every
// set and helmet, a tall crest stays inside the frame, and the tab fits a phone.
import { test, expect } from '@playwright/test';

const PAGE = 'avatar-3d/tabard/index.html';
const ready = page => page.waitForFunction(() => window.__tabard?.ready && window.__tabard.portrait?.last, null, { timeout: 120_000 });
const last = page => page.evaluate(() => window.__tabard.portrait.last);
const settled = page => page.waitForFunction(() => !window.__tabard.portrait.state.busy, null, { timeout: 60_000 });

test('avatar tab: a framed portrait plus the party frame and nameplate, steppers and sliders redraw it', async ({ page }) => {
  await page.goto(PAGE + '?tab=avatar&aset=stormvane');
  await ready(page);
  const a = await last(page);
  expect(a.set).toBe('stormvane');
  expect(a.ink).toBeGreaterThan(0.05);                                       // the character is drawn, not an empty frame
  await expect(page.locator('#av-view canvas.av-main')).toBeVisible();
  await expect(page.locator('#av-view canvas.av-small')).toHaveCount(2);
  // the winged great helm's crest is inside the frame: the frame's top is above the helmet's highest point
  const top = await page.evaluate(async () => {
    const THREE = await import('three'); const t = window.__tabard.actors[0]; let y = -1;
    t.group.traverse(o => { if (/@Head$/.test(o.name)) y = Math.max(y, new THREE.Box3().setFromObject(o, true).max.y); });
    return { helm: y, frame: window.__tabard.portrait.last.crop.top };
  });
  expect(top.frame).toBeGreaterThanOrEqual(top.helm);
  // next outfit, then a helmet from the list, then the turn slider
  await page.locator('#av-set button[aria-label="Next"]').click(); await settled(page);
  expect((await last(page)).set).not.toBe('stormvane');
  await page.locator('#av-helm button[aria-label="Next"]').click(); await settled(page);
  expect((await last(page)).helm).toBe('none');
  await page.locator('#av-yaw').fill('-40'); await settled(page);
  expect(await page.evaluate(() => window.__tabard.portrait.state.o.yaw)).toBe(-40);
  await page.getByRole('button', { name: 'Party frame' }).first().click(); await settled(page);
  expect((await last(page)).preset).toBe('party');
  expect(new URL(page.url()).searchParams.get('ap')).toBe('party');
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('avatar tab fits a phone and the module renders a look for a game', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PAGE + '?tab=avatar&ap=party&abody=female&aset=crownwall');
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  // a game's call: renderPortrait(look) with no Tabard on screen -> a canvas of the asked size
  const r = await page.evaluate(async () => {
    const { renderPortrait } = await import('./js/portrait.js');
    const c = await renderPortrait({ body: 'male', set: 'ironhorn' }, { preset: 'nameplate', scale: 1, renderer: window.__tabard.view.renderer });
    return { w: c.width, h: c.height };
  });
  expect(r).toEqual({ w: 260, h: 76 });
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});
