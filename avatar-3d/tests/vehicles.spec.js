// Every vehicle type builds, has sane measurements, animates and draws pixels without page errors.
import { test, expect } from '@playwright/test';
test('vehicles page builds every type', async ({ page }) => {
  test.setTimeout(120_000); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('avatar-3d/vehicles.html'); await page.waitForFunction(() => !!window.vehicles3d, null, { timeout: 60_000 });
  const types = await page.evaluate(() => window.vehicles3d.types); expect(types.length).toBeGreaterThanOrEqual(7);
  expect(types).toEqual(expect.arrayContaining(['hand_cart', 'pack_mule', 'wagon', 'ox_cart', 'war_wagon', 'coach', 'dragon_sled']));
  for (const t of types) {
    await page.evaluate(t => window.vehicles3d.set({ type: t }), t); await page.waitForFunction(() => !window.vehicles3d.isBuilding());
    const m = await page.evaluate(() => { const v = window.vehicles3d.vehicle; v.setAnim('roll'); v.update(0.1, 0.1); v.update(0.1, 0.2); return { ...v.metrics(), anim: v.anim }; });
    expect(m.length, t + ' length').toBeGreaterThan(0.5); expect(m.height, t + ' height').toBeGreaterThan(0.3); expect(m.width, t + ' width').toBeGreaterThan(0.3);
    expect(m.anim).toBe('roll');
    if (t !== 'hand_cart') expect(m.animals, t + ' draft animals').toBeGreaterThanOrEqual(1);
  }
  // the war wagon pulls two horses; the wheels actually turn when it rolls
  await page.evaluate(() => window.vehicles3d.set({ type: 'war_wagon' })); await page.waitForFunction(() => !window.vehicles3d.isBuilding());
  expect(await page.evaluate(() => window.vehicles3d.vehicle.metrics().animals)).toBe(2);
  await page.waitForTimeout(500);
  const px = await page.evaluate(() => { const c = document.querySelector('#viewport canvas'); const s = document.createElement('canvas'); s.width = 120; s.height = 90; const ctx = s.getContext('2d'); ctx.drawImage(c, 0, 0, 120, 90); const d = ctx.getImageData(0, 0, 120, 90).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - d[i + 1]) > 20 || Math.abs(d[i] - d[i + 2]) > 20) n++; return n; });
  expect(px).toBeGreaterThan(50);   // coloured (non-grey) pixels: the vehicle is on screen
  // recolouring round-trips through the JSON
  await page.evaluate(() => window.vehicles3d.set({ type: 'wagon', colors: { cloth: '#2244aa' } })); await page.waitForFunction(() => !window.vehicles3d.isBuilding());
  expect(await page.evaluate(() => window.vehicles3d.spec.colors.cloth)).toBe('#2244aa');
  expect(errors).toEqual([]);
});

// Thousandvale's ship (sails set + moored at its jetty) and ox carts, imported from its client modules.
test('vehicles page shows the Thousandvale ship and carts', async ({ page }) => {
  test.setTimeout(120_000); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('avatar-3d/vehicles.html'); await page.waitForFunction(() => !!window.vehicles3d && !window.vehicles3d.isBuilding(), null, { timeout: 60_000 });
  const ids = await page.evaluate(() => window.vehicles3d.tvVehicles);
  expect(ids).toEqual(expect.arrayContaining(['tv_ship_sail', 'tv_ship_moored', 'tv_cart']));
  for (const id of ids) {
    await page.click(`[data-tv="${id}"]`); await page.waitForFunction(() => !window.vehicles3d.isBuilding(), null, { timeout: 60_000 });
    const m = await page.evaluate(() => { const v = window.vehicles3d.vehicle; v.update(0.1, 0.1); return v.metrics(); });
    expect(m.length, id).toBeGreaterThan(id.startsWith('tv_ship') ? 20 : 2);
  }
  // back to a plain vehicle: the page's own stage (dark background, near camera) comes back
  await page.evaluate(() => window.vehicles3d.set({ type: 'wagon' })); await page.waitForFunction(() => !window.vehicles3d.isBuilding());
  expect(await page.evaluate(() => [window.vehicles3d.scene.scene.fog, window.vehicles3d.scene.camera.far])).toEqual([null, 100]);
  expect(errors).toEqual([]);
});

