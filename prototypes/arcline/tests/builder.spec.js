// Owner reports 2026-11-16, checked in the real game with the real mouse and keys:
//   #72 a firing turret's picture faces the creature it shoots, on screen, at all four view turns
//   #81 the build tray shows each part's numbers (on the card, and the full card on hover and keyboard focus)
//   #78 a turret upgrade shows on its tray card and its panel
//   #77 right-click during a drag cancels it (nothing built); a second right-click puts the tool away
//   #76 Ctrl+Z and the Undo button take a road back for a full refund
//   #73 a ghost rebuilds from its panel; Tools › Bulk repair rebuilds the rest from the game's own dialog
import { test, expect } from '@playwright/test';

test.setTimeout(180000);

async function city(page) {
  await page.goto('/prototypes/arcline/?dev');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 90000 });
  await page.evaluate(() => {
    const v = window.gameEye.view, r = window.app.r, N = r.size;
    for (let d = 0; d < 40 && window.gameEye.state().founding; d++) for (let k = -d; k <= d; k++) {
      const x = Math.round(v.cam.x) + k, z = Math.round(v.cam.z) - d; let ok = true; const h = r.ter.height[z * N + x];
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const t = (z + j) * N + x + i; if (r.ter.water[t] || r.ter.height[t] !== h) ok = false; }
      if (ok && window.gameEye.state().founding) window.gameEye.foundAt(x, z);
    }
    window.app.settings.weather = false; window.app.setSpeed(0);
    const c = r.core; v.cam.x = c.x + 1.5; v.cam.z = c.z + 1.5; v.cam.zoom = 1.4;
    r.money = 500000;
  });
  return page.evaluate(() => [window.app.r.core.x, window.app.r.core.z]);
}
/** Screen point of a tile's middle. */
const at = (page, x, z) => page.evaluate(([x, z]) => { const g = window.gameEye.view.G(x + 0.5, z + 0.5), b = document.querySelector('#map').getBoundingClientRect(); return [b.left + g.sx, b.top + g.sy]; }, [x, z]);
/** A flat dry empty tile near the core, in a row away from it. */
const freeRow = (page, n) => page.evaluate(n => {
  const r = window.app.r, N = r.size, c = r.core;
  for (let dz = 6; dz < 30; dz++) for (let dx = -10; dx < 10; dx++) {
    const z = c.z + dz, x0 = c.x + dx; let ok = true;
    for (let k = 0; k < n; k++) { const i = z * N + x0 + k; if (r.ter.water[i] || r.tiles.lot[i] >= 0 || r.tiles.road[i] || r.tiles.wall[i] || r.ter.height[i] !== r.ter.height[z * N + x0]) ok = false; }
    if (ok) { const v = window.gameEye.view; v.cam.x = x0 + n / 2; v.cam.z = z + 0.5; return [x0, z]; }   // centred on screen
  }
  return null;
}, n);

test('#72 a firing turret faces its creature on screen at every view turn (≤ 6°)', async ({ page }) => {
  await city(page);
  const rows = await page.evaluate(async () => {
    const iso = await import('/citykit/js/iso.js');
    const app = window.app, r = app.r, v = window.gameEye.view, B = window.gameEye.B, c = r.core;
    const tx = c.x - 4, tz = c.z + 5; B.buildTurret(r, 'tur-pulse', tx, tz); window.gameEye.afterBuild();
    const d = app.sim.defence, t = d.turrets.find(o => o.x === tx && o.z === tz), n = v.sprites.recipe('tur-pulse').dirs, out = [];
    t.powered = 1;   // no power line in this test: an unpowered turret sits idle
    for (let rot = 0; rot < 4; rot++) for (let k = 0; k < 24; k++) {
      v.cam.rot = rot; app.sim.horde.list.length = 0;
      const a = k * Math.PI / 12, cx = tx + 0.5 + Math.cos(a) * 3.3, cz = tz + 0.5 + Math.sin(a) * 3.3;
      app.sim.horde.spawn('brute', cx, cz); t.target = null; t.cool = 99; d.step(1 / 30);
      // what map.js draws: the baked facing picked for the heading at this turn, as seen on screen …
      const dir = iso.dirOfHeading(t.heading, n, rot), drawn = iso.headingOfDir(dir, n, 0), s0 = iso.toScreen(Math.cos(drawn), Math.sin(drawn), 0, 0);
      // … against the real line from the turret to the creature on screen
      const p = v.G(tx + 0.5, tz + 0.5), q = v.G(cx, cz);
      let err = Math.abs(Math.atan2(s0.sy, s0.sx) - Math.atan2(q.sy - p.sy, q.sx - p.sx)) % (Math.PI * 2); err = Math.min(err, Math.PI * 2 - err) * 180 / Math.PI;
      out.push({ rot, k, err });
    }
    v.cam.rot = 0; return out;
  });
  expect(rows.length).toBe(96);
  for (const r of rows) expect(r.err, `turn ${r.rot}, creature at ${r.k * 15}°: ${r.err.toFixed(1)}° off`).toBeLessThanOrEqual(6);
});

