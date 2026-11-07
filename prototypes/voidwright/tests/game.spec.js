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
  await page.keyboard.down('d'); await page.waitForTimeout(2500); await page.keyboard.up('d');
  const s1 = await page.evaluate(() => window.gameEye.state());
  expect(Math.abs(s1.player.x - s0.player.x) + Math.abs(s1.player.y - s0.player.y)).toBeGreaterThan(20);
  // put an asteroid in front and hold fire: ore should come in
  await page.evaluate(() => { const P = app.P; const r = app.w.bodies.filter(b => b.kind === 'rock').sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0]; P.x = r.x - r.r - 100; P.y = r.y; P.vx = P.vy = 0; app.cam.x = P.x; app.cam.y = P.y; window._rock = r; window._rb = r.stats.blocks; });
  await page.waitForTimeout(400);
  const vp = page.viewportSize(); await page.mouse.move(vp.width / 2 + 160, vp.height / 2); await page.mouse.down(); await page.waitForTimeout(6000); await page.mouse.up();
  // the laser cut cells out of the rock (ore may or may not have dropped from plain rock)
  const cut = await page.evaluate(() => window._rb - (window._rock.dead ? 0 : window._rock.stats.blocks));
  expect(cut).toBeGreaterThan(0);
  // menus
  await page.click('#btn-menu'); await page.getByRole('button', { name: 'Goals' }).click();
  await expect(page.locator('.panel-full h2', { hasText: 'Goals' })).toBeVisible();
  await page.keyboard.press('Escape');
  // the hold with a part in it, then every tab and back: cards must be real cards, never "[object …]"
  await page.evaluate(() => { app.G.parts.push({ block: 'steel', rarity: 'rare', name: 'Test plate', mods: {} }); });
  await page.click('#btn-menu'); await page.getByRole('button', { name: /Parts hold/ }).click();
  await expect(page.locator('.panel-full h2', { hasText: 'Parts hold' })).toBeVisible();
  for (const tab of ['Cargo', 'Drones', 'Ships', 'Factions', 'Finds', 'Parts']) await page.locator('.panel-full .tabs button', { hasText: tab }).click();
  await expect(page.locator('.panel-full .it-card').first()).toBeVisible();
  expect(await page.locator('.panel-full').innerText()).not.toContain('[object');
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

test('phone touch: the Dock button and the "Dock at" pill both dock; tapping the stats opens the cargo list', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = await start(page);
  const near = () => page.evaluate(() => { app.G.unlocked.cargo = true; const st = app.w.stations.find(s => s.dockable); app.P.x = st.x + st.r + 150; app.P.y = st.y; app.P.vx = app.P.vy = 0; app.P.lastHit = -99; });
  const undock = () => page.evaluate(() => document.querySelector('#panels .panel-head button.primary')?.click());
  for (const sel of ['#touch [data-act=interact]', '#prompt']) {
    await near(); await page.waitForTimeout(600);
    await page.locator(sel).tap();
    await page.waitForFunction(() => app.mode === 'docked', null, { timeout: 3000 });
    await undock(); await page.waitForFunction(() => app.mode === 'fly');
  }
  await page.waitForTimeout(300);
  await page.locator('#mini-stats').tap();
  await expect(page.locator('.panel-full h2', { hasText: 'Parts hold' })).toBeVisible();
  await expect(page.locator('.panel-full .tabs button.on')).toHaveText('Cargo');
  expect(errors).toEqual([]);
  await ctx.close();
});

test('a full cargo hold warns once, not once per rock', async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(() => {
    const { G, P, w } = app; G.cargo.iron = 10000;
    for (let i = 0; i < 12; i++) w.pickups.push({ id: 'full' + i, kind: 'mat', mat: 'iron', n: 3, x: P.x + 40 + i, y: P.y, vx: 0, vy: 0, age: 1 });
  });
  await page.waitForTimeout(1500);
  expect(await page.locator('#toasts .toast', { hasText: 'Cargo full' }).count()).toBe(1);
  expect(errors).toEqual([]);
});

test('docking opens the station; build mode opens and cancels cleanly', async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(() => { const G = app.G; for (const k of ['market', 'repair', 'outfitter', 'shipyard', 'build']) G.unlocked[k] = true; G.credits = 20000; const st = app.w.stations[0]; app.P.x = st.x + st.r + 150; app.P.y = st.y; app.P.vx = app.P.vy = 0; });
  await page.waitForTimeout(400);
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.gameEye.state().mode === 'docked');
  await expect(page.getByRole('button', { name: 'Market' })).toBeVisible();
  await page.getByRole('button', { name: 'Outfitter' }).click();
  await page.getByRole('button', { name: 'Undock' }).click();
  await page.waitForFunction(() => window.gameEye.state().mode === 'fly');
  await page.evaluate(() => { app.P.lastHit = -99; app.w.combatT = -99; });
  await page.keyboard.press('b');
  await page.waitForFunction(() => window.gameEye.state().mode === 'build');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForFunction(() => window.gameEye.state().mode === 'fly');
  expect(errors).toEqual([]);
});
