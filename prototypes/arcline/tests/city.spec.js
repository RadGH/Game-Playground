// The city the way a player builds it: tap a landing site, open the Roads tray, drag a street, zone homes by dragging,
// and watch homes grow and settlers move in — real taps, drags and button clicks (lessons rule 31), zero page errors.
import { test, expect } from '@playwright/test';

test.setTimeout(300000);

async function tileXY(page, x, z) { return page.evaluate(([x, z]) => { const p = window.gameEye.view.G(x + 0.5, z + 0.5); const r = document.querySelector('#map').getBoundingClientRect(); return [r.left + p.sx, r.top + p.sy]; }, [x, z]); }

test('found a city, drag a street, zone homes, settlers move in', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('/prototypes/arcline/?dev&noopt');
  await page.waitForFunction(() => window.gameEye?.state().founding, null, { timeout: 60000 });
  // a flat 3×3 near the view's centre for the Core, and flat land beside it for the street
  const spot = await page.evaluate(() => {
    const r = window.app.r, v = window.gameEye.view, N = r.size;
    const flat = (x, z, w, d) => { const h = r.ter.height[z * N + x]; for (let k = 0; k < d; k++) for (let j = 0; j < w; j++) { const i = (z + k) * N + x + j; if (r.ter.water[i] || r.ter.height[i] !== h) return false; } return true; };
    for (let d = 0; d < 40; d++) for (let k = -d; k <= d; k++) for (const [x, z] of [[Math.round(v.cam.x) + k, Math.round(v.cam.z) - d], [Math.round(v.cam.x) - d, Math.round(v.cam.z) + k]]) if (x > 2 && z > 2 && x < N - 16 && z < N - 16 && flat(x, z, 14, 8)) return [x, z];
    return null;
  });
  expect(spot, 'a flat place to land').not.toBeNull();
  const [x0, z0] = spot;
  await page.evaluate(([x, z]) => { const v = window.gameEye.view; v.cam.x = x + 6; v.cam.z = z + 4; }, spot);
  await page.waitForTimeout(300);
  let [px, py] = await tileXY(page, x0 + 1, z0 + 1);
  await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.up();
  await page.waitForFunction(() => !window.gameEye.state().founding && window.gameEye.state().region.lots >= 1, null, { timeout: 20000 });

  // Roads tray → Street → drag along the core's row
  await page.getByRole('button', { name: 'Roads', exact: true }).click();
  await page.locator('[data-tool="street"]').click();
  [px, py] = await tileXY(page, x0 + 3, z0 + 1); const [qx, qy] = await tileXY(page, x0 + 13, z0 + 1);
  await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.move(qx, qy, { steps: 8 }); await page.mouse.up();
  const roads = await page.evaluate(() => window.app.r.tiles.road.reduce((a, b) => a + (b ? 1 : 0), 0));
  expect(roads).toBeGreaterThanOrEqual(10);

  // Zones tray → Homes zone → drag a block south of the street
  await page.getByRole('button', { name: 'Zones', exact: true }).click();
  await page.locator('[data-tool="zoneR"]').click();
  [px, py] = await tileXY(page, x0 + 4, z0 + 2); const [rx, ry] = await tileXY(page, x0 + 12, z0 + 4);
  await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.move(rx, ry, { steps: 8 }); await page.mouse.up();
  const zoned = await page.evaluate(() => window.app.r.tiles.zone.reduce((a, b) => a + (b === 1 ? 1 : 0), 0));
  expect(zoned).toBeGreaterThan(10);

  // fastest speed with the 3 key; homes grow and settlers move in
  await page.keyboard.press('Escape');
  await page.keyboard.press('Digit3');
  await page.waitForFunction(() => window.gameEye.state().region.people > 0, null, { timeout: 240000 });
  const st = await page.evaluate(() => window.gameEye.state());
  expect(st.region.lots).toBeGreaterThan(1);
  expect(errs).toEqual([]);
});

test('W moves the view up the screen at every map turn (lessons rule 26)', async ({ page }) => {
  await page.goto('/prototypes/arcline/?dev&noopt');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 60000 });
  for (let rot = 0; rot < 4; rot++) {
    // a fixed spot on the map: after W it must sit LOWER on the screen (the view went up), not to the side
    const before = await page.evaluate(r => { const v = window.gameEye.view; v.cam.rot = r; v.cam.x = 60; v.cam.z = 60; const p = v.P(63, 63); return [p.sx, p.sy]; }, rot);
    await page.keyboard.press('KeyW');
    const after = await page.evaluate(() => { const p = window.gameEye.view.P(63, 63); return [p.sx, p.sy]; });
    expect(after[1] - before[1], `turn ${rot}: moved down the screen`).toBeGreaterThan(20);
    expect(Math.abs(after[0] - before[0]), `turn ${rot}: not sideways`).toBeLessThan(2);
  }
});