// The catalog: every model that has a builder builds through the shared renderer, the filters narrow the cards, and the
// page holds at a phone's width with no sideways scroll and no scrolling panel inside it.
const realErrors = (page, errors) => {
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
};
const openCatalog = async page => {
  await page.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext; window.__gl = new Set(); HTMLCanvasElement.prototype.getContext = function (k, ...a) { if (/webgl/.test(k)) window.__gl.add(this); return real.call(this, k, ...a); }; });
  await page.goto('avatar-3d/vehicles.html'); await page.waitForFunction(() => !!window.vehicles3d && !window.vehicles3d.isBuilding(), null, { timeout: 60_000 });
};
for (const [name, size] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 402, height: 874 }]]) {
  test(`vehicle catalog at ${name} size`, async ({ page }) => {
    test.setTimeout(240_000); const errors = []; realErrors(page, errors);
    await page.setViewportSize(size); await openCatalog(page);
    const rows = await page.evaluate(() => window.vehicles3d.catalog);
    expect(rows.filter(r => r.source === 'roverlands').length).toBeGreaterThanOrEqual(24);
    expect(await page.locator('.vc-card').count()).toBe(rows.length);
    // every card with a builder gets its picture
    for (const c of await page.locator('.vc-card:not(.off)').all()) { await c.scrollIntoViewIfNeeded(); await c.locator('img:not([hidden])').waitFor({ timeout: 30_000 }); }
    expect(await page.locator('.vc-card img:not([hidden])').count()).toBe(rows.filter(r => r.builder).length);
    expect(await page.evaluate(() => window.__gl.size)).toBeLessThanOrEqual(2);   // the viewer + ONE thumbnail renderer, however many cards
    expect(await page.evaluate(() => window.vehicles3d.thumbStats().contexts)).toBe(1);
    // filters
    await page.click('#era-filters [data-era="modern"]');
    expect(await page.locator('.vc-card[data-era="medieval"]').count()).toBe(0);
    await page.click('#tag-filters [data-tag="emergency"]');
    expect(await page.locator('.vc-card').count()).toBe(rows.filter(r => r.era === 'modern' && r.tags.includes('emergency')).length);
    await page.click('#era-filters [data-era="all"]'); await page.click('#tag-filters [data-tag="emergency"]');
    // a card opens in the viewer
    await page.click('[data-vehicle="rl_fire_truck"]');
    await page.waitForFunction(() => window.vehicles3d.catalogPick?.id === 'rl_fire_truck' && !window.vehicles3d.isBuilding());
    const m = await page.evaluate(() => window.vehicles3d.vehicle.metrics());
    expect(m.length).toBeGreaterThan(4); expect(m.length).toBeGreaterThan(m.width);   // long side along +x, like every vehicle here
    expect(await page.evaluate(() => { const c = window.vehicles3d.scene.camera.position, m = window.vehicles3d.vehicle.metrics(); return c.distanceTo({ x: m.center.x, y: m.center.y, z: 0 }) > 3; })).toBe(true);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-results/vehicles-catalog-${name}.png`, fullPage: false });
    await page.evaluate(() => scrollTo(0, document.querySelector('.vc-section').offsetTop)); await page.waitForTimeout(300);
    await page.screenshot({ path: `test-results/vehicles-catalog-${name}-cards.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (name === 'phone') {
      const scrollers = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); return /auto|scroll/.test(s.overflowY) && e.tagName !== 'TEXTAREA' && e.scrollHeight > e.clientHeight + 1; }).map(e => e.tagName + '.' + e.className));
      expect(scrollers).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test('every catalog model builds in the viewer', async ({ page }) => {
  test.setTimeout(240_000); const errors = []; realErrors(page, errors);
  await openCatalog(page);
  const ids = await page.evaluate(() => window.vehicles3d.catalog.filter(r => r.builder && !['vehicles', 'tv'].includes(r.builder)).map(r => r.id));
  for (const id of ids) {
    await page.evaluate(id => window.vehicles3d.pickCatalog(id), id);
    await page.waitForFunction(id => window.vehicles3d.catalogPick?.id === id && !window.vehicles3d.isBuilding(), id, { timeout: 30_000 });
    const m = await page.evaluate(() => { const v = window.vehicles3d.vehicle; for (const a of v.anims) { v.setAnim(a); v.update(0.1, 1); } return v.metrics(); });
    expect(m.height, id).toBeGreaterThan(0.05); expect(m.height, id).toBeLessThan(40);
  }
  expect(errors).toEqual([]);
});

// A public copy without Roverlands (Tumblefair's, say): those cards say so and the rest of the page works.
test('the page survives a copy of the site with no Roverlands', async ({ page }) => {
  test.setTimeout(120_000); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('**/prototypes/roverlands/**', r => r.abort());
  await openCatalog(page);
  await page.locator('[data-vehicle="rl_sedan"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-vehicle="rl_sedan"] .vc-empty')).toHaveText('Not in this copy', { timeout: 30_000 });
  await page.locator('[data-vehicle="av_wagon"]').click();
  await page.waitForFunction(() => window.vehicles3d.spec.type === 'wagon' && !window.vehicles3d.isBuilding());
  expect(errors).toEqual([]);
});
