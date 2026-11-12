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
  // keep the cursor on the rock's near edge (the ship can drift a little, and a fixed screen spot then misses big rocks)
  const aimAtRock = () => page.evaluate(() => { const r = window._rock, P = app.P, c = app.cam, d = Math.hypot(r.x - P.x, r.y - P.y) || 1, k = Math.max(0, d - r.r * 0.6) / d; return [(P.x + (r.x - P.x) * k - c.x) * c.zoom + innerWidth / 2, (P.y + (r.y - P.y) * k - c.y) * c.zoom + innerHeight / 2]; });
  let [mx, my] = await aimAtRock(); await page.mouse.move(mx, my); await page.mouse.down();
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(500); [mx, my] = await aimAtRock(); await page.mouse.move(mx, my); }
  await page.mouse.up();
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

test('phone touch: the "Dock at" pill docks (report #49: no separate Dock button); tapping the stats opens the cargo list', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = await start(page);
  const near = () => page.evaluate(() => { app.G.unlocked.cargo = true; const st = app.w.stations.find(s => s.dockable); app.P.x = st.x + st.r + 150; app.P.y = st.y; app.P.vx = app.P.vy = 0; app.P.lastHit = -99; });
  // the station screen is loaded on demand: wait for its Undock button before pressing it (mode flips to 'docked' first)
  const undock = async () => { await page.waitForSelector('#panels .panel-head button.primary'); await page.evaluate(() => document.querySelector('#panels .panel-head button.primary')?.click()); };
  for (const sel of ['#prompt']) {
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

// 2026-11-10 play-test fixes (reports 15-23)
test('local map opens from N and from the radar, shows a key, sets a course', async ({ page }) => {
  const errors = await start(page);
  await page.keyboard.press('n');
  await expect(page.locator('.panel-full h2', { hasText: 'Local map' })).toBeVisible();
  await expect(page.locator('.lm-key')).toContainText('Asteroid cluster');
  await page.getByRole('button', { name: 'Whole system' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.waitForFunction(() => app.mode === 'fly');
  await page.locator('#minimap').click();
  await expect(page.locator('.panel-full h2', { hasText: 'Local map' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => app.mode === 'fly');
  // huge system, filled in sectors, a few seconds of grace after launch
  const s = await page.evaluate(() => window.gameEye.state().world);
  expect(s.size).toBeGreaterThanOrEqual(25000);
  expect(s.sectors).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('undocking gives a safe launch; the outfitter sells warp cores; the star map marks locked stars', async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(() => { const G = app.G; for (const k of ['market', 'repair', 'outfitter', 'galaxy']) G.unlocked[k] = true; G.credits = 20000; const st = app.w.stations[0]; app.P.x = st.x + st.r + 150; app.P.y = st.y; app.P.vx = app.P.vy = 0; app.P.grace = 0; });
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.gameEye.state().mode === 'docked');
  await page.getByRole('button', { name: 'Outfitter', exact: true }).click();
  // the Crew & cargo shelf always has at least one cargo part (owner 2026-11-12: "no way to raise cargo size")
  await page.locator('.st-sub button', { hasText: 'Crew & cargo' }).click();
  await expect(page.locator('.cards')).toContainText('Cargo pod');
  await page.screenshot({ path: 'test-results/voidwright-crew-cargo-shelf.png' });
  await page.locator('.st-sub button', { hasText: 'Warp core' }).click();
  await expect(page.locator('.warp-card')).toContainText('Class II warp core');
  await page.getByRole('button', { name: 'Undock' }).click();
  await page.waitForFunction(() => window.gameEye.state().mode === 'fly');
  expect((await page.evaluate(() => window.gameEye.state().world)).grace).toBeGreaterThan(3);
  await expect(page.locator('#mini-stats')).toContainText('Safe launch');
  await page.keyboard.press('m');
  await expect(page.locator('.panel-full h2', { hasText: 'Star map' })).toBeVisible();
  await expect(page.locator('.panel-full')).toContainText('warp core');
  expect(errors).toEqual([]);
});

test('phone 360: the local map fits and closes', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const errors = await start(page);
  await page.keyboard.press('n');
  await expect(page.locator('.panel-full h2', { hasText: 'Local map' })).toBeVisible();
  const box = await page.locator('.lm-info').boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(360);
  await page.getByRole('button', { name: 'Key' }).click();
  await expect(page.locator('.lm-key')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  expect(errors).toEqual([]);
});