test('sound: music starts on the first tap, effects drop and the ambient bed rises when zoomed out, sliders save', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('/prototypes/arcline/?dev');   // the full game: the menu's Settings sheet lives in ui/screens.js
  await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 60000 });
  const audio = () => page.evaluate(() => window.gameEye.audio());
  let a = await audio();
  expect(a.music, 'no music before a tap (browser autoplay rules)').toBeNull();
  expect(a.mix.attached).toBe(false);
  // the first tap: a real click on the map
  const box = await page.locator('#map').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForFunction(() => { const a = window.gameEye.audio(); return a.music?.playing && a.music.notes > 8 && a.mix.attached; }, null, { timeout: 30000 });
  a = await audio();
  expect(a.music.mood).toBe('calm');
  // zoomed in on a fight: effects at full; zoomed all the way out: a quarter, and the bed comes up
  await page.evaluate(() => { window.gameEye.view.cam.zoom = 2; });
  await page.waitForTimeout(400);
  const close = (await audio()).mix;
  expect(close.effects).toBe(1);
  await page.evaluate(() => { window.gameEye.view.cam.zoom = 0.35; });
  await page.waitForTimeout(1500);
  const wide = (await audio()).mix;
  expect(wide.effects).toBeCloseTo(0.25, 2);
  expect(wide.ambience).toBeGreaterThan(close.ambience * 2);
  expect(wide.bedGains.wind, 'the wind layer is really louder on the audio graph').toBeGreaterThan(close.bedGains.wind);
  // a big blast ducks the music for a moment
  await page.evaluate(() => window.gameEye.audio && import('/citykit/js/world/mix.js').then(m => m.mix.effectGain('explosion.large')));
  await page.waitForTimeout(150);
  expect((await audio()).music.duck).toBeLessThan(0.7);
  // Settings: separate sliders save with the other settings and reach the mixer
  await page.evaluate(() => window.app.openMenu());
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  for (const name of ['Volume', 'Music', 'Effects', 'Ambience']) await expect(page.getByRole('slider', { name, exact: true })).toBeVisible();
  await page.getByRole('slider', { name: 'Music', exact: true }).fill('0.3');
  await page.getByRole('slider', { name: 'Effects', exact: true }).fill('0.6');
  await page.getByRole('slider', { name: 'Ambience', exact: true }).fill('0.2');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('arcline.settings')));
  expect(saved).toMatchObject({ musicVol: 0.3, sfxVol: 0.6, ambVol: 0.2 });
  const lv = (await audio()).mix.levels;
  expect(lv).toMatchObject({ music: 0.3, effects: 0.6, ambience: 0.2 });
  // and they come back after a reload
  await page.reload();
  await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 60000 });
  expect(await page.evaluate(() => [window.app.settings.musicVol, window.app.settings.sfxVol, window.app.settings.ambVol])).toEqual([0.3, 0.6, 0.2]);
  expect(errs).toEqual([]);
});

test('a right-click cancels the build tool (owner 2026-11-16)', async ({ page }) => {
  await page.goto('/prototypes/arcline/?dev&noopt');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 60000 });
  await page.evaluate(() => { const r = window.app.r, N = r.size, v = window.gameEye.view; for (let d = 0; d < 40; d++) for (let k = -d; k <= d; k++) { const x = Math.round(v.cam.x) + k, z = Math.round(v.cam.z) - d; let ok = true; const h = r.ter.height[z * N + x]; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const t = (z + j) * N + x + i; if (r.ter.water[t] || r.ter.height[t] !== h) ok = false; } if (ok && window.gameEye.state().founding) window.gameEye.foundAt(x, z); } });
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.locator('[data-tool="bulldoze"]').click();
  expect(await page.evaluate(() => window.gameEye.state().tool)).toBe('bulldoze');
  const b = await page.locator('#map').boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { button: 'right' });
  expect(await page.evaluate(() => window.gameEye.state().tool)).toBe('query');
});
