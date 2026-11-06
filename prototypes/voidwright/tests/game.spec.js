// Browser smoke test: title → new game → fly, fire, open every menu, on desktop and phone sizes.
import { test, expect } from '@playwright/test';

const URL = 'prototypes/voidwright/';

async function start(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g|api\/report|ERR_/.test(m.text())) errors.push(m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title');
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Launch' }).click();
  await page.waitForFunction(() => window.gameEye.state().mode === 'fly');
  return errors;
}

test('desktop: fly, fire, mine, menus open with no errors', async ({ page }) => {
  const errors = await start(page);
  const s0 = await page.evaluate(() => window.gameEye.state());
  expect(s0.player.turrets).toBeGreaterThanOrEqual(2);
  await page.keyboard.down('d'); await page.waitForTimeout(1200); await page.keyboard.up('d');
  const s1 = await page.evaluate(() => window.gameEye.state());
  expect(Math.abs(s1.player.x - s0.player.x) + Math.abs(s1.player.y - s0.player.y)).toBeGreaterThan(40);
  // put an asteroid in front and hold fire: ore should come in
  await page.evaluate(() => { const P = app.P; const r = app.w.bodies.filter(b => b.kind === 'rock').sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0]; P.x = r.x - r.r - 100; P.y = r.y; P.vx = P.vy = 0; app.cam.x = P.x; app.cam.y = P.y; });
  await page.waitForTimeout(400);
  const vp = page.viewportSize(); await page.mouse.move(vp.width / 2 + 160, vp.height / 2); await page.mouse.down(); await page.waitForTimeout(6000); await page.mouse.up();
  const s2 = await page.evaluate(() => window.gameEye.state());
  expect(s2.game.stats.mined).toBeGreaterThan(0);
  // menus
  await page.click('#btn-menu'); await page.getByRole('button', { name: 'Goals' }).click();
  await expect(page.locator('.panel-full h2', { hasText: 'Goals' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('#btn-menu'); await page.getByRole('button', { name: /Parts hold/ }).click();
  await expect(page.locator('.panel-full h2', { hasText: 'Parts hold' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('#btn-menu'); await expect(page.getByRole('button', { name: 'Report a bug' })).toBeVisible();
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('phone size: HUD fits and the game runs', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 780 });
  const errors = await start(page);
  const box = await page.locator('.topbar').boundingBox();
  expect(box.width).toBeLessThanOrEqual(402);
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});