test('#81 #78 the Defence tray shows numbers on each card and the full stat card on hover and focus; Mk II shows', async ({ page }) => {
  await city(page);
  await page.locator('.ac-group[data-group="defence"]').click();
  const card = page.locator('[data-tool="tur-pulse"]');
  await expect(card.locator('.kl')).toHaveText(/dmg\/s · 6 tiles/);
  await expect(page.locator('[data-tool="wall-1"] .kl')).toHaveText(/220 health/);
  await card.hover(); await page.waitForTimeout(400);
  const tip = page.locator('#tipbox');
  await expect(tip).toBeVisible();
  for (const w of ['Damage', 'Fire rate', 'Damage a second', 'Range', 'Power used', 'Upkeep']) await expect(tip).toContainText(w);
  await expect(tip).toContainText('7 a bolt');
  // keyboard focus opens it too (no mouse)
  await page.mouse.move(5, 300); await page.locator('[data-tool="wall-1"]').focus(); await page.waitForTimeout(300);
  await expect(tip).toContainText('Self-repair');
  // the Mk II parts: the card's name and numbers change, with a badge
  await page.evaluate(async () => { const S = await import('./js/sim/ships.js'), r = window.app.r; S.ensureShips(r); r.ships.goods['mk2-pulse'] = r.day; (await import('./js/sim/arms.js')).refreshArms(r, S.ownedGoods(r)); });
  await page.locator('.ac-group[data-group="defence"]').click(); await page.locator('.ac-group[data-group="defence"]').click();
  await expect(card.locator('.nm')).toHaveText('Pulse Gun Mk II');
  await expect(card.locator('.mk')).toHaveText('II');
  await card.hover(); await page.waitForTimeout(400);
  await expect(tip).toContainText('10 a bolt');
  await page.screenshot({ path: 'test-results/arcline-builder-tray.png' });
});

test('#77 right-click during a drag cancels it; the next right-click puts the tool away (Esc too)', async ({ page }) => {
  await city(page);
  const [x0, z] = await freeRow(page, 6);
  await page.locator('.ac-group[data-group="roads"]').click(); await page.locator('[data-tool="street"]').click();
  const a = await at(page, x0, z), b = await at(page, x0 + 5, z);
  const roads = () => page.evaluate(() => window.app.r.tiles.road.reduce((s, v) => s + (v ? 1 : 0), 0));
  const before = await roads();
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 });
  expect(await page.evaluate(() => !!window.app.drag)).toBe(true);
  await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await page.mouse.up();
  expect(await roads(), 'nothing built').toBe(before);
  expect(await page.evaluate(() => window.app.tool)).toBe('street');
  await page.mouse.click(...b, { button: 'right' });
  expect(await page.evaluate(() => window.app.tool)).toBe('query');
  // Escape: first the drag, then the tool
  await page.locator('.ac-group[data-group="roads"]').click(); await page.locator('[data-tool="street"]').click();
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 });
  await page.keyboard.press('Escape'); await page.mouse.up();
  expect(await roads()).toBe(before);
  expect(await page.evaluate(() => window.app.tool)).toBe('street');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.app.tool)).toBe('query');
});

