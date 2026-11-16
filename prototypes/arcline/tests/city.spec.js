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