test('#76 Ctrl+Z and the Undo button take a multi-tile road and a wall back for a full refund', async ({ page }) => {
  await city(page);
  const [x0, z] = await freeRow(page, 6);
  const money = () => page.evaluate(() => window.app.r.money);
  const m0 = await money();
  await page.locator('.ac-group[data-group="roads"]').click(); await page.locator('[data-tool="street"]').click();
  const a = await at(page, x0, z), b = await at(page, x0 + 5, z);
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 }); await page.mouse.up();
  expect(await page.evaluate(([x0, z]) => window.app.r.tiles.road[z * window.app.r.size + x0 + 5], [x0, z])).toBe(1);
  const undo = page.locator('#h-undo');
  await page.waitForTimeout(400);
  await expect(undo).toBeVisible(); await expect(undo).toContainText('Undo Street'); await expect(undo).toContainText(/\d+ s left/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  expect(await money()).toBe(m0);
  expect(await page.evaluate(([x0, z]) => window.app.r.tiles.road[z * window.app.r.size + x0 + 5], [x0, z])).toBe(0);
  // a wall run, undone with the button (phones and controllers)
  await page.locator('.ac-group[data-group="defence"]').click(); await page.locator('[data-tool="wall-1"]').click();
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 }); await page.mouse.up();
  expect(await money()).toBeLessThan(m0);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await undo.click();
  expect(await money()).toBe(m0);
  expect(await page.evaluate(([x0, z]) => window.app.r.tiles.wall[z * window.app.r.size + x0 + 2], [x0, z])).toBe(0);
  await page.waitForTimeout(400); await expect(undo).toBeHidden();
});

test('#73 tap a ghost to rebuild it; Tools › Bulk repair rebuilds the rest in the game\'s own dialog', async ({ page }) => {
  await city(page);
  const [x0, z] = await freeRow(page, 6);
  await page.evaluate(async ([x0, z]) => {
    const { addGhost } = await import('./js/sim/repair.js'), r = window.app.r;
    addGhost(r, { kind: 'wall', x: x0, z, v: 1 }); addGhost(r, { kind: 'wall', x: x0 + 1, z, v: 1 }); addGhost(r, { kind: 'turret', x: x0 + 3, z, id: 'tur-pulse' });
  }, [x0, z]);
  page.on('dialog', d => { throw new Error('browser popup: ' + d.message()); });
  await page.mouse.click(...await at(page, x0, z));
  const info = page.locator('#h-info');
  await expect(info).toContainText('Barrier Wall (destroyed)');
  await info.locator('button', { hasText: 'Rebuild' }).click();
  expect(await page.evaluate(([x0, z]) => window.app.r.tiles.wall[z * window.app.r.size + x0], [x0, z])).toBe(1);
  await page.locator('.ac-group[data-group="tools"]').click(); await page.locator('[data-tool="bulkrepair"]').click();
  const dlg = page.locator('.ac-modal', { hasText: 'Bulk repair' });
  await expect(dlg).toContainText('Walls and gates to rebuild'); await expect(dlg).toContainText('Turrets to rebuild');
  await expect(dlg.locator('.ac-bulkgo')).toContainText('Rebuild for ¢740');
  // switch Defences off: nothing left to rebuild
  await dlg.locator('.ac-toggle', { hasText: 'Defences' }).click(); await dlg.locator('.ac-toggle', { hasText: 'Patch damaged walls' }).click();
  await expect(dlg.locator('.ac-bulkgo')).toBeDisabled();
  await dlg.locator('.ac-toggle', { hasText: 'Defences' }).click();
  await page.screenshot({ path: 'test-results/arcline-builder-bulk.png' });
  await dlg.locator('.ac-bulkgo').click();
  expect(await page.evaluate(() => window.app.r.ghosts.length)).toBe(0);
  expect(await page.evaluate(([x0, z]) => window.app.r.turrets.some(t => t.x === x0 + 3 && t.z === z), [x0, z])).toBe(true);
});
